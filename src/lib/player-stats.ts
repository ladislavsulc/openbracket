import { playerKey } from "./aoe2/identity";
import type { PlayerTournamentAppearance } from "@/db/players-repository";
import type {
  BracketMatch,
  PrizeDistributionRow,
  PlayerRecord,
  Tier,
  TournamentStatus,
} from "@/lib/types";

/**
 * Pure analytics for player profiles. Everything here is derived from the
 * player record, their tournament appearances, and the directory, so it can be
 * unit-tested without a database and reused by the API or UI.
 */

export type TournamentLike = PlayerTournamentAppearance["tournament"];

export type Medal = "gold" | "silver" | "bronze";

export interface Placement {
  /** Best finishing position in the band (1 for a title, 3 for 3rd–4th). */
  rank: number;
  label: string;
  medal: Medal | null;
}

export type MatchOutcome = "win" | "loss" | null;

export interface ProfileMatch {
  id: string;
  matchId: string;
  tournamentSlug: string;
  tournamentName: string;
  tournamentTier: Tier;
  tournamentStatus: TournamentStatus;
  isLan: boolean;
  roundId: string;
  round: string;
  roundTitle: string;
  status: BracketMatch["status"];
  bestOf: number;
  playAll?:boolean;
  ruling?:BracketMatch["ruling"];
  scheduledAt: string | null;
  dateKey: string;
  opponent: string;
  rankedProfile?: number;
  eventOnly?: true;
  opponentCountry?: string;
  opponentSlug: string | null;
  playerScore: number | null;
  opponentScore: number | null;
  outcome: MatchOutcome;
}

export interface TournamentResult {
  slug: string;
  name: string;
  game: PlayerRecord["game"];
  status: TournamentStatus;
  tier: Tier;
  startDate: string;
  endDate: string;
  location: string;
  isLan: boolean;
  prizePoolUsd: number;
  seed: string | null;
  region: string | null;
  confirmed: boolean;
  placement: Placement | null;
  prizeEarnedUsd: number;
  wins: number;
  losses: number;
  matches: ProfileMatch[];
}

export interface RecentFormItem {
  outcome: Exclude<MatchOutcome, null>;
  opponent: string;
  opponentCountry?: string;
  opponentSlug: string | null;
  playerScore: number | null;
  opponentScore: number | null;
  tournamentSlug: string;
  tournamentName: string;
  round: string;
  dateKey: string;
}

export interface NextMatch {
  match: ProfileMatch;
  tournamentSlug: string;
  tournamentName: string;
  tournamentTier: Tier;
  tournamentStatus: TournamentStatus;
  isLan: boolean;
  isLive: boolean;
}

export interface HeadToHeadEntry {
  opponent: string;
  opponentCountry?: string;
  opponentSlug: string | null;
  seriesWins: number;
  seriesLosses: number;
  gameWins: number;
  gameLosses: number;
  lastPlayedAt: string;
}

export interface RosterMember {
  slug: string;
  name: string;
  fullName?: string;
  game: PlayerRecord["game"];
  country: string;
  countryName: string;
  team?: string;
  role?: string;
  avatarUrl?: string;
}

export interface Roster {
  kind: "teammates" | "peers";
  label: string;
  players: RosterMember[];
}

export type PlayerActivityStatus = "live" | "upcoming" | "active";

export interface PlayerProfileStats {
  tournamentCount: number;
  liveCount: number;
  upcomingCount: number;
  completedCount: number;
  sTierCount: number;
  lanCount: number;
  seriesWins: number;
  seriesLosses: number;
  seriesWinRate: number | null;
  gameWins: number;
  gameLosses: number;
  gameWinRate: number | null;
  titles: number;
  podiums: number;
  bestFinish: Placement | null;
  prizeEarnedUsd: number;
  prizePoolCompetedUsd: number;
  status: PlayerActivityStatus;
  results: TournamentResult[];
  matches: ProfileMatch[];
  recentForm: RecentFormItem[];
  nextMatch: NextMatch | null;
  headToHead: HeadToHeadEntry[];
  roster: Roster;
}

export const PLACEHOLDER_LABEL = /^(bye|winner|loser|tbd|to be determined|high|low)\b/i;

const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};

const MATCH_STATUS_RANK: Record<BracketMatch["status"], number> = {
  live: 0,
  pending: 1,
  completed: 2,
};

const RECENT_FORM_LIMIT = 8;
const ROSTER_LIMIT = 8;

const normalizeName = (name: string): string => name.trim().toLowerCase();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when the bracket label is the player's handle or full name (optionally decorated, e.g. "Hera (Team Vitality)"). */
export function isPlayerLabel(label: string, player: Pick<PlayerRecord, "name" | "fullName"> & Partial<Pick<PlayerRecord, "game">>): boolean {
  const value = playerKey(label, player.game);
  return [player.name, player.fullName ?? ""].some((name) => {
    const normalized = playerKey(name, player.game);
    if (!normalized) return false;
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalized)}([^a-z0-9]|$)`, "i").test(value);
  });
}

export function roundLabel(roundId: string): string {
  return roundId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

export function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

/** Which side of the match the player occupies, or null when they are not in it. */
export function resolvePlayerSide(
  match: BracketMatch,
  player: Pick<PlayerRecord, "name" | "fullName"> & Partial<Pick<PlayerRecord, "game">>
): "A" | "B" | null {
  const exact = [match.entrantA.label, match.entrantB.label].map((label) => {
    const value = playerKey(label, player.game);
    return [player.name, player.fullName ?? ""].some((name) => playerKey(name, player.game) === value);
  });
  if (exact[0] && !exact[1]) return "A";
  if (exact[1] && !exact[0]) return "B";
  if (exact[0] && exact[1]) return null;
  const inA = isPlayerLabel(match.entrantA.label, player);
  const inB = isPlayerLabel(match.entrantB.label, player);
  if (inA && !inB) return "A";
  if (inB && !inA) return "B";
  return null;
}

export function resolveOutcome(match: BracketMatch, playerIsB: boolean): MatchOutcome {
  if (match.status !== "completed") return null;
  const mine = playerIsB ? match.entrantB : match.entrantA;
  const theirs = playerIsB ? match.entrantA : match.entrantB;
  if (mine.winner === true) return "win";
  if (theirs.winner === true) return "loss";
  if (mine.score === null || mine.score === undefined) return null;
  if (theirs.score === null || theirs.score === undefined) return null;
  if (mine.score === theirs.score) return null;
  return mine.score > theirs.score ? "win" : "loss";
}

function placementFor(roundIndex: number, rounds: TournamentLike["bracket"], fieldSize: number): Placement {
  const matches = rounds[roundIndex]?.matches.length ?? 1;
  // Everyone who advances from a round finishes above the losers of that round,
  // so a round with N matches pushes its losers into places N+1 through 2N.
  const low = matches + 1;
  const high = Math.max(low, Math.min(matches * 2, fieldSize));
  const label = low === high ? ordinal(low) : `${ordinal(low)}–${ordinal(high)}`;
  const medal: Medal | null = low === 1 ? "gold" : low === 2 ? "silver" : low === 3 ? "bronze" : null;
  return { rank: low, label, medal };
}

/**
 * Derives a finish for a completed bracket: the champion when the player won the
 * deciding match, otherwise the elimination band of their last completed match.
 */
export function inferTournamentPlacement(
  tournament: TournamentLike,
  player: Pick<PlayerRecord, "name" | "fullName"> & Partial<Pick<PlayerRecord, "game">>
): Placement | null {
  if (tournament.status !== "completed") return null;
  const rounds = tournament.bracket;
  let latest: { roundIndex: number; key: string; match: BracketMatch; side: "A" | "B" } | null = null;
  for (const [roundIndex, round] of rounds.entries()) {
    for (const match of round.matches) {
      if (match.status !== "completed") continue;
      const side = resolvePlayerSide(match, player);
      if (!side) continue;
      const key = match.playedOn ?? match.scheduledAt ?? tournament.endDate;
      if (
        !latest ||
        roundIndex > latest.roundIndex ||
        (roundIndex === latest.roundIndex && key.localeCompare(latest.key) > 0)
      ) {
        latest = { roundIndex, key, match, side };
      }
    }
  }
  if (!latest) return null;
  const outcome = resolveOutcome(latest.match, latest.side === "B");
  if (outcome === null) return null;
  const won = outcome === "win";
  const round = rounds[latest.roundIndex];
  if (latest.match.playAll || [latest.match.entrantA.label,latest.match.entrantB.label].includes("BYE") ||
      round.stage && ["league","group","swiss","upper"].includes(round.stage)) return null;
  if (round.stage === "lower") {
    // Every remaining loss in the lower bracket eliminates one more player.
    if (won) return null;
    const remaining = rounds.slice(latest.roundIndex+1).filter(r => r.stage === "lower")
      .flatMap(r => r.matches).filter(m => ![m.entrantA.label,m.entrantB.label].includes("BYE")).length;
    const count = round.matches.filter(m => ![m.entrantA.label,m.entrantB.label].includes("BYE")).length;
    const low = 3 + remaining, high = Math.min(tournament.participantCount,low + count - 1);
    if (low > high) return null;
    return { rank:low,label:low === high ? ordinal(low) : ordinal(low) + "–" + ordinal(high),medal:low === 3 ? "bronze" : null };
  }
  // Standalone source results do not describe an elimination tree. A last
  // listed match is only a final when it is explicitly identified as one.
  if (!round.stage && (latest.match.playedOn || /^E\d+-/.test(latest.match.id)) &&
      !/^(?:grand |grand-|the |playoffs? (?:- )?)?final(?:s|e)?(?: reset| match)?$/i.test(round.title.trim())) return null;
  const isDecidingMatch = latest.roundIndex === rounds.length - 1 && round?.matches.length === 1;
  if (won) {
    return isDecidingMatch ? { rank: 1, label: ordinal(1), medal: "gold" } : null;
  }
  return placementFor(latest.roundIndex, rounds, tournament.participantCount);
}

function parsePlacementRange(label: string): [number, number] | null {
  const numbers = label.match(/\d+/g)?.map(Number) ?? [];
  if (numbers.length === 0) return null;
  if (numbers.length === 1) return [numbers[0] ?? 0, numbers[0] ?? 0];
  return [numbers[0] ?? 0, numbers[numbers.length - 1] ?? 0];
}

/**
 * Matches a finish (e.g. `3rd–4th`) against prize rows, tolerating en-dash and
 * hyphen ranges, and returns the per-player amount recorded on OpenBracket.
 */
export function inferPrizeEarnedUsd(
  placementLabel: string | null | undefined,
  prizeDistribution: readonly PrizeDistributionRow[] | undefined
): number {
  if (!placementLabel || !prizeDistribution) return 0;
  const range = parsePlacementRange(placementLabel);
  if (!range) return 0;
  for (const row of prizeDistribution) {
    const rowRange = parsePlacementRange(row.placement);
    if (!rowRange) continue;
    if (rowRange[0] <= range[0] && range[1] <= rowRange[1]) {
      return row.amountUsd;
    }
  }
  return 0;
}

function listMatches(
  appearance: PlayerTournamentAppearance,
  player: Pick<PlayerRecord, "name" | "fullName"> & Partial<Pick<PlayerRecord, "game">>,
  lookupOpponent: (label: string) => PlayerRecord | undefined
): ProfileMatch[] {
  const { tournament } = appearance;
  return appearance.matches
    .filter((match) => ![match.entrantA, match.entrantB].some(entrant => entrant.label === "BYE"))
    .filter((match) => match.status !== "pending" || Boolean(match.scheduledAt))
    .map((match) => {
      const side = resolvePlayerSide(match, player);
      const playerIsB = side === "B";
      const mine = playerIsB ? match.entrantB : match.entrantA;
      const theirs = playerIsB ? match.entrantA : match.entrantB;
      const round = tournament.bracket.find((entry) => entry.id === match.roundId);
      const label = roundLabel(match.roundId);
      const opponentKey = playerKey(theirs.label, player.game);
      const rankedProfile = appearance.rankedProfiles && Object.hasOwn(appearance.rankedProfiles, opponentKey)
        ? appearance.rankedProfiles[opponentKey] : undefined;
      const eventOnly=appearance.eventOnlyNames?.includes(opponentKey);
      const opponentRecord = eventOnly || rankedProfile || PLACEHOLDER_LABEL.test(theirs.label)
        ? undefined
        : lookupOpponent(theirs.label);
      return {
        id: `${tournament.slug}:${match.id}`,
        matchId: match.id,
        tournamentSlug: tournament.slug,
        tournamentName: tournament.name,
        tournamentTier: tournament.computedTier,
        tournamentStatus: tournament.status,
        isLan: tournament.isLan,
        roundId: match.roundId,
        round: label,
        roundTitle: round?.title ?? label,
        status: match.status,
        bestOf: match.bestOf,
        playAll:match.playAll, ruling:match.ruling,
        scheduledAt: match.scheduledAt ?? null,
        dateKey: match.playedOn ?? match.scheduledAt ?? tournament.startDate,
        opponent: theirs.label,
        ...(rankedProfile ? { rankedProfile } : {}),
        ...(eventOnly && {eventOnly:true as const}),
        opponentCountry: theirs.country ?? opponentRecord?.country,
        opponentSlug: opponentRecord?.slug ?? null,
        playerScore: mine.score ?? null,
        opponentScore: theirs.score ?? null,
        outcome: resolveOutcome(match, playerIsB),
      };
    });
}

export function compareAppearances(
  a: PlayerTournamentAppearance,
  b: PlayerTournamentAppearance
): number {
  const rank = STATUS_RANK[a.tournament.status] - STATUS_RANK[b.tournament.status];
  if (rank !== 0) return rank;
  const delta = a.tournament.startDate.localeCompare(b.tournament.startDate);
  return a.tournament.status === "upcoming" ? delta : -delta;
}

function compareMatches(a: ProfileMatch, b: ProfileMatch): number {
  const rank = MATCH_STATUS_RANK[a.status] - MATCH_STATUS_RANK[b.status];
  if (rank !== 0) return rank;
  const delta = a.dateKey.localeCompare(b.dateKey);
  return a.status === "completed" ? -delta : delta;
}

function winRate(wins: number, losses: number): number | null {
  const total = wins + losses;
  return total === 0 ? null : Math.round((wins / total) * 1000) / 10;
}

export function computePlayerProfileStats(
  player: PlayerRecord,
  appearances: readonly PlayerTournamentAppearance[],
  allPlayers: readonly PlayerRecord[]
): PlayerProfileStats {
  const directory = new Map<string, PlayerRecord>();
  for (const entry of allPlayers) {
    if (entry.game !== player.game) continue;
    directory.set(playerKey(entry.name, player.game), entry);
    if (entry.fullName) directory.set(normalizeName(entry.fullName), entry);
  }
  const lookupOpponent = (label: string): PlayerRecord | undefined =>
    directory.get(playerKey(label, player.game));

  const ordered = [...appearances].sort(compareAppearances);
  const results: TournamentResult[] = ordered.map((appearance) => {
    const matches = listMatches(appearance, player, lookupOpponent);
    const placement = inferTournamentPlacement(appearance.tournament, player);
    const wins = matches.filter((match) => match.outcome === "win").length;
    const losses = matches.filter((match) => match.outcome === "loss").length;
    return {
      slug: appearance.tournament.slug,
      name: appearance.tournament.name,
      game: appearance.tournament.game,
      status: appearance.tournament.status,
      tier: appearance.tournament.computedTier,
      startDate: appearance.tournament.startDate,
      endDate: appearance.tournament.endDate,
      location: appearance.tournament.location,
      isLan: appearance.tournament.isLan,
      prizePoolUsd: appearance.tournament.prizePoolUsd,
      seed: appearance.seed ?? null,
      region: appearance.region ?? null,
      confirmed: appearance.confirmed,
      placement,
      prizeEarnedUsd: inferPrizeEarnedUsd(placement?.label, appearance.tournament.prizeDistribution),
      wins,
      losses,
      matches,
    };
  });

  const matches = results.flatMap((result) => result.matches).sort(compareMatches);
  const completed = matches.filter((match) => match.status === "completed");
  const seriesWins = completed.filter((match) => match.outcome === "win").length;
  const seriesLosses = completed.filter((match) => match.outcome === "loss").length;
  const scored = completed.filter((match) => match.playerScore !== null && match.opponentScore !== null);
  const gameWins = scored.reduce((total, match) => total + (match.playerScore ?? 0), 0);
  const gameLosses = scored.reduce((total, match) => total + (match.opponentScore ?? 0), 0);

  const placements = results
    .map((result) => result.placement)
    .filter((placement): placement is Placement => placement !== null);
  const bestFinish = placements.reduce<Placement | null>(
    (best, placement) => (!best || placement.rank < best.rank ? placement : best),
    null
  );

  const active = results.filter((result) => result.status !== "cancelled");
  const liveCount = results.filter((result) => result.status === "live").length;
  const upcomingCount = results.filter((result) => result.status === "upcoming").length;
  const status: PlayerActivityStatus =
    liveCount > 0 ? "live" : upcomingCount > 0 ? "upcoming" : "active";

  const nextCandidate = matches.find(
    (match) => match.status === "live" || (match.status === "pending" && match.scheduledAt)
  );
  const nextMatch: NextMatch | null = nextCandidate
    ? {
        match: nextCandidate,
        tournamentSlug: nextCandidate.tournamentSlug,
        tournamentName: nextCandidate.tournamentName,
        tournamentTier: nextCandidate.tournamentTier,
        tournamentStatus: nextCandidate.tournamentStatus,
        isLan: nextCandidate.isLan,
        isLive: nextCandidate.status === "live",
      }
    : null;

  const recentForm: RecentFormItem[] = [...completed]
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .filter((match): match is ProfileMatch & { outcome: Exclude<MatchOutcome, null> } => match.outcome !== null)
    .slice(0, RECENT_FORM_LIMIT)
    .map((match) => ({
      outcome: match.outcome,
      opponent: match.opponent,
      opponentCountry: match.opponentCountry,
      opponentSlug: match.opponentSlug,
      playerScore: match.playerScore,
      opponentScore: match.opponentScore,
      tournamentSlug: match.tournamentSlug,
      tournamentName: match.tournamentName,
      round: match.round,
      dateKey: match.dateKey,
    }));

  const headToHeadMap = new Map<string, HeadToHeadEntry>();
  for (const match of completed) {
    if (!match.outcome || match.eventOnly) continue;
    const key = match.rankedProfile ? "de:" + match.rankedProfile : playerKey(match.opponent, player.game);
    const entry = headToHeadMap.get(key) ?? {
      opponent: match.opponent,
      opponentCountry: match.opponentCountry,
      opponentSlug: match.opponentSlug,
      seriesWins: 0,
      seriesLosses: 0,
      gameWins: 0,
      gameLosses: 0,
      lastPlayedAt: match.dateKey,
    };
    if (match.outcome === "win") entry.seriesWins += 1;
    else entry.seriesLosses += 1;
    entry.gameWins += match.playerScore ?? 0;
    entry.gameLosses += match.opponentScore ?? 0;
    if (match.dateKey.localeCompare(entry.lastPlayedAt) > 0) {
      entry.lastPlayedAt = match.dateKey;
      entry.opponent = match.opponent;
      entry.opponentCountry = match.opponentCountry;
    }
    if (!entry.opponentSlug && match.opponentSlug) entry.opponentSlug = match.opponentSlug;
    headToHeadMap.set(key, entry);
  }
  const headToHead = [...headToHeadMap.values()].sort(
    (a, b) =>
      b.seriesWins + b.seriesLosses - (a.seriesWins + a.seriesLosses) ||
      b.seriesWins - a.seriesWins ||
      b.lastPlayedAt.localeCompare(a.lastPlayedAt)
  );

  const toMember = (entry: PlayerRecord): RosterMember => ({
    slug: entry.slug,
    name: entry.name,
    fullName: entry.fullName,
    game: entry.game,
    country: entry.country,
    countryName: entry.countryName,
    team: entry.team,
    role: entry.role,
    avatarUrl: entry.avatarUrl,
  });
  let roster: Roster;
  if (player.team) {
    const teammates = allPlayers
      .filter(
        (entry) => entry.slug !== player.slug && entry.team?.trim().toLowerCase() === player.team?.trim().toLowerCase()
      )
      .sort(
        (a, b) =>
          Number(b.game === player.game) - Number(a.game === player.game) ||
          a.name.localeCompare(b.name)
      )
      .slice(0, ROSTER_LIMIT)
      .map(toMember);
    roster = { kind: "teammates", label: player.team, players: teammates };
  } else {
    const peers = allPlayers
      .filter(
        (entry) =>
          entry.slug !== player.slug &&
          entry.game === player.game &&
          (entry.country === player.country || entry.region === player.region)
      )
      .sort(
        (a, b) =>
          Number(b.country === player.country) - Number(a.country === player.country) ||
          a.name.localeCompare(b.name)
      )
      .slice(0, 6)
      .map(toMember);
    roster = { kind: "peers", label: `${player.countryName} · ${player.region}`, players: peers };
  }

  return {
    tournamentCount: results.length,
    liveCount,
    upcomingCount,
    completedCount: results.filter((result) => result.status === "completed").length,
    sTierCount: active.filter((result) => result.tier === "S").length,
    lanCount: active.filter((result) => result.isLan).length,
    seriesWins,
    seriesLosses,
    seriesWinRate: winRate(seriesWins, seriesLosses),
    gameWins,
    gameLosses,
    gameWinRate: winRate(gameWins, gameLosses),
    titles: placements.filter((placement) => placement.rank === 1).length,
    podiums: placements.filter((placement) => placement.medal !== null).length,
    bestFinish,
    prizeEarnedUsd: results.reduce((total, result) => total + result.prizeEarnedUsd, 0),
    prizePoolCompetedUsd: active.reduce((total, result) => total + result.prizePoolUsd, 0),
    status,
    results,
    matches,
    recentForm,
    nextMatch,
    headToHead,
    roster,
  };
}
