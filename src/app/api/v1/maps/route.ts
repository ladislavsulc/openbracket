import { z } from "zod";
import { listMaps } from "@/db/maps-repository";
import {
  PUBLIC_CACHE_CONTROL,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  readQuery,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { GAME_SLUGS } from "@/lib/types";

const listQuerySchema = z.object({
  game: z.enum(GAME_SLUGS).optional(),
  q: z.string().trim().min(1).optional(),
});

export async function GET(request: Request) {
  const query = listQuerySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);

  try {
    const maps = await listMaps({
      game: query.data.game,
      search: query.data.q,
    });
    return apiJson(
      { count: maps.length, maps },
      { cache: PUBLIC_CACHE_CONTROL }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, OPTIONS");
}
