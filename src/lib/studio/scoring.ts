import { byes, editMatch, pending, scoreProblem, sides, winsNeeded } from "./bracket";
import { detailedResultProblem } from "@/lib/series-details";
import type { BracketMatch, SeriesGame, TournamentInput, TournamentRecord } from "@/lib/types";

export const scoreHeader = "X-OpenBracket-Score-Key";
export const maxScorekeepers = 16;
export const scoreApi = (slug: string) => "/api/v1/tournaments/" + encodeURIComponent(slug) + "/scores";
export const scoreAccessApi = (slug: string) =>
  "/api/v1/tournaments/" + encodeURIComponent(slug) + "/scorekeepers";
export const deskPath = (slug: string) => "/studio/events/scores?event=" + encodeURIComponent(slug);
export type ScorePass = {
  id: string;
  label: string;
  expiresAt: string;
  createdAt: string;
  matchId: string | null;
  matchLabel: string | null;
};
export type ScoreSession = { tournament: TournamentRecord; pass: ScorePass | null };
export type Result = {
  matchId: string;
  a: number;
  b: number;
  games?: SeriesGame[];
  status: "live" | "completed";
};
export type Fixture = { match: BracketMatch; round: string };

export function playable(match: BracketMatch) {
  return (
    !byes(match) &&
    match.status !== "completed" &&
    !match.ruling &&
    sides.every((side) => !pending(match[side].label)) &&
    match.entrantA.label !== match.entrantB.label
  );
}
export function eventOpen(t: TournamentRecord) {
  return t.status !== "cancelled" && t.status !== "completed";
}
export const fixtureList = (t: Pick<TournamentInput, "bracket">): Fixture[] =>
  t.bracket.flatMap((r) => r.matches.filter((m) => !byes(m)).map((match) => ({ match, round: r.title })));
export const matchLabel = (m: BracketMatch) => m.entrantA.label + " vs " + m.entrantB.label;
export function isFinal(m: BracketMatch, a: number, b: number) {
  return m.playAll ? a + b === m.bestOf : Math.max(a, b) === winsNeeded(m.bestOf);
}
export function scopeFor(t: Pick<TournamentInput, "game" | "teamSize">, m: BracketMatch) {
  // A redrawn slot with the same ID must not inherit another matchup's grant.
  return JSON.stringify([
    t.game,
    t.teamSize ?? 1,
    m.id,
    m.roundId,
    m.group ?? null,
    m.bestOf,
    !!m.playAll,
    ...sides.map((side) => [m[side].label, m[side].from?.id, m[side].from?.result]),
  ]);
}
export function scoredMatch(m: BracketMatch, result: Result): BracketMatch {
  return {
    ...m,
    status: result.status,
    games: result.games,
    entrantA: { ...m.entrantA, score: result.a },
    entrantB: { ...m.entrantB, score: result.b },
  };
}

// Server derives entrants, status transitions, winners and progression from
// the stored bracket. No other mutable tournament fields enter a score request.
export function recordResult(
  t: TournamentRecord,
  m: BracketMatch,
  result: Result,
): ReturnType<typeof advanceResult> {
  if (!eventOpen(t))
    return { error: "This tournament is closed. An organizer can change its status in Studio." };
  return advanceResult(t, m, result);
}

// Studio also uses this to preview historical results before publication.
export function advanceResult(
  t: Pick<TournamentInput, "bracket" | "game" | "teamSize">,
  m: BracketMatch,
  result: Result,
) {
  if (result.matchId !== m.id || !playable(m))
    return { error: "This match cannot be scored. Check the opponents or edit a final result in Studio." };
  if (m.games?.length && !result.games?.length) return { error: "Use the game log to update this series." };
  const next = scoredMatch(m, result);
  const issue = scoreProblem(next);
  if (issue) return { error: issue };
  if (!m.playAll && result.status === "completed" && result.a + result.b > m.bestOf)
    return { error: "The score exceeds the number of games in this series." };
  const bracket = editMatch(t.bracket, m.id, next);
  for (const [index, round] of bracket.entries()) {
    if (round === t.bracket[index]) continue;
    for (const [position, match] of round.matches.entries()) {
      const previous = t.bracket[index].matches[position];
      if (previous === match || previous.id === m.id || byes(previous)) continue;
      if (
        previous.status !== "pending" ||
        previous.games?.length ||
        previous.ruling ||
        sides.some((s) => (previous[s].score ?? 0) > 0 || previous[s].winner)
      )
        return { error: "This would replace a later result. Review the bracket in Studio." };
    }
  }
  const problem = detailedResultProblem({ game: t.game, teamSize: t.teamSize, bracket });
  return problem ? { error: problem } : { bracket };
}
