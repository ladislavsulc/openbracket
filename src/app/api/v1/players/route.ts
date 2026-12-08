import { z } from "zod";
import {
  getPlayerBySlug,
  listPlayers,
  upsertPlayer,
} from "@/db/players-repository";
import {
  PUBLIC_CACHE_CONTROL,
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  readQuery,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { GAME_SLUGS, playerInputSchema } from "@/lib/types";

const listQuerySchema = z.object({
  game: z.enum(GAME_SLUGS).optional(),
  region: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).optional(),
});

export async function GET(request: Request) {
  const query = listQuerySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);

  try {
    const players = await listPlayers({
      game: query.data.game,
      region: query.data.region,
      search: query.data.q,
    });
    return apiJson(
      { count: players.length, players },
      { cache: PUBLIC_CACHE_CONTROL }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = playerInputSchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const exists = (await getPlayerBySlug(parsed.data.slug)) !== null;
    const player = await upsertPlayer(parsed.data);
    return apiJson(player, {
      status: exists ? 200 : 201,
      headers: { Location: `/api/v1/players/${player.slug}` },
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
