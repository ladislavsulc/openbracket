import { z } from "zod";
import { getTournamentBySlug, updateTournament, TournamentConflict } from "@/db/repository";
import { fileSuggestion, listSuggestions, readSuggestion, declineSuggestion } from "@/db/tournament-proposals";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";
import { canReview, editAccess } from "@/lib/studio/access";
import { applyChanges, changedFields, type Patch } from "@/lib/studio/changes";
import { check, inputOf } from "@/lib/studio/draft";
import { notifyTournamentUpdate } from "@/lib/studio/notify";
import { suggestionSchema, suggestionDecision as decision } from "@/lib/studio/patch";
import { tournamentInputSchema, type TournamentRecord } from "@/lib/types";

type Context = { params: Promise<{ slug: string }> };
const missing = () => apiError(404, "not_found", "Tournament not found.");
const denied = () => apiError(403, "key_required", "Enter a valid tournament or reviewer key.");
const stale = () =>
  apiError(412, "edit_conflict", "This tournament has changed. Check the latest version before submitting.");
const closed = () => apiError(409, "reviewed", "This suggestion is no longer available for review.");

function validate(current: TournamentRecord, changes: Patch) {
  const keys = changedFields(current, changes);
  if (!keys.length) return apiError(400, "empty", "Make at least one change.");
  if (current.verifiedOrganizer && (keys.includes("organizerSlug") || keys.includes("organizers"))) {
    return apiError(403, "verification_required", "Contact an editor to change a verified organizer.");
  }
  const parsed = tournamentInputSchema.safeParse(applyChanges(inputOf(current), changes));
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { errors } = check(parsed.data);
  if (errors.length)
    return apiError(
      400,
      "validation_error",
      errors[0].text,
      errors.map(({ field, text }) => ({ path: field, message: text })),
    );
}

// A submission never changes the event. Only the precise set of fields the
// contributor edited is retained, together with the version they started from.
export async function POST(request: Request, { params }: Context) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return apiError(415, "content_type", "Send the suggestion as JSON.");
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = suggestionSchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    const { stamp, evidence, summary, actor } = parsed.data;
    if (stamp !== current.updatedAt) return stale();
    const patch = parsed.data.changes as Patch;
    const problem = validate(current, patch);
    if (problem) return problem;
    const changes = Object.fromEntries(
      changedFields(current, patch)
        .sort()
        .map((key) => [key, patch[key]]),
    );
    const receipt = await fileSuggestion(current, {
      stamp,
      summary,
      evidence,
      actor: actor || "Community",
      changes,
    });
    return receipt ? apiJson(receipt, { status: 202 }) : stale();
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function GET(request: Request, { params }: Context) {
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    if (!(await canReview(request, current))) return denied();
    const id = new URL(request.url).searchParams.get("id");
    if (id === null) return apiJson({ items: await listSuggestions(current), stamp: current.updatedAt });
    if (!z.uuid().safeParse(id).success) return closed();
    const item = await readSuggestion(current, id);
    return item ? apiJson({ item, current: inputOf(current), stamp: current.updatedAt }) : closed();
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    if (!(await canReview(request, current))) return denied();
    const body = await parseJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = decision.safeParse(body.data);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const { id, status } = parsed.data;
    if (status === "declined") {
      const row = await declineSuggestion(current, id);
      return row ? apiJson(row) : closed();
    }
    const item = await readSuggestion(current, id);
    if (!item) return closed();
    if (item.stamp !== current.updatedAt || parsed.data.stamp !== current.updatedAt) return stale();
    const problem = validate(current, item.changes);
    if (problem) return problem;
    if (item.changes.registration?.mode === "openbracket" && (await editAccess(current)).type === "open")
      return apiError(
        403,
        "owner_required",
        "Registration requires a tournament with an edit key or verified organizer.",
      );
    const record = await updateTournament(current.slug, item.changes, item.actor, item.summary, current, id);
    if (!record) return missing();
    notifyTournamentUpdate(record, changedFields(current, item.changes));
    return apiJson({ id, status, tournament: record.slug, stamp: record.updatedAt });
  } catch (error) {
    if (error instanceof TournamentConflict) return stale();
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, PATCH, OPTIONS");
}
