import { individuals, isTeam } from "../lib/lineups";
import { getCountryName, regionFromCountryCode, resolveCountryCode } from "../lib/countries";
import { GAMES } from "../lib/games";
import { PLACEHOLDER_LABEL } from "../lib/player-stats";
import {
  type BracketMatch,
  type GameSlug,
  type PlayerLinks,
  type PlayerRecord,
  type TournamentRecord,
  type TournamentStatus,
} from "../lib/types";
import { entrantSlug, playerKey, rankedId } from "../lib/aoe2/identity";
import type { players } from "./schema";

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
  rankedProfiles?: Record<string, number>;
  eventOnlyNames?: string[];
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function rowToPlayer(row: typeof players.$inferSelect): PlayerRecord {
  const links = parseJson<PlayerLinks>(row.linksJson, {});
  // Correct old seed records on read without overwriting editorial changes.
  if (row.game === "aoe2" && row.slug === "mr-yo" && links.statsUrl === "https://aoe-elo.com/player/15/Mr_Yo") {
    links.statsUrl = "https://aoe-elo.com/player/19/Yo";
  }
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
    links,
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
  const originPhrase = country !== "INT" && countryName !== "International" ? ` from ${countryName}` : "";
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

export function collectSynthesizedPlayers(
  tournaments: readonly TournamentRecord[],
  existingSlugs: ReadonlySet<string>,
  targetSlug?: string,
): PlayerRecord[] {
  const drafts = new Map<string, SynthesizedDraft>();

  const consider = (
    name: string,
    tournament: TournamentRecord,
    extras: { country?: string; region?: string; team?: string; avatarUrl?: string },
  ) => {
    const trimmed = name.trim();
    if (!trimmed || PLACEHOLDER_LABEL.test(trimmed)) return;
    const slug = entrantSlug(trimmed, tournament.game);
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
    // Studio links directly to the archive by numeric ID. Do not invent a
    // second native profile for that participant or their bracket labels.
    const people = individuals(tournament);
    const linked = new Set(
      people
        .filter(
          (p) =>
            p.eventOnly ||
            (tournament.game === "aoe2" &&
              (rankedId(p.profileUrl) || /^\/games\/aoe2\/players\/[1-9]\d*$/.test(p.profileUrl ?? ""))),
        )
        .map((p) => playerKey(p.name, tournament.game)),
    );
    for (const participant of people) {
      if (linked.has(playerKey(participant.name, tournament.game))) continue;
      consider(participant.name, tournament, {
        country: participant.country,
        region: participant.region,
        team: participant.team,
        avatarUrl: participant.avatarUrl,
      });
    }
    if (isTeam(tournament)) continue;
    for (const round of tournament.bracket) {
      for (const match of round.matches) {
        for (const entrant of [match.entrantA, match.entrantB]) {
          if (linked.has(playerKey(entrant.label, tournament.game))) continue;
          consider(entrant.label, tournament, { country: entrant.country });
        }
      }
    }
  }

  return [...drafts.values()].map(draftToPlayerRecord);
}

const byCodePointName = (a: PlayerRecord, b: PlayerRecord): number =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

export type PlayerFilters = {
  game?: GameSlug;
  region?: string;
  search?: string;
};

export function playerList(
  rows: (typeof players.$inferSelect)[],
  tournaments: TournamentRecord[],
  filters?: PlayerFilters,
) {
  const persisted = rows.map(rowToPlayer);
  const existingSlugs = new Set(persisted.map((player) => player.slug));
  const synthesized = collectSynthesizedPlayers(tournaments, existingSlugs);
  let list = synthesized.length > 0 ? [...persisted, ...synthesized].sort(byCodePointName) : persisted;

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
          (player.fullName?.toLowerCase().includes(q) ?? false),
      );
    }
  }
  return list;
}

export function playerHistory(
  player: Pick<PlayerRecord, "slug" | "name"> & { game?: GameSlug },
  tournaments: TournamentRecord[],
): PlayerTournamentAppearance[] {
  const name = playerKey(player.name, player.game);
  const matchesPlayer = (label: string) => playerKey(label, player.game) === name;

  const appearances: PlayerTournamentAppearance[] = [];
  for (const tournament of tournaments) {
    if (player.game && tournament.game !== player.game) continue;
    const teams = isTeam(tournament);
    const participant = individuals(tournament).find((entry) => matchesPlayer(entry.name));
    if (participant?.eventOnly || (tournament.game === "aoe2" && rankedId(participant?.profileUrl))) continue;
    const matches = teams
      ? []
      : tournament.bracket.flatMap((round) =>
          round.matches.filter(
            (match) => matchesPlayer(match.entrantA.label) || matchesPlayer(match.entrantB.label),
          ),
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
    const rankedProfiles =
      !teams && tournament.game === "aoe2"
        ? Object.fromEntries(
            tournament.participants.flatMap((p) => {
              const id = rankedId(p.profileUrl);
              return id ? [[playerKey(p.name, tournament.game), id]] : [];
            }),
          )
        : {};
    const eventOnlyNames = teams
      ? []
      : tournament.participants.filter((p) => p.eventOnly).map((p) => playerKey(p.name, tournament.game));
    appearances.push({
      ...(eventOnlyNames.length && { eventOnlyNames }),
      ...(Object.keys(rankedProfiles).length && { rankedProfiles }),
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
        prizeDistribution: teams ? [] : prizeDistribution,
        bracket: teams ? [] : bracket,
      },
      seed: participant?.seed,
      region: participant?.region,
      confirmed: participant?.confirmed ?? false,
      matches,
    });
  }
  return appearances;
}

export interface PublicPlayerAppearance {
  slug: string;
  name: string;
  game: GameSlug;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  tier: PlayerTournamentAppearance["tournament"]["computedTier"];
  prizePoolUsd: number;
  seed: string | null;
  region: string | null;
  confirmed: boolean;
  matches: BracketMatch[];
}

export function toPublicAppearance(appearance: PlayerTournamentAppearance): PublicPlayerAppearance {
  return {
    slug: appearance.tournament.slug,
    name: appearance.tournament.name,
    game: appearance.tournament.game,
    startDate: appearance.tournament.startDate,
    endDate: appearance.tournament.endDate,
    status: appearance.tournament.status,
    tier: appearance.tournament.computedTier,
    prizePoolUsd: appearance.tournament.prizePoolUsd,
    seed: appearance.seed ?? null,
    region: appearance.region ?? null,
    confirmed: appearance.confirmed,
    matches: appearance.matches,
  };
}
