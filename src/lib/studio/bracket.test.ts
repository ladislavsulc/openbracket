import { describe, expect, it } from "vitest";
import { type BracketRound, type BracketMatch, bracketRoundSchema } from "../types";
import {
  buildDraw,
  byes,
  defaults,
  editMatch,
  knockout,
  league,
  pending,
  playoffs,
  scoreProblem,
  standings,
  swissRound,
  winsNeeded,
} from "./bracket";

const players = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: "p" + i,
    name: "Player " + (i + 1),
    seed: String(i + 1),
    confirmed: true,
    country: "CZ",
  }));
function play(draw: BracketRound[], id: string, aWins = true, losing = 0) {
  const match = draw.flatMap((r) => r.matches).find((m) => m.id === id)!;
  const wins = winsNeeded(match.bestOf);
  const patch: Partial<BracketMatch> = {
    entrantA: { ...match.entrantA, score: aWins ? wins : losing },
    entrantB: { ...match.entrantB, score: aWins ? losing : wins },
    status: "completed",
  };
  return editMatch(draw, id, patch);
}
function finish(rounds: BracketRound[]) {
  let draw = rounds;
  for (const [i, r] of rounds.entries()) {
    for (const [j, m] of r.matches.entries()) {
      if (!byes(draw[i].matches[j])) draw = play(draw, m.id);
    }
  }
  return draw;
}

describe("tournament draws", () => {
  it.each([2, 3, 5, 6, 8, 15, 17, 24, 32, 63, 128, 512])("never drops an entrant with %i players", (n) => {
    const draw = knockout(players(n).reverse());
    const names = draw[0].matches
      .flatMap((m) => [m.entrantA.label, m.entrantB.label])
      .filter((n) => n !== "BYE");
    expect(names).toHaveLength(n);
    expect(new Set(names).size).toBe(n);
    expect(draw[0].matches[0].entrantA.label).toBe("Player 1");
    expect(draw.flatMap((r) => r.matches).filter((m) => !byes(m))).toHaveLength(n - 1);
    expect(draw.every((r) => bracketRoundSchema.safeParse(r).success)).toBe(true);
    if (n <= 32) expect(finish(draw).at(-1)?.matches[0].entrantA.winner).toBe(true);
  });

  it("distinguishes a registration slot from a bye", () => {
    const draw = knockout(players(3), { ...defaults, openSlots: 1 });
    expect(draw[0].matches[0].entrantB.label).toBe("TBD");
    expect(draw[1].matches[0].entrantA.label).toBe("Winner R1-1");
    expect(draw[0].matches[0].status).toBe("pending");
    expect(() => knockout(players(1))).toThrow();
  });

  it("resets affected results after a correction, preserving sibling results and unchanged winners", () => {
    const played = finish(knockout(players(8)));
    const amended = play(played, "R1-1", true, 1);
    expect(amended[1]).toBe(played[1]);
    expect(amended[2]).toBe(played[2]);
    const fixed = play(amended, "R1-1", false);
    expect(fixed[1].matches[0].entrantA.label).toBe("Player 8");
    expect(fixed[1].matches[0].entrantA.score).toBeNull();
    expect(fixed[1].matches[1]).toBe(played[1].matches[1]);
    expect(fixed[2].matches[0].status).toBe("pending");
    expect(fixed[2].matches[0].entrantA.label).toBe("Winner R2-1");
    expect(fixed[2].matches[0].entrantB.label).toBe(played[2].matches[0].entrantB.label);
    expect(played[2].matches[0].status).toBe("completed");
  });

  it("keeps historical brackets with only nextMatchId working", () => {
    const rounds = knockout(players(4));
    delete rounds[1].matches[0].entrantA.from;
    delete rounds[1].matches[0].entrantB.from;
    const result = play(rounds, "R1-1");
    expect(result[1].matches[0].entrantA.label).toBe("Player 1");
  });

  it("disallows ties, overlong results, and unfinished series", () => {
    const match = knockout(players(4))[0].matches[0];
    for (const [a, b] of [
      [2, 2],
      [3, 0],
      [1, 1],
      [0, 1],
    ]) {
      expect(
        scoreProblem({
          ...match,
          status: "completed",
          entrantA: { label: "A", score: a },
          entrantB: { label: "B", score: b },
        }),
      ).toBeTruthy();
    }
  });

  it.each([4, 5, 7, 8, 11, 16, 24, 64])(
    "completes both sides of a %i-person double elimination without phantom matches",
    (n) => {
      const result = finish(knockout(players(n), defaults, true));
      const matches = result.flatMap((r) => r.matches);
      expect(matches.filter((m) => !byes(m))).toHaveLength(2 * n - 2);
      expect(
        matches.every(
          (m) => m.status === "completed" && !pending(m.entrantA.label) && !pending(m.entrantB.label),
        ),
      ).toBe(true);
      expect(result.at(-1)?.matches[0].entrantA.winner).toBe(true);
    },
  );

  it.each([3, 4, 7, 8, 15, 16])("pairs every opponent once in a %i-person league", (n) => {
    const result = league(players(n), defaults);
    const pairs = result.flatMap((r) =>
      r.matches.map((m) => [m.entrantA.label, m.entrantB.label].sort().join("/")),
    );
    expect(pairs.length).toBe((n * (n - 1)) / 2);
    expect(new Set(pairs).size).toBe(pairs.length);
    expect(standings(finish(result))[0].rows.every((p) => p.played === n - 1)).toBe(true);
  });

  it("creates playoffs based on completed group results", () => {
    const rounds = buildDraw(players(8), "groups-playoffs");
    expect(() => playoffs(rounds, defaults, 2)).toThrow();
    const played = finish(rounds);
    const finals = playoffs(played, defaults, 2);
    expect(standings(played)).toHaveLength(2);
    expect(finals).toHaveLength(2);
    expect(finals[0].matches[0].entrantA.label).toBe(standings(played)[0].rows[0].label);
    expect(finals[0].matches[0].entrantB.label).toBe(standings(played)[1].rows[1].label);
  });

  it("generates Swiss pairings from standings with unique opponents and fair byes", () => {
    const roster = players(9);
    let rounds = buildDraw(roster, "swiss-playoffs");
    expect(() => swissRound(roster, rounds, 3)).toThrow();
    for (let i = 1; i < 5; i++) {
      rounds = finish(rounds);
      rounds.push(swissRound(roster, rounds, 3));
    }
    const pairs = rounds.flatMap((r) =>
      r.matches.map((m) => [m.entrantA.label, m.entrantB.label].sort().join("/")),
    );
    expect(new Set(pairs).size).toBe(25);
    expect(standings(rounds)[0].rows.filter((r) => r.byes === 1)).toHaveLength(5);
  });
});
