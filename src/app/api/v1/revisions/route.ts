import { z } from "zod";
import { listRevisions } from "@/db/repository";
import {
  PUBLIC_CACHE_CONTROL,
  apiJson,
  internalErrorResponse,
  readQuery,
  toPublicRevision,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";

const querySchema = z.object({
  slug: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function GET(request: Request) {
  const query = querySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);

  try {
    const revisions = await listRevisions(query.data.slug, query.data.limit);
    return apiJson(
      { count: revisions.length, revisions: revisions.map(toPublicRevision) },
      { cache: PUBLIC_CACHE_CONTROL }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}
