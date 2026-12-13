import { getTournamentBySlug, replaceEditAccess } from "@/db/repository";
import { listPasses } from "@/db/scorekeepers";
import { isEditor } from "@/lib/editor-access";
import { editAccess, editHash, matchesEditKey, validKey } from "@/lib/studio/access";
import { replaceAccessRequest } from "@/lib/studio/access-request";
import { newEditKeyHeader } from "@/lib/studio/policy";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";

type Context = { params: Promise<{ slug: string }> };
const stale = () =>
  apiError(412, "stale", "The event changed. Check the latest version before replacing access.");

async function authorized(request: Request, { params }: Context) {
  const event = await getTournamentBySlug((await params).slug);
  if (!event) return apiError(404, "not_found", "Tournament not found.");
  const access = await editAccess(event);
  const reviewer = isEditor(request);
  if (
    !reviewer &&
    (access.type !== "private" || !matchesEditKey(request.headers.get("X-OpenBracket-Edit-Key"), access.hash))
  )
    return apiError(
      403,
      "key_required",
      "Use the current event key or a reviewer key. Only a reviewer can assign the first owner.",
    );
  return { event, access, reviewer };
}

export async function GET(request: Request, context: Context) {
  try {
    const auth = await authorized(request, context);
    if (auth instanceof Response) return auth;
    const { event, access } = auth;
    return apiJson({
      stamp: event.updatedAt,
      access: access.type,
      scorekeepers: (await listPasses(event)).length,
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const body = await parseJsonBody(request, 1024);
  if (!body.ok) return body.response;
  const parsed = replaceAccessRequest.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const auth = await authorized(request, context);
    if (auth instanceof Response) return auth;
    const { event, access, reviewer } = auth;
    if (event.updatedAt !== parsed.data.stamp) return stale();
    const next = request.headers.get(newEditKeyHeader);
    if (!next || !validKey(next))
      return apiError(400, "key_format", "Generate a new 32-byte edit key as lowercase hex.");
    if (access.type === "private" && matchesEditKey(next, access.hash))
      return apiError(409, "unchanged", "Generate a different key.");
    const stamp = await replaceEditAccess(event, editHash(next), reviewer);
    return stamp ? apiJson({ access: "private", stamp, scorekeepers: 0 }) : stale();
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, PATCH, OPTIONS");
}
