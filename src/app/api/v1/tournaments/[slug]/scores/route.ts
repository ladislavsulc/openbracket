import { getTournamentBySlug, TournamentConflict, updateTournament } from "@/db/repository";
import { findPass } from "@/db/scorekeepers";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";
import { canReview } from "@/lib/studio/access";
import { changedFields } from "@/lib/studio/changes";
import { notifyTournamentUpdate } from "@/lib/studio/notify";
import { scoreRequest } from "@/lib/studio/score-request";
import { fixtureList, recordResult, scoreHeader } from "@/lib/studio/scoring";

type Context = { params: Promise<{ slug: string }> };
const stale = () =>
  apiError(412, "edit_conflict", "The bracket or your access changed. Reload to review the latest score.");
const denied = () =>
  apiError(403, "key_required", "Use a current scorekeeper key, organizer key or reviewer key.");

async function session(request: Request, { params }: Context) {
  const tournament = await getTournamentBySlug((await params).slug);
  if (!tournament) return apiError(404, "not_found", "Tournament not found.");
  const key = request.headers.get(scoreHeader);
  if (key !== null) {
    const pass = await findPass(tournament, key);
    return pass ? { tournament, pass } : denied();
  }
  if (await canReview(request, tournament)) return { tournament, pass: null };
  return denied();
}

export async function GET(request: Request, context: Context) {
  try {
    const value = await session(request, context);
    return value instanceof Response ? value : apiJson(value);
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const body = await parseJsonBody(request, 65536);
  if (!body.ok) return body.response;
  const parsed = scoreRequest.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const value = await session(request, context);
    if (value instanceof Response) return value;
    const { tournament: t, pass } = value;
    const result = parsed.data;
    if (pass?.matchId && pass.matchId !== result.matchId)
      return apiError(403, "restricted", "This key covers a different match.");
    if (t.updatedAt !== result.stamp) return stale();
    const matches = fixtureList(t).filter((row) => row.match.id === result.matchId);
    if (matches.length !== 1) return apiError(409, "unavailable", "Check this match in Studio.");
    const { bracket, error } = recordResult(t, matches[0].match, result);
    if (!bracket) return apiError(409, "score_invalid", error);
    const patch = { bracket };
    if (!changedFields(t, patch).length) return apiJson(value);
    const actor = pass ? "Scorekeeper · " + pass.label : "Organizer";
    const summary = (result.status === "completed" ? "Final result" : "Live score") + " · " + result.matchId;
    const updated = await updateTournament(
      t.slug,
      patch,
      actor,
      summary,
      t,
      pass ? { scorekeeper: pass.id } : undefined,
    );
    if (!updated) return stale();
    notifyTournamentUpdate(updated, ["bracket"]);
    return apiJson({ tournament: updated, pass });
  } catch (error) {
    return error instanceof TournamentConflict ? stale() : internalErrorResponse(error);
  }
}
export function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
