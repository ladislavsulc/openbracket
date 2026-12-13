import { describe, expect, it } from "vitest";
import { competitionDraw, inSeries, performance } from "./draw";
import { readLocalArchive } from "./results.server";
import type { Match } from "./series";

const { eventMatches, scoreSheets } = readLocalArchive();

describe("archived tournament draws", () => {
  it("keeps the lower, upper and championship meetings separate", () => {
    const matches = eventMatches(915);
    const draw = competitionDraw(matches);
    expect(draw.visible).toHaveLength(14);
    expect(draw.lanes.map((lane) => [lane.label, lane.rounds.map((r) => r.matches.length)])).toEqual([
      ["Upper bracket", [4, 2, 1]],
      ["Lower bracket", [2, 2, 1, 1]],
    ]);
    expect(draw.last).toEqual([matches[0]]);
    expect(draw.lanes[0].rounds[0].next).toEqual([0, 0, 1, 1]);
    expect(draw.lanes[0].rounds[1].next).toEqual([0, 0]);
    expect(draw.pools).toEqual([]);
    expect(performance(matches).find((row) => row.id === 28)).toMatchObject({
      wins: 4,
      losses: 0,
      gameWins: 14,
      gameLosses: 7,
      rated: 4,
      delta: 4,
    });
  });

  it("does not invent missing seeds, merge pools or count a group as a playoff", () => {
    const matches = eventMatches(873);
    const { visible, pools, lanes } = competitionDraw(matches);
    expect(pools.map((p) => [p.name, p.matches.length])).toEqual([
      ["Group A", 6],
      ["Group B", 6],
    ]);
    expect(visible).toHaveLength(5);
    expect(lanes[0].rounds.map((r) => r.label)).toEqual(["Round of 6", "Semifinals", "Final"]);
    expect(visible.some((m) => m.stage?.startsWith("Group"))).toBe(false);
    expect(performance(pools[0].matches).every((p) => p.total === 3)).toBe(true);
    expect(performance(pools[0].matches)[0]).toMatchObject({ name: "Hera", wins: 3, gameWins: 9 });
  });

  it("omits ambiguous draws and never links backward or on a disputed result", () => {
    const [final, semi] = eventMatches(873);
    const build = (data: Partial<Match>) => competitionDraw([final, { ...semi, ...data }]);
    expect(build({}).lanes.length).toBe(1);
    expect(build({ stage: "K.O. Phase" }).visible).toEqual([]);
    expect(build({ date: "2026-04-14" }).visible).toEqual([]);
    expect(build({ decision: "other" }).visible).toEqual([]);
    expect(build({ winner: null }).visible).toEqual([]);
    expect(build({ winner: semi.right.id }).visible).toEqual([]);
    expect(competitionDraw([final, semi, semi]).visible).toEqual([]);
    const [row] = performance([{ ...semi, unscored: true, winner: null }]);
    expect(row).toMatchObject({ total: 1, wins: 0, losses: 0, unresolved: 1, gameWins: 0, gameLosses: 0 });
  });

  it("reconciles player records and advancement links with every checked score table", () => {
    let badTotals = 0,
      duplicate = 0,
      incorrect = 0;
    for (const id of scoreSheets.keys()) {
      const matches = eventMatches(id);
      const scores = performance(matches);
      const sum = (key: "wins" | "losses" | "total" | "gameWins" | "gameLosses") =>
        scores.reduce((t, r) => t + r[key], 0);
      if (
        sum("total") !== 2 * matches.length ||
        sum("wins") !== sum("losses") ||
        sum("wins") !== matches.filter((m) => m.winner).length ||
        sum("gameWins") !== sum("gameLosses")
      )
        badTotals++;
      const draw = competitionDraw(matches);
      const rendered = draw.visible.concat(draw.pools.flatMap((p) => p.matches));
      if (new Set(rendered).size !== rendered.length || rendered.length > matches.length) duplicate++;
      for (const lane of draw.lanes)
        lane.rounds.forEach((column, i) => {
          column.next.forEach((target, j) => {
            if (target === null) return;
            const previous = column.matches[j];
            const next = lane.rounds[i + 1]?.matches[target];
            if (
              !previous.winner ||
              !next ||
              !inSeries(next, previous.winner) ||
              (previous.date && next.date && previous.date > next.date)
            )
              incorrect++;
          });
        });
    }
    expect({ badTotals, duplicate, incorrect }).toEqual({ badTotals: 0, duplicate: 0, incorrect: 0 });
  });
});
