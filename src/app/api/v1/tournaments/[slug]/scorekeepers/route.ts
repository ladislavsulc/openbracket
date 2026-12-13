import { getTournamentBySlug } from "@/db/repository";
import { issuePass, listPasses, revokePass } from "@/db/scorekeepers";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";
import { canReview } from "@/lib/studio/access";
import { createPassRequest, revokePassRequest } from "@/lib/studio/score-request";
import { eventOpen, fixtureList, playable, maxScorekeepers } from "@/lib/studio/scoring";

type Context = { params: Promise<{ slug: string }> };
async function authorize(request: Request, { params }: Context) {
  const t = await getTournamentBySlug((await params).slug);
  if (!t) return apiError(404, "not_found", "Tournament not found.");
  if (!(await canReview(request, t)))
    return apiError(403, "key_required", "Use the organizer or reviewer key to manage scorekeepers.");
  return t;
}

export async function GET(request: Request, context: Context) {
  try {
    const t = await authorize(request, context);
    if (t instanceof Response) return t;
    return apiJson({ passes: await listPasses(t), stamp: t.updatedAt });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const body = await parseJsonBody(request, 2048);
  if (!body.ok) return body.response;
  const parsed = createPassRequest.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const t = await authorize(request, context);
    if (t instanceof Response) return t;
    const { label, hours, matchId, stamp } = parsed.data;
    if (stamp !== t.updatedAt)
      return apiError(412, "edit_conflict", "Reload the current bracket before assigning a scorekeeper.");
    if (!eventOpen(t)) return apiError(409, "closed", "Only upcoming and live events can be scored.");
    const choices = fixtureList(t).filter((row) => playable(row.match));
    const fixture = choices.find((row) => row.match.id === matchId);
    if (!choices.length || (matchId && !fixture))
      return apiError(409, "unavailable", "Choose an open series with two known opponents.");
    const result = await issuePass(t, label, hours, fixture?.match);
    return result
      ? apiJson(result, { status: 201 })
      : apiError(
          409,
          "unavailable",
          "Refresh to check the bracket and the limit of " + maxScorekeepers + " active keys.",
        );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  const body = await parseJsonBody(request, 512);
  if (!body.ok) return body.response;
  const parsed = revokePassRequest.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const t = await authorize(request, context);
    if (t instanceof Response) return t;
    return (await revokePass(t, parsed.data.id))
      ? apiJson({ revoked: true })
      : apiError(404, "not_found", "This scorekeeper no longer has access.");
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, DELETE, OPTIONS");
}
