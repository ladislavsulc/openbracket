import { isEditor } from "@/lib/editor-access";
import { matchesEditKey } from "@/lib/studio/access";
import { deleteWebhook, webhookAccess } from "@/db/repository";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
} from "@/lib/integrations/external-sync";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: RouteContext) {
  const { id } = await params;
  try {
    const record = await webhookAccess(id);
    if (!record) return apiError(404, "not_found", "Subscription not found.");
    if (!isEditor(request) && (!record.hash || !matchesEditKey(request.headers.get("X-OpenBracket-Edit-Key"),record.hash)))
      return apiError(403,"key_required","Use the management key returned when you registered this webhook.");
    const deleted = await deleteWebhook(id);
    if (!deleted) {
      return apiError(404, "not_found", `No webhook with id "${id}".`);
    }
    return apiJson({ deleted: true, id });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("DELETE, OPTIONS");
}
