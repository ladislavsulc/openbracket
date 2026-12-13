import { createBodySchema } from "@/lib/studio/patch";
import { isEditor } from "@/lib/editor-access";
import { same } from "@/lib/studio/changes";
import { editAccess, editHash, matchesEditKey, validKey } from "@/lib/studio/access";
import { after } from "next/server";
import { z } from "zod";
import {
  createTournament,
  getTournamentBySlug,
  listTournaments,
} from "@/db/repository";
import {
  PUBLIC_CACHE_CONTROL,
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  readQuery,
  toPublicTournament,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { dispatchWebhooks } from "@/lib/integrations/external-sync";
import {
  GAME_SLUGS,
  TIERS,
  TOURNAMENT_STATUSES,
  tournamentInputSchema,
} from "@/lib/types";

const listQuerySchema = z.object({
  game: z.enum(GAME_SLUGS).optional(),
  tier: z.enum(TIERS).optional(),
  status: z.enum(TOURNAMENT_STATUSES).optional(),
  q: z.string().trim().min(1).optional(),
});

function isUniqueSlugConflict(error: unknown): boolean {
  const messages = [error, (error as { cause?: unknown })?.cause]
    .filter((value): value is Error => value instanceof Error)
    .map((value) => value.message);
  return messages.some((message) => /unique constraint/i.test(message));
}

export async function GET(request: Request) {
  const query = listQuerySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);

  try {
    const tournaments = await listTournaments({
      game: query.data.game,
      tier: query.data.tier,
      status: query.data.status,
      search: query.data.q,
    });
    return apiJson(
      {
        count: tournaments.length,
        tournaments: tournaments.map(toPublicTournament),
      },
      { cache: PUBLIC_CACHE_CONTROL }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = createBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { actor, action, ...input } = parsed.data;
  if (input.verifiedOrganizer && !isEditor(request)) {
    return apiError(403, "verification_required", "Only a reviewer can verify the organizer.");
  }
  const key = request.headers.get("X-OpenBracket-Edit-Key");
  if (input.registration?.mode === "openbracket" && !key && !(input.verifiedOrganizer && isEditor(request))) {
    return apiError(400, "owner_required", "Create a tournament with an edit key to review registrations.");
  }
  if (key !== null && !validKey(key)) {
    return apiError(400, "invalid_edit_key", "Edit keys must be 32 random bytes encoded in lowercase hexadecimal.");
  }

  try {
    const existing = await getTournamentBySlug(input.slug);
    if (existing) {
      // The response can be lost after the insert commits. A replay from the
      // same private organizer must never write a second revision or webhook.
      if (key) {
        const owner = await editAccess(existing);
        if (owner.type === "private" && matchesEditKey(key, owner.hash)) {
          if (!same(tournamentInputSchema.parse(existing), input)) {
            return apiError(409, "already_published",
              "An earlier version of this draft is public. Review that page to make further changes.");
          }
          return apiJson(toPublicTournament(existing), {
            status: 200,
            headers: { ETag: JSON.stringify(existing.updatedAt), Location: `/api/v1/tournaments/${existing.slug}` },
          });
        }
      }
      return apiError(
        409,
        "conflict",
        `A tournament with slug "${input.slug}" already exists.`
      );
    }

    const record = await createTournament(input, actor, action, key ? editHash(key) : undefined);
    const tournament = toPublicTournament(record);
    after(() =>
      dispatchWebhooks("tournament.created", { tournament }, record.game)
    );

    return apiJson(tournament, {
      status: 201,
      headers: { ETag: JSON.stringify(record.updatedAt), Location: `/api/v1/tournaments/${record.slug}` },
    });
  } catch (error) {
    if (isUniqueSlugConflict(error)) {
      return apiError(
        409,
        "conflict",
        `A tournament with slug "${input.slug}" already exists.`
      );
    }
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
