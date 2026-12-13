import { rulesProblem } from "@/lib/aoe2/match-rules";
import { registrationProblem } from "@/lib/types";
import { detailedResultProblem } from "@/lib/series-details";
import { canEdit, editAccess, matchesVersion } from "@/lib/studio/access";
import { changedFields, same } from "@/lib/studio/changes";
import { isEditor } from "@/lib/editor-access";
import { notifyTournamentUpdate } from "@/lib/studio/notify";
import { patchBodySchema } from "@/lib/studio/patch";
import {
  deleteTournament,
  getTournamentBySlug,
  listRevisions,
  updateTournament,
  TournamentConflict,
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
import { lineupProblem } from "@/lib/lineups";
import type { TournamentInput } from "@/lib/types";

type RouteContext = { params: Promise<{ slug: string }> };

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
    const headers = { Vary: "Accept", ETag: JSON.stringify(loaded.record.updatedAt) };
    if (new URL(request.url).searchParams.get("editing") === "1") {
      const access = await editAccess(loaded.record);
      return apiJson({ tournament: loaded.record, access: access.type }, { headers });
    }
    const revisions = (await listRevisions(slug)).map(toPublicRevision);

    if (acceptsMarkdown(request) || new URL(request.url).searchParams.get("format") === "markdown") {
      return new Response(renderTournamentMarkdown(loaded.tournament, revisions, requestOrigin(request)), {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": PUBLIC_CACHE_CONTROL,
          "Content-Disposition": `inline; filename="${slug}.md"`,
          "Content-Type": "text/markdown; charset=utf-8",
          Vary: "Accept",
        },
      });
    }

    return apiJson(
      {
        ...loaded.tournament,
        streams: buildStreamLinks(loaded.record.links),
        revisions,
      },
      { cache: PUBLIC_CACHE_CONTROL, headers },
    );
  } catch (error) {
    if (error instanceof TournamentConflict) return conflict();
    return internalErrorResponse(error);
  }
}

function conflict() {
  return apiError(
    412,
    "edit_conflict",
    "This tournament has changed. Review the latest version before saving.",
  );
}

function denied() {
  return apiError(403, "edit_key_required", "Enter a valid edit key for this tournament.");
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = patchBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { actor, editSummary, ...patch } = parsed.data as {
    actor: string;
    editSummary?: string;
  } & { [K in keyof TournamentInput]?: TournamentInput[K] | null };
  if (patch.slug !== undefined && patch.slug !== slug) {
    return apiError(400, "immutable_slug", "Slugs are immutable; delete and recreate the tournament instead.");
  }

  try {
    const existing = await getTournamentBySlug(slug);
    if (!existing) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }

    if (!(await canEdit(request, existing))) return denied();
    if (!matchesVersion(request, existing)) return conflict();
    if (
      !isEditor(request) &&
      ((patch.verifiedOrganizer !== undefined && patch.verifiedOrganizer !== existing.verifiedOrganizer) ||
        (existing.verifiedOrganizer &&
          ((patch.organizerSlug && patch.organizerSlug !== existing.organizerSlug) ||
            (patch.organizers && !same(patch.organizers, existing.organizers)))))
    ) {
      return apiError(403, "verification_required", "Only a reviewer can change a verified organizer.");
    }

    if ("teamSize" in patch || patch.participants || patch.game) {
      const problem = lineupProblem({
        game: patch.game ?? existing.game,
        teamSize: "teamSize" in patch ? (patch.teamSize ?? undefined) : existing.teamSize,
        participants: patch.participants ?? existing.participants,
      });
      if (problem)
        return apiError(400, "validation_error", "Request validation failed.", [
          { path: "participants", message: problem },
        ]);
    }
    if (patch.bracket || patch.game || "teamSize" in patch) {
      const problem = detailedResultProblem({
        game: patch.game ?? existing.game,
        bracket: patch.bracket ?? existing.bracket,
        teamSize: "teamSize" in patch ? (patch.teamSize ?? undefined) : existing.teamSize,
      });
      if (problem)
        return apiError(400, "validation_error", "Check the game log.", [
          { path: "bracket", message: problem },
        ]);
    }
    if (
      "matchRules" in patch ||
      (existing.matchRules && (patch.game || patch.bracket || patch.mapPool || "teamSize" in patch))
    ) {
      const problem = rulesProblem({
        game: patch.game ?? existing.game,
        bracket: patch.bracket ?? existing.bracket,
        teamSize: "teamSize" in patch ? (patch.teamSize ?? undefined) : existing.teamSize,
        mapPool: patch.mapPool ?? existing.mapPool,
        matchRules: "matchRules" in patch ? patch.matchRules : existing.matchRules,
      });
      if (problem)
        return apiError(400, "validation_error", problem, [{ path: "matchRules", message: problem }]);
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

    const registration = "registration" in patch ? patch.registration : existing.registration;
    const problem = registrationProblem(
      registration,
      nextEndDate,
      patch.qualificationModel ?? existing.qualificationModel,
    );
    if (problem)
      return apiError(400, "validation_error", problem, [{ path: "registration", message: problem }]);
    if (
      registration?.mode === "openbracket" &&
      !(patch.verifiedOrganizer ?? existing.verifiedOrganizer) &&
      (await editAccess(existing)).type !== "private"
    )
      return apiError(
        403,
        "owner_required",
        "Registration requires a tournament with an edit key or verified organizer.",
      );

    const changedKeys = changedFields(existing, patch);
    const summary = editSummary ?? `Updated via API: ${changedKeys.join(", ") || "no fields"}.`;
    const record = await updateTournament(slug, patch, actor, summary, existing);
    if (!record) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }

    const tournament = toPublicTournament(record);
    const headers = { ETag: JSON.stringify(record.updatedAt) };
    if (!changedKeys.length) return apiJson(tournament, { headers });
    notifyTournamentUpdate(record, changedKeys);
    return apiJson(tournament, { headers });
  } catch (error) {
    if (error instanceof TournamentConflict) return conflict();
    return internalErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const existing = await getTournamentBySlug(slug);
    if (!existing) return apiError(404, "not_found", "Tournament not found.");
    if (!(await canEdit(request, existing)) || (existing.verifiedOrganizer && !isEditor(request)))
      return denied();
    if (!matchesVersion(request, existing)) return conflict();
    const deleted = await deleteTournament(slug, "Organizer", existing);
    if (!deleted) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }
    return apiJson({ deleted: true, slug });
  } catch (error) {
    if (error instanceof TournamentConflict) return conflict();
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, PATCH, DELETE, OPTIONS");
}
