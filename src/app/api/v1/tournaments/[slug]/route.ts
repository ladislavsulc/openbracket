import { after } from "next/server";
import { z } from "zod";
import {
  deleteTournament,
  getTournamentBySlug,
  listRevisions,
  updateTournament,
} from "@/db/repository";
import {
  PUBLIC_CACHE_CONTROL,
  acceptsMarkdown,
  apiError,
  apiJson,
  buildStreamLinks,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  renderTournamentMarkdown,
  requestOrigin,
  toPublicRevision,
  toPublicTournament,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { dispatchWebhooks } from "@/lib/integrations/external-sync";
import { tournamentInputSchema } from "@/lib/types";
import type { TournamentInput } from "@/lib/types";

type RouteContext = { params: Promise<{ slug: string }> };

// Zod 4's `.partial()` re-applies field defaults, which would clobber the
// stored record on merge, so defaults are stripped before making fields optional.
const NULLABLE_OPTIONAL_KEYS = new Set([
  "shortName",
  "gameVersion",
  "logoSvg",
  "logoUrl",
  "accentColor",
  "crowdfundingGoalUsd",
]);

const patchShape = {
  ...Object.fromEntries(
    Object.entries(tournamentInputSchema.shape).map(([key, field]) => {
      const base = field instanceof z.ZodDefault ? field.removeDefault() : field;
      return [
        key,
        NULLABLE_OPTIONAL_KEYS.has(key)
          ? base.nullable().optional()
          : base.optional(),
      ];
    })
  ),
  actor: z.string().trim().min(1).max(80).default("Organizer"),
};
const patchBodySchema = z.object(patchShape).strict();

async function loadTournament(slug: string) {
  const record = await getTournamentBySlug(slug);
  if (!record) return null;
  return { record, tournament: toPublicTournament(record) };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const loaded = await loadTournament(slug);
    if (!loaded) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }
    const revisions = (await listRevisions(slug)).map(toPublicRevision);

    if (
      acceptsMarkdown(request) ||
      new URL(request.url).searchParams.get("format") === "markdown"
    ) {
      return new Response(
        renderTournamentMarkdown(
          loaded.tournament,
          revisions,
          requestOrigin(request)
        ),
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": PUBLIC_CACHE_CONTROL,
            "Content-Disposition": `inline; filename="${slug}.md"`,
            "Content-Type": "text/markdown; charset=utf-8",
            Vary: "Accept",
          },
        }
      );
    }

    return apiJson(
      {
        ...loaded.tournament,
        streams: buildStreamLinks(loaded.record.links),
        revisions,
      },
      { cache: PUBLIC_CACHE_CONTROL, headers: { Vary: "Accept" } }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = patchBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { actor, ...patch } = parsed.data as {
    actor: string;
  } & { [K in keyof TournamentInput]?: TournamentInput[K] | null };
  if (patch.slug !== undefined && patch.slug !== slug) {
    return apiError(
      400,
      "immutable_slug",
      "Slugs are immutable; delete and recreate the tournament instead."
    );
  }

  try {
    const existing = await getTournamentBySlug(slug);
    if (!existing) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }

    const nextStartDate = patch.startDate ?? existing.startDate;
    const nextEndDate = patch.endDate ?? existing.endDate;
    if (nextEndDate < nextStartDate) {
      return apiError(400, "validation_error", "Request validation failed.", [
        {
          path: "endDate",
          message: "endDate must be on or after startDate.",
        },
      ]);
    }

    const changedKeys = Object.keys(patch).filter((key) => key !== "slug");
    const summary = `Updated via API: ${changedKeys.join(", ") || "no fields"}.`;
    const record = await updateTournament(slug, patch, actor, summary);
    if (!record) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }

    const tournament = toPublicTournament(record);
    const payload: Record<string, unknown> = {
      tournament: {
        slug: tournament.slug,
        name: tournament.name,
        game: tournament.game,
        status: tournament.status,
        computedTier: tournament.computedTier,
      },
      changedKeys,
    };
    const isScoreUpdate =
      Array.isArray(patch.bracket) && patch.bracket.length > 0;
    const event = isScoreUpdate ? "match.score_updated" : "tournament.updated";
    if (isScoreUpdate) {
      payload.matches = record.bracket.flatMap((round) =>
        round.matches.map((match) => ({
          ...match,
          roundId: round.id,
          roundTitle: round.title,
        }))
      );
    }
    after(() => dispatchWebhooks(event, payload, record.game));

    return apiJson(tournament);
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const deleted = await deleteTournament(slug);
    if (!deleted) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }
    return apiJson({ deleted: true, slug });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, PATCH, DELETE, OPTIONS");
}
