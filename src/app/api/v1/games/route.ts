import { listTournaments } from "@/db/repository";
import { GAME_LIST } from "@/lib/games";
import {
  PUBLIC_CACHE_CONTROL,
  apiJson,
  internalErrorResponse,
} from "@/lib/integrations/external-sync";

export async function GET() {
  try {
    const tournaments = await listTournaments();
    const games = GAME_LIST.map((game) => {
      const forGame = tournaments.filter((item) => item.game === game.slug);
      return {
        ...game,
        tournamentCount: forGame.length,
        liveCount: forGame.filter((item) => item.status === "live").length,
        upcomingCount: forGame.filter((item) => item.status === "upcoming").length,
      };
    });
    return apiJson({ count: games.length, games }, { cache: PUBLIC_CACHE_CONTROL });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
