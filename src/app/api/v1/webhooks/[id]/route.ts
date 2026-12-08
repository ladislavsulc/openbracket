import { deleteWebhook } from "@/db/repository";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
} from "@/lib/integrations/external-sync";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  try {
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
