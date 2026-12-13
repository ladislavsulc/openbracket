import { validLineupIds } from "@/lib/aoe2/lineup-names";
import { unclaimedProfileLinks,ProfileClaimConflict } from "./profile-identity";
import { asc, eq, sql } from "drizzle-orm";
import type { GameSlug, PlayerInput, PlayerRecord } from "@/lib/types";
import { collectSynthesizedPlayers, playerHistory, playerList, rowToPlayer, type PlayerTournamentAppearance, type PlayerFilters } from "./player-record";
export type { PlayerTournamentAppearance } from "./player-record";
import { getDb } from "./index";
import { listTournaments } from "./repository";
import { players } from "./schema";

export async function listPlayers(filters?: PlayerFilters): Promise<PlayerRecord[]> {
  const db = await getDb();
  const [rows, tournaments] = await Promise.all([
    db.select().from(players).orderBy(asc(players.name)),
    listTournaments(),
  ]);
  return playerList(rows, tournaments, filters);
}

export async function getPlayerBySlug(slug: string): Promise<PlayerRecord | null> {
  if (slug === "yo") slug = "mr-yo";
  const db = await getDb();
  const rows = await db.select().from(players).where(eq(players.slug, slug)).limit(1);
  if (rows[0]) return rowToPlayer(rows[0]);

  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return null;
  const tournaments = await listTournaments();
  const [synthesized] = collectSynthesizedPlayers(
    tournaments,
    new Set(),
    normalizedSlug
  );
  return synthesized ?? null;
}

export async function upsertPlayer(input: PlayerInput): Promise<PlayerRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const values = {
    name: input.name,
    fullName: input.fullName ?? null,
    game: input.game,
    country: input.country,
    countryName: input.countryName,
    region: input.region,
    team: input.team ?? null,
    role: input.role ?? null,
    bio: input.bio,
    achievementsJson: JSON.stringify(input.achievements),
    earningsUsd: input.earningsUsd ?? null,
    avatarUrl: input.avatarUrl ?? null,
    linksJson: JSON.stringify(input.links),
  };

  if (input.links.lineupIds?.length && (input.game!=="aoe2" || !validLineupIds(input.links.lineupIds) || !input.links.sourceUrl)) {
    throw new ProfileClaimConflict("Choose published AoE2 lineup names with an evidence link.");
  }
  const available=input.game==="aoe2" ? unclaimedProfileLinks(input.slug,input.links) : sql`1=1`;
  const [record]=await db.insert(players)
    .select(sql`SELECT ${input.slug}, ${values.name}, ${values.fullName}, ${values.game}, ${values.country},
      ${values.countryName}, ${values.region}, ${values.team}, ${values.role}, ${values.bio},
      ${values.achievementsJson}, ${values.earningsUsd}, ${values.avatarUrl}, ${values.linksJson}, ${now}, ${now}
      WHERE ${available}`)
    .onConflictDoUpdate({
      target: players.slug,
      set: { ...values, updatedAt: now },
    }).returning();
  if (!record) throw new ProfileClaimConflict("Another player already uses that DE account or event lineup.");
  return rowToPlayer(record);

}

export async function getPlayerTournamentHistory(
  player: Pick<PlayerRecord, "slug" | "name"> & { game?: GameSlug }
): Promise<PlayerTournamentAppearance[]> {
  return playerHistory(player, await listTournaments());
}
