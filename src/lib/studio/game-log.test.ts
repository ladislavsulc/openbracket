import { describe, it, expect } from "vitest";
import { gameScore, durationLabel, recordingLink, detailedResultProblem } from "../series-details";
import {
  tournamentInputSchema,
  type SeriesGame,
  type BracketRound,
  type TournamentRecord,
  type BracketMatch,
} from "../types";
import { defaults, knockout, editMatch, league, scoreProblem, standings, points } from "./bracket";
import { blank, check, exportDraft, readDraft } from "./draft";
import { localIndex } from "../aoe2/local";
import { matchFeed } from "../aoe2/timeline";

const people = ["Light", "Cloud", "Wave", "East"].map((name, i) => ({
  name,
  id: String(i + 1),
  confirmed: true,
}));
const game: SeriesGame = {
  map: "Arabia",
  winner: "A",
  civsA: ["Britons"],
  civsB: ["Mayans"],
  seconds: 1866,
  vod: "https://example.org/cup#game-1",
};
function logged(rounds: BracketRound[], id: string, games: SeriesGame[]) {
  const match = rounds.flatMap((r) => r.matches).find((m) => m.id === id)!;
  const { a, b } = gameScore(games);
  return editMatch(rounds, id, {
    games,
    entrantA: { ...match.entrantA, score: a },
    entrantB: { ...match.entrantB, score: b },
    status: "completed",
  });
}
const details = (bracket: BracketRound[]) => ({
  ...blank(),
  name: "Logged Cup",
  slug: "logged-cup",
  summary: "Cup on open maps",
  startDate: "2027-01-03",
  endDate: "2027-01-05",
  organizerSlug: "open",
  organizers: ["Open"],
  participants: people,
  bracket,
});
const first = () => logged(knockout(people), "R1-1", [game, { ...game, winner: "B" }, game]);

describe("game logs and tournament rulings", () => {
  it("counts the clinching win, advances and round trips all metadata", () => {
    const draw = first();
    expect(draw[0].matches[0].entrantA).toMatchObject({ score: 2, winner: true });
    expect(draw[1].matches[0].entrantA.label).toBe("Light");
    expect(check(details(draw)).errors).toEqual([]);
    const stored = tournamentInputSchema.parse(details(draw));
    expect(readDraft(exportDraft(stored)).bracket).toEqual(stored.bracket);
    expect(durationLabel(1866)).toBe("31:06");
    expect(recordingLink("http://example.org/")).toBeUndefined();
    expect(recordingLink("https://a:b@example.org/")).toBeUndefined();
  });

  it("blocks inconsistent results, extra games, illegal maps and unknown picks at the data boundary", () => {
    function mutate(update: (m: BracketMatch) => void) {
      const t = details(first());
      update(t.bracket[0].matches[0]);
      expect(tournamentInputSchema.safeParse(t).success).toBe(false);
    }
    mutate((m) => {
      m.entrantA.score = 1;
    });
    mutate((m) => {
      m.entrantA.winner = undefined;
    });
    mutate((m) => {
      m.games!.reverse();
      m.games![1] = game;
      m.games![2] = { ...game, winner: "B" };
    });
    mutate((m) => {
      m.games![1] = { ...game, map: "", winner: "B" };
    });
    mutate((m) => {
      m.games![1] = { ...game, civsA: ["Typo"], winner: "B" };
    });
    mutate((m) => {
      m.games![1] = { ...game, civsA: ["Britons", "Mayans"], winner: "B" };
    });
    mutate((m) => {
      m.games![1] = { ...game, vod: "data:text/plain,no", winner: "B" };
    });
    mutate((m) => {
      m.status = "live";
    });
    mutate((m) => {
      m.playAll = true;
    });
  });

  it("supports team civilization lineups without attaching them to individual profiles", () => {
    const draw = first();
    draw[0].matches[0].games![0] = { ...game, civsA: ["Britons", "Vikings"], civsB: ["Maya", "Huns"] };
    expect(detailedResultProblem({ ...details(draw), teamSize: 2 })).toContain("civilization");
    draw[0].matches[0].games![0].civsB = ["Mayans", "Huns"];
    expect(detailedResultProblem({ ...details(draw), teamSize: 2 })).toBeUndefined();
    expect(detailedResultProblem({ ...details(draw), game: "sc2", teamSize: 2 })).toContain("AoE2");
  });

  it("allows all-game draws in leagues and scores a half point for each side", () => {
    const draw = league(people.slice(0, 2), { ...defaults, bestOf: 2, playAll: true });
    const result = logged(draw, draw[0].matches[0].id, [game, { ...game, winner: "B" }]);
    const m = result[0].matches[0];
    expect(m.playAll).toBe(true);
    expect(m.entrantA.winner).toBeUndefined();
    expect(m.entrantB.winner).toBeUndefined();
    expect(m.status).toBe("completed");
    expect(scoreProblem(m)).toBeUndefined();
    expect(detailedResultProblem(details(result))).toBeUndefined();
    const table = standings(result)[0].rows;
    expect(table.map(points)).toEqual([0.5, 0.5]);
    expect(table[0]).toMatchObject({ drawn: 1, won: 0, lost: 0, gamesFor: 1, gamesAgainst: 1, played: 1 });
    expect(check({ ...details(result), format: "round-robin" }).errors).toEqual([]);
  });

  it("retains a ruling despite an incomplete score and clears dependent game logs only when the winner changes", () => {
    let rounds = first();
    const m = rounds[0].matches[1];
    rounds = editMatch(rounds, m.id, { status: "completed", ruling: { type: "forfeit", winner: "B" } });
    expect(rounds[1].matches[0].entrantB.label).toBe(m.entrantB.label);
    expect(rounds[0].matches[1].entrantB.score).toBeNull();
    rounds = logged(rounds, "R2-1", [game, game, game]);
    expect(detailedResultProblem(details(rounds))).toBeUndefined();
    const local = localIndex([details(rounds) as TournamentRecord]);
    const matches = matchFeed([], [], null, local);
    expect(matches.find((r) => r.matchId === "R1-2")).toMatchObject({
      decision: "forfeit",
      unscored: true,
      winner: -2,
    });
    const same = editMatch(rounds, m.id, { ruling: { type: "admin", winner: "B" } });
    expect(same[1].matches[0].games).toHaveLength(3);
    const changed = editMatch(rounds, m.id, { ruling: { type: "admin", winner: "A" } });
    expect(changed[1].matches[0].games).toBeUndefined();
    expect(changed[1].matches[0].status).toBe("pending");
    expect(changed[1].matches[0].entrantB.label).toBe(m.entrantA.label);
  });
});
