import { eq, asc } from "drizzle-orm";
import { getDb } from "@/db";
import { players } from "@/db/schema";
import { listTournaments } from "@/db/repository";
import { localIndex } from "@/lib/aoe2/local";
import { apiJson, internalErrorResponse, PUBLIC_CACHE_CONTROL } from "@/lib/integrations/external-sync";

export async function GET() {
  try {
    const db = await getDb();
    const [events, profiles] = await Promise.all([
      listTournaments({ game: "aoe2" }),
      db
        .select({
          slug: players.slug,
          name: players.name,
          country: players.country,
          team: players.team,
          linksJson: players.linksJson,
        })
        .from(players)
        .where(eq(players.game, "aoe2"))
        .orderBy(asc(players.name), asc(players.slug)),
    ]);
    return apiJson(localIndex(events, profiles), { cache: PUBLIC_CACHE_CONTROL });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
