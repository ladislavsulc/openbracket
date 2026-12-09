import { asc, eq } from "drizzle-orm";
import { getCountryName, regionFromCountryCode, resolveCountryCode } from "@/lib/countries";
import { GAMES } from "@/lib/games";
import { PLACEHOLDER_LABEL } from "@/lib/player-stats";
import {
  playerSlugFromName,
  type BracketMatch,
  type GameSlug,
  type PlayerInput,
  type PlayerLinks,
  type PlayerRecord,
  type TournamentRecord,
} from "@/lib/types";
import { getDb } from "./index";
import { listTournaments } from "./repository";
import { players } from "./schema";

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

const KNOWN_REGION_LABEL =
  /^(europe|americas|north america|south america|latin america|asia|emea|pacific|china|korea|oceania|the world|western europe|eastern europe|mena|africa|international)$/i;

function cleanRegionLabel(raw: string | undefined, countryCode: string): string {
  const trimmed = raw?.trim();
  if (trimmed && KNOWN_REGION_LABEL.test(trimmed)) return trimmed;
  return regionFromCountryCode(countryCode);
}

interface SynthesizedDraft {
  slug: string;
  name: string;
  game: GameSlug;
  country?: string;
  rawRegion?: string;
  team?: string;
  avatarUrl?: string;
  tournamentNames: string[];
  createdAt: string;
  updatedAt: string;
}

function draftToPlayerRecord(draft: SynthesizedDraft): PlayerRecord {
  const country = resolveCountryCode(draft.country) ?? "INT";
  const countryName = getCountryName(country) ?? "International";
  const region = cleanRegionLabel(draft.rawRegion, country);
  const gameName = GAMES[draft.game].name;
  const role = draft.game === "aoe2" || draft.game === "sc2" ? "1v1 player" : "Competitor";
  const originPhrase =
    country !== "INT" && countryName !== "International" ? ` from ${countryName}` : "";
  const teamPhrase = draft.team ? ` representing ${draft.team}` : "";
  const eventsList =
    draft.tournamentNames.length <= 2
      ? draft.tournamentNames.join(" and ")
      : `${draft.tournamentNames.slice(0, 2).join(", ")}, and ${draft.tournamentNames.length - 2} more event${draft.tournamentNames.length - 2 === 1 ? "" : "s"}`;

  return {
    slug: draft.slug,
    name: draft.name,
    game: draft.game,
    country,
    countryName,
    region,
    team: draft.team,
    role,
    bio: `${draft.name} is a ${gameName} competitor${originPhrase}${teamPhrase}, tracked on OpenBracket across ${eventsList}.`,
    achievements: [],
    avatarUrl: draft.avatarUrl,
    links: {},
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  };
}

function collectSynthesizedPlayers(
  tournaments: readonly TournamentRecord[],
  existingSlugs: ReadonlySet<string>,
  targetSlug?: string
): PlayerRecord[] {
  const drafts = new Map<string, SynthesizedDraft>();

  const consider = (
    name: string,
    tournament: TournamentRecord,
    extras: { country?: string; region?: string; team?: string; avatarUrl?: string }
  ) => {
    const trimmed = name.trim();
    if (!trimmed || PLACEHOLDER_LABEL.test(trimmed)) return;
    const slug = playerSlugFromName(trimmed);
    if (!slug) return;
    if (targetSlug && slug !== targetSlug) return;
    if (existingSlugs.has(slug)) return;

    const current = drafts.get(slug);
    const resolvedCountry = resolveCountryCode(extras.country) ?? undefined;
    if (!current) {
      drafts.set(slug, {
        slug,
        name: trimmed,
        game: tournament.game,
        country: resolvedCountry,
        rawRegion: extras.region,
        team: extras.team,
        avatarUrl: extras.avatarUrl,
        tournamentNames: [tournament.name],
        createdAt: tournament.createdAt,
        updatedAt: tournament.updatedAt,
      });
      return;
    }

    if (!current.country && resolvedCountry) current.country = resolvedCountry;
    if (!current.rawRegion && extras.region) current.rawRegion = extras.region;
    if (!current.team && extras.team) current.team = extras.team;
    if (!current.avatarUrl && extras.avatarUrl) current.avatarUrl = extras.avatarUrl;
    if (!current.tournamentNames.includes(tournament.name)) {
      current.tournamentNames.push(tournament.name);
    }
    if (tournament.updatedAt > current.updatedAt) {
      current.updatedAt = tournament.updatedAt;
    }
  };

  for (const tournament of tournaments) {
    for (const participant of tournament.participants) {
      consider(participant.name, tournament, {
        country: participant.country,
        region: participant.region,
        team: participant.team,
        avatarUrl: participant.avatarUrl,
      });
    }
    for (const round of tournament.bracket) {
      for (const match of round.matches) {
        consider(match.entrantA.label, tournament, {
          country: match.entrantA.country,
        });
        consider(match.entrantB.label, tournament, {
          country: match.entrantB.country,
        });
      }
    }
  }

  return [...drafts.values()].map(draftToPlayerRecord);
}

const byCodePointName = (a: PlayerRecord, b: PlayerRecord): number =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

export async function listPlayers(filters?: {
  game?: GameSlug;
  region?: string;
  search?: string;
}): Promise<PlayerRecord[]> {
  const db = await getDb();
  const [rows, tournaments] = await Promise.all([
    db.select().from(players).orderBy(asc(players.name)),
    listTournaments(),
  ]);
  const persisted = rows.map(rowToPlayer);
  const existingSlugs = new Set(persisted.map((player) => player.slug));
  const synthesized = collectSynthesizedPlayers(tournaments, existingSlugs);
  let list =
    synthesized.length > 0
      ? [...persisted, ...synthesized].sort(byCodePointName)
      : persisted;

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
  player: Pick<PlayerRecord, "slug" | "name"> & { game?: GameSlug }
): Promise<PlayerTournamentAppearance[]> {
  const name = normalizeName(player.name);
  const tournaments = await listTournaments();

  const appearances: PlayerTournamentAppearance[] = [];
  for (const tournament of tournaments) {
    if (player.game && tournament.game !== player.game) continue;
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
