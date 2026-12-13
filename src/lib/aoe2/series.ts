import type { Competition, Competitor } from "./catalog";
import { archiveEvent } from "./identity";
import type { LocalIndex } from "./local";

export type Standing = {
  id: number;
  rank: number;
  previousRank: number | null;
  elo: number;
  change: number;
  series: number;
  wins: number;
  tournaments: number;
  eloByWeek: number[];
};
export type Decision = "forfeit" | "admin" | "other" | null;
export type SeriesRow = [
  date: string | null,
  stage: string | null,
  bestOf: number | null,
  a: number,
  b: number,
  scoreA: number,
  scoreB: number,
  winner: number | null,
  ratingA: number | null,
  ratingB: number | null,
  changeA: number | null,
  changeB: number | null,
  decision: Decision,
];
export type ScoreSheet = {
  id: number;
  checked: string;
  games: number | null;
  prize: number | null;
  reported?: (number | null)[];
  heldFields?: { row: number; date?: string; stage?: string }[];
  evidence?: Competition["evidence"];
  placement?: string | null;
  podium: (number | null)[];
  rows: SeriesRow[];
};
export type TournamentResults = {
  weeklyChecked: string | null;
  weekly: Standing[];
  events: ScoreSheet[];
};

type Side = {
  href?: string;
  id: number;
  name: string;
  score: number;
  rating: number | null;
  change: number | null;
};
export type Match = {
  date: string | null;
  playAll?: boolean;
  unscored?: boolean;
  matchId?: string;
  origin?: "organizer" | "community";
  eventEnd?: string;
  stage: string | null;
  bestOf: number | null;
  left: Side;
  right: Side;
  winner: number | null;
  event: string;
  season?: string;
  eventId?: number;
  href: string;
  decision: Decision;
};

export function describeSeries(
  row: SeriesRow,
  event: Pick<Competition, "id" | "name"> & { end?: string },
  players: ReadonlyMap<number, Pick<Competitor, "name">>,
  left?: number,
): Match {
  const [date, stage, bestOf, a, b, scoreA, scoreB, winner, ratingA, ratingB, changeA, changeB, decision] = row;
  const first = {
    id: a,
    name: players.get(a)?.name ?? "Unknown",
    score: scoreA,
    rating: ratingA,
    change: changeA,
  };
  const second = {
    id: b,
    name: players.get(b)?.name ?? "Unknown",
    score: scoreB,
    rating: ratingB,
    change: changeB,
  };
  return {
    date,
    stage,
    bestOf,
    event: event.name,
    ...(!date && event.end && { season: event.end.slice(0, 4), eventEnd: event.end }),
    ...(scoreA === 0 && scoreB === 0 && !winner && !decision && { unscored: true }),
    eventId: event.id || undefined,
    href: archiveEvent(event.id),
    winner,
    decision,
    left: left === b ? second : first,
    right: left === b ? first : second,
  };
}

export function recentFirst(a: Match, b: Match) {
  // Source order breaks same-day ties, including playoff rounds on one day.
  return (b.date ?? b.eventEnd ?? "").localeCompare(a.date ?? a.eventEnd ?? "");
}

export function seriesTotals(matches: Match[], player: number) {
  let wins = 0,
    losses = 0,
    gamesWon = 0,
    gamesLost = 0,
    decisions = 0,
    count = 0;
  for (const match of matches) {
    if (match.left.id !== player && match.right.id !== player) continue;
    count++;
    if (match.winner === player) wins++;
    else if (match.winner) losses++;
    if (match.decision) decisions++;
    gamesWon += match.left.id === player ? match.left.score : match.right.score;
    gamesLost += match.left.id === player ? match.right.score : match.left.score;
  }
  return { wins, losses, gamesWon, gamesLost, decisions, unresolved: count - wins - losses };
}

export const finalStage = (stage: string | null) =>
  /^(?:(?:Playoffs|Final Stage|Grand Finals|Double-elimination Stage|Top (?:8|16|32|64|128)) \| )?(?:grand |grand-|the |playoffs? (?:- )?)?final(?:s|e)?(?: reset| match)?$/i.test(
    stage?.trim() ?? "",
  );

export const hasResult = (row: SeriesRow) => !!(row[5] || row[6] || row[7] || row[12]);

const pairKey = (event: number, a: number, b: number) => [event, Math.min(a, b), Math.max(a, b)].join("/");
const stageClass = (name: string | null) => {
  if (finalStage(name)) return "final";
  if (
    name &&
    /\b(?:group|swiss|quarter[- ]?finals?|semi[- ]?finals?|round of \d+|upper bracket|lower bracket|loser bracket|winner bracket|wb|lb)\b/i.test(
      name,
    )
  )
    return "earlier";
};

// Prefer the ratings source for overlapping results. An explicit final is
// distinct from earlier rounds between those same two people. A vague label
// or a different day alone is insufficient evidence of a rematch.
function priorMeeting(prior: Match[], hosted: Match) {
  const stage = stageClass(hosted.stage);
  if (!stage) return true;
  return prior.some((match) => {
    const previous = stageClass(match.stage);
    if (!previous || previous === stage) return true;
    if (!match.date || !hosted.date) return false;
    return stage === "final" ? hosted.date < match.date : hosted.date > match.date;
  });
}

// Profiles, head-to-head and the global results feed use the same eligibility
// and duplicate checks. No team or unlinked handle is an individual rival.
export function hostedResults(
  base: Match[],
  local: LocalIndex | undefined,
  people: ReadonlyMap<number, { name: string }>,
  focus?: number,
) {
  const matches: Match[] = [];
  if (!local?.matches.length) return matches;
  const events = new Map(local.events.map((event) => [event.href, event]));
  const covered = new Map<string, Match[]>();
  for (const row of local.matches) {
    if (focus && row.a !== focus && row.b !== focus) continue;
    const event = events.get(row.event);
    const source = event?.eloId ?? event?.sourceEventId;
    if (source) covered.set(pairKey(source, row.a, row.b), []);
  }
  if (covered.size)
    for (const match of base) {
      if (
        match.eventId &&
        !match.origin &&
        (match.winner || match.decision || match.left.score || match.right.score)
      )
        covered.get(pairKey(match.eventId, match.left.id, match.right.id))?.push(match);
    }
  for (const row of local.matches) {
    if (focus && row.a !== focus && row.b !== focus) continue;
    if (!people.has(row.a) || !people.has(row.b) || row.a === row.b) continue;
    const event = events.get(row.event);
    if (!event || (!row.scoreA && !row.scoreB && !row.winner && !row.decision)) continue;
    const winner = row.winner ?? (row.scoreA === row.scoreB ? null : row.scoreA > row.scoreB ? row.a : row.b);
    const match = describeSeries(
      [
        row.day ?? null,
        row.round,
        row.bestOf ?? null,
        row.a,
        row.b,
        row.scoreA,
        row.scoreB,
        winner,
        null,
        null,
        null,
        null,
        row.decision ?? null,
      ],
      { id: event.eloId ?? 0, name: event.name, end: event.end },
      people,
      focus,
    );
    const source = event.eloId ?? event.sourceEventId;
    const coveredBy = source ? covered.get(pairKey(source, row.a, row.b)) : undefined;
    if (coveredBy?.length && priorMeeting(coveredBy, match)) continue;
    matches.push({
      ...match,
      href: event.href,
      origin: event.verified ? "organizer" : "community",
      playAll: row.playAll,
      matchId: row.matchId,
      unscored: row.unscored,
    });
  }
  return matches;
}

export function meetingsFor(
  a: Competitor,
  b: Competitor,
  events: Competition[],
  archive: TournamentResults | null,
  local?: LocalIndex,
) {
  const people = new Map([
    [a.id, a],
    [b.id, b],
  ]);
  const sources = new Map(events.map((event) => [event.id, event]));
  const matches: Match[] = [];
  for (const sheet of archive?.events ?? []) {
    const event = sources.get(sheet.id);
    if (!event) continue;
    for (const row of sheet.rows) {
      if (!people.has(row[3]) || !people.has(row[4]) || !hasResult(row)) continue;
      matches.push(describeSeries(row, event, people, a.id));
    }
  }
  return matches.concat(hostedResults(matches, local, people, a.id)).sort(recentFirst);
}

export const percent = (won: number, total: number) => (total ? ((won / total) * 100).toFixed(1) + "%" : "–");
export const signed = (n: number) => (n > 0 ? "+" + n : String(n).replace("-", "−"));
