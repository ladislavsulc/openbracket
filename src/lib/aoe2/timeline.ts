import type { Competition, Competitor } from "./catalog";
import {
  describeSeries,
  hostedResults,
  finalStage,
  hasResult,
  type Match,
  type TournamentResults,
} from "./series";
import type { LocalIndex } from "./local";
import { searchText } from "./calendar";
import { playerSearch } from "./client";

export function matchFeed(
  tournaments: Competition[],
  players: Competitor[],
  archive: TournamentResults | null,
  local?: LocalIndex,
) {
  const people = new Map(players.map((p) => [p.id, p]));
  const events = new Map(tournaments.map((e) => [e.id, e]));
  const host = new Map(local?.events.map((e) => [e.href, e]));
  const entries: { match: Match; order: string }[] = [];
  function add(match: Match, end: string) {
    if (!match.winner && !match.decision && !match.left.score && !match.right.score) return;
    if (!match.date) match.season = end.slice(0, 4);
    entries.push({ match, order: match.date ?? end });
  }
  for (const sheet of archive?.events ?? []) {
    const event = events.get(sheet.id);
    if (!event) continue;
    for (const row of sheet.rows) {
      if (!people.has(row[3]) || !people.has(row[4])) continue;
      if (!hasResult(row)) continue;
      add(describeSeries(row, event, people), event.end);
    }
  }
  if (local?.matches.length) {
    const current = entries.map((item) => item.match);
    for (const match of hostedResults(current, local, people)) add(match, host.get(match.href)!.end);
  }
  for (const row of local?.other ?? []) {
    const event = host.get(row.event);
    if (!event) continue;
    // Negative IDs only distinguish the sides of this single match in the UI.
    // These entrants never participate in an Elo aggregate or player link.
    const left = { ...row.left, id: row.left.id ?? -1, score: row.scoreA, rating: null, change: null };
    const right = { ...row.right, id: row.right.id ?? -2, score: row.scoreB, rating: null, change: null };
    add(
      {
        left,
        right,
        origin: event.verified ? "organizer" : "community",
        winner: row.winner === "left" ? left.id : row.winner === "right" ? right.id : null,
        event: event.name,
        href: row.event,
        eventId: event.eloId,
        date: row.day ?? null,
        bestOf: row.bestOf ?? null,
        stage: row.round,
        decision: row.decision ?? null,
        playAll: row.playAll,
        matchId: row.matchId,
        unscored: row.unscored,
      },
      event.end,
    );
  }
  return entries.sort((a, b) => b.order.localeCompare(a.order)).map((row) => row.match);
}

export { finalStage };

export const seriesTypes: [string, string][] = [
  ["", "All series"],
  ["final", "Finals"],
  ["decider", "Deciding game"],
  ["long", "5+ games"],
  ["decision", "Administrative results"],
];
export function seriesType(kind: string, m: Match) {
  if (kind === "final") return finalStage(m.stage);
  if (kind === "decider")
    return !!(
      !m.playAll &&
      m.bestOf &&
      m.bestOf > 1 &&
      m.winner &&
      !m.decision &&
      m.left.score + m.right.score === m.bestOf
    );
  if (kind === "decision") return !!m.decision;
  if (kind === "long") return m.left.score + m.right.score >= 5;
  return true;
}

export function indexMatches(matches: Match[], players: Competitor[]) {
  const search = new Map(players.map((p) => [p.id, playerSearch(p)]));
  const names = new Map<string, string>();
  return matches.map((match) => {
    let tournament = names.get(match.event);
    if (!tournament) {
      tournament = searchText(match.event);
      names.set(match.event, tournament);
    }
    const year = match.date?.slice(0, 4) ?? match.season;
    const terms = [
      tournament,
      search.get(match.left.id) ?? searchText(match.left.name),
      search.get(match.right.id) ?? searchText(match.right.name),
      searchText(match.stage ?? ""),
      searchText(match.date ?? year ?? ""),
    ].join(" ");
    return { terms, year, match };
  });
}
