import { asc, eq } from "drizzle-orm";
import { getDb } from "./index";
import { listTournaments } from "./repository";
import { players } from "./schema";
import type {
  BracketMatch,
  GameSlug,
  PlayerInput,
  PlayerLinks,
  PlayerRecord,
  TournamentRecord,
} from "@/lib/types";

export interface PlayerTournamentAppearance {
  tournament: Pick<
    TournamentRecord,
    | "slug"
    | "name"
    | "game"
    | "startDate"
    | "endDate"
    | "status"
    | "computedTier"
    | "prizePoolUsd"
    | "location"
    | "isLan"
    | "participantCount"
    | "prizeDistribution"
    | "bracket"
  >;
  seed?: string;
  region?: string;
  confirmed: boolean;
  matches: BracketMatch[];
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function rowToPlayer(row: typeof players.$inferSelect): PlayerRecord {
  return {
    slug: row.slug,
    name: row.name,
    fullName: row.fullName ?? undefined,
    game: row.game as GameSlug,
    country: row.country,
    countryName: row.countryName,
    region: row.region,
    team: row.team ?? undefined,
    role: row.role ?? undefined,
    bio: row.bio,
    achievements: parseJson<string[]>(row.achievementsJson, []),
    earningsUsd: row.earningsUsd ?? undefined,
    avatarUrl: row.avatarUrl ?? undefined,
    links: parseJson<PlayerLinks>(row.linksJson, {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listPlayers(filters?: {
  game?: GameSlug;
  region?: string;
  search?: string;
}): Promise<PlayerRecord[]> {
  const db = await getDb();
  const rows = await db.select().from(players).orderBy(asc(players.name));
  let list = rows.map(rowToPlayer);

  if (filters?.game) {
    list = list.filter((player) => player.game === filters.game);
  }
  const region = filters?.region?.trim().toLowerCase();
  if (region) {
    list = list.filter((player) => player.region.toLowerCase() === region);
  }
  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (player) =>
          player.name.toLowerCase().includes(q) ||
          player.slug.includes(q) ||
          (player.fullName?.toLowerCase().includes(q) ?? false)
      );
    }
  }
  return list;
}

export async function getPlayerBySlug(slug: string): Promise<PlayerRecord | null> {
  const db = await getDb();
  const rows = await db.select().from(players).where(eq(players.slug, slug)).limit(1);
  return rows[0] ? rowToPlayer(rows[0]) : null;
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

  await db
    .insert(players)
    .values({ slug: input.slug, ...values, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: players.slug,
      set: { ...values, updatedAt: now },
    });

  return (await getPlayerBySlug(input.slug)) as PlayerRecord;
}

function matchesPlayer(label: string, name: string): boolean {
  return normalizeName(label) === name;
}

export async function getPlayerTournamentHistory(
  player: Pick<PlayerRecord, "slug" | "name">
): Promise<PlayerTournamentAppearance[]> {
  const name = normalizeName(player.name);
  const tournaments = await listTournaments();

  const appearances: PlayerTournamentAppearance[] = [];
  for (const tournament of tournaments) {
    const participant = tournament.participants.find(
      (entry) => normalizeName(entry.name) === name
    );
    const matches = tournament.bracket.flatMap((round) =>
      round.matches.filter(
        (match) =>
          matchesPlayer(match.entrantA.label, name) ||
          matchesPlayer(match.entrantB.label, name)
      )
    );
    if (!participant && matches.length === 0) continue;

    const {
      slug,
      name: tournamentName,
      game,
      startDate,
      endDate,
      status,
      computedTier,
      prizePoolUsd,
      location,
      isLan,
      participantCount,
      prizeDistribution,
      bracket,
    } = tournament;
    appearances.push({
      tournament: {
        slug,
        name: tournamentName,
        game,
        startDate,
        endDate,
        status,
        computedTier,
        prizePoolUsd,
        location,
        isLan,
        participantCount,
        prizeDistribution,
        bracket,
      },
      seed: participant?.seed,
      region: participant?.region,
      confirmed: participant?.confirmed ?? false,
      matches,
    });
  }
  return appearances;
}
