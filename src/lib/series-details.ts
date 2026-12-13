import civilizations from "@/content/aoe2/civilizations.json";
import type { BracketMatch, BracketRound, GameSlug, SeriesGame } from "./types";

export const civNames = civilizations.rows.map((c) => c.name).sort();
const known = new Set(civNames);
export function formatSeries(match: Pick<BracketMatch, "bestOf" | "playAll">) {
  return match.playAll ? "All " + match.bestOf : "Bo" + match.bestOf;
}

export function gameScore(games: SeriesGame[]) {
  let a = 0,
    b = 0;
  for (const game of games) {
    if (game.winner === "A") a++;
    if (game.winner === "B") b++;
  }
  return { a, b };
}

export const victory = (m: Pick<BracketMatch, "bestOf" | "playAll">) =>
  m.playAll ? m.bestOf : Math.floor(m.bestOf / 2) + 1;

export function logProblem(m: BracketMatch) {
  const games = m.games ?? [];
  const a = m.entrantA.score,
    b = m.entrantB.score;
  if (m.ruling) {
    if (m.status !== "completed") return "A ruling must also finish the series.";
    if ((a == null) !== (b == null)) return "Record both partial scores or leave both blank for a ruling.";
  }
  if (
    (m.playAll || m.ruling || games.length) &&
    ((a ?? 0) + (b ?? 0) > m.bestOf || Math.max(a ?? 0, b ?? 0) > victory(m))
  )
    return "There are more wins than the series allows.";
  if (!games.length) return;
  const score = gameScore(games);
  if (score.a !== a || score.b !== b) return "The match score must match the game log.";
  if (!m.playAll && games.length > 1) {
    const before = gameScore(games.slice(0, -1));
    if (Math.max(before.a, before.b) >= victory(m)) return "Remove games played after the deciding win.";
  }
}

// Keep legacy score-only brackets readable while enforcing the additional
// invariants on fixed-length series, rulings and per-game records.
export function detailedResultProblem(input: {
  game: GameSlug;
  teamSize?: number;
  bracket: BracketRound[];
}): string | undefined {
  const size = input.teamSize ?? 1;
  for (const round of input.bracket)
    for (const match of round.matches) {
      const { games, ruling, playAll } = match;
      if (!games?.length && !ruling && !playAll) continue;
      const prefix = round.title + " · " + match.id + " — ";
      const error = logProblem(match);
      if (error) return prefix + error;
      if (playAll && (match.nextMatchId || (round.stage && !["league", "group"].includes(round.stage)))) {
        return prefix + "Only a league, group stage or standalone match can use a fixed number of games.";
      }
      const a = match.entrantA,
        b = match.entrantB;
      if (
        (games?.length || ruling || match.status !== "pending") &&
        (!a.label.trim() ||
          !b.label.trim() ||
          /^(?:TBD|BYE|winner|loser|to be determined)\b/i.test(a.label) ||
          /^(?:TBD|BYE|winner|loser|to be determined)\b/i.test(b.label) ||
          a.label.trim().toLowerCase() === b.label.trim().toLowerCase())
      )
        return prefix + "Choose two distinct entrants.";
      if (
        !ruling &&
        match.status === "completed" &&
        (a.score == null ||
          b.score == null ||
          (playAll
            ? a.score + b.score !== match.bestOf
            : Math.max(a.score, b.score) !== victory(match) || a.score === b.score))
      )
        return prefix + "The match is missing a final score.";
      if (
        match.status === "live" &&
        (playAll
          ? (a.score ?? 0) + (b.score ?? 0) === match.bestOf
          : Math.max(a.score ?? 0, b.score ?? 0) === victory(match))
      )
        return prefix + "Finish the series after the last game.";
      const expected =
        match.status !== "completed"
          ? undefined
          : (ruling?.winner ?? (a.score === b.score ? undefined : a.score! > b.score! ? "A" : "B"));
      if (Boolean(a.winner) !== (expected === "A") || Boolean(b.winner) !== (expected === "B"))
        return prefix + "Check the declared winner against the score or ruling.";
      for (const game of games ?? []) {
        if (input.game !== "aoe2") return prefix + "Game logs use AoE2 maps and civilizations.";
        if (game.civsA.length > size || game.civsB.length > size)
          return prefix + "List at most one civilization per player.";
        if ([...game.civsA, ...game.civsB].some((civ) => !known.has(civ)))
          return prefix + "Choose a civilization from the AoE2 directory.";
      }
    }
}

export function recordingLink(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && url.hostname.includes("."))
      return url.href;
  } catch {
    /* Invalid or partial links have no public action. */
  }
}

export function durationLabel(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
