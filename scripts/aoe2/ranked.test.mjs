import test from "node:test";
import assert from "node:assert/strict";
import { byRating, rankedGames, utcDay } from "./ranked.mjs";

const date = "2026-01-01";
const a = {
  status: "player",
  profileId: 1,
  matchId: 2,
  won: true,
  privacy: "public",
  gameMode: "random_map",
  leaderboard: "rm_1v1",
  started: new Date("2025-12-31T23:40:00Z"),
  finished: new Date("2026-01-01T00:10:00Z"),
  rating: 950,
  civ: "vikings",
  map: "rm_arabia",
  patch: 1,
  name: "No handles persisted",
};
const b = { ...a, profileId: 10, won: false, rating: 1100, civ: "persians" };
test("the day belongs to the actual finish and the winner is independent of row order", () => {
  const stats = rankedGames([b, a], date);
  assert.deepEqual(stats.scores, [[1, "rm_arabia", 1, "vikings", "persians", 1, 10]]);
  assert.ok(!JSON.stringify(stats).includes(a.name));
  assert.equal(utcDay(date, -1), "2025-12-31");
  assert.equal(rankedGames([a, b], utcDay(date, -1)).outside, 1);
});
test("private, unranked, team and unfinished games cannot enter the sample", () => {
  for (const patch of [
    { privacy: "private" },
    { gameMode: "unknown" },
    { leaderboard: "rm_team" },
    { leaderboard: "unranked" },
    { won: null },
    { won: false },
    { finished: null },
    { patch: 2 },
    { profileId: 10 },
    { civ: null },
    { map: "unknown" },
  ]) {
    assert.equal(rankedGames([{ ...a, ...patch }, b], date).scores.length, 0);
  }
  assert.equal(rankedGames([a, a, b], date).scores.length, 0);
  assert.equal(
    rankedGames(
      [a, b].map((row) => ({ ...row, started: new Date(+a.finished - 119999) })),
      date,
    ).short,
    1,
  );
  assert.equal(
    rankedGames(
      [a, b].map((row) => ({ ...row, started: new Date(+a.finished - 120000) })),
      date,
    ).scores.length,
    1,
  );
});
test("rating groups use both accounts and separate missing data", () => {
  assert.deepEqual(
    [
      [500, 1499],
      [500, 1500],
      [1200, 1200],
      [1599, 1601],
      [null, 1234],
    ].map(([a, b]) => byRating(a, b)),
    [0, 1, 2, 3, 4],
  );
});

import { teamGames } from "./ranked.mjs";
import { teamSummary } from "./team-stats.mjs";

const doubles = [a, a, b, { ...b, civ: "britons" }].map((p, i) => ({
  ...p,
  team: i < 2 ? 1 : 2,
  leaderboard: "rm_team",
  profileId: i + 1,
}));

test("two equal ranked teams need a single consistent winner and distinct accounts", () => {
  const results = teamGames(doubles, date);
  assert.equal(results.scores.length, 1);
  assert.deepEqual(results.scores[0], [
    1,
    "rm_arabia",
    1,
    [
      ["vikings", 1],
      ["vikings", 2],
    ],
    [
      ["persians", 3],
      ["britons", 4],
    ],
  ]);
  for (const patch of [
    { won: false },
    { privacy: "private" },
    { profileId: 4 },
    { team: 2 },
    { leaderboard: "rm_1v1" },
    { map: "unknown" },
    { patch: 2 },
  ])
    assert.equal(teamGames([{ ...doubles[0], ...patch }, ...doubles.slice(1)], date).scores.length, 0);
  assert.equal(teamGames(doubles, utcDay(date, 1)).outside, 1);
  assert.equal(
    teamGames(
      doubles.map((p) => ({ ...p, started: new Date(+a.finished - 1000) })),
      date,
    ).short,
    1,
  );
  const casual = teamGames(
    doubles.map((p) => ({ ...p, leaderboard: "unranked", map: "rm_qs_arabia" })),
    date,
  );
  assert.equal(casual.scores.length, 0);
  assert.equal(casual.unranked.rm_qs_arabia, 1);
  assert.ok(!JSON.stringify(casual).includes(a.name));
});
test("team usage counts distinct sides and unordered pairs, with separate account totals", () => {
  const ids = [];
  const { summary, cells } = teamSummary(
    [{ date, teams: teamGames(doubles, date) }],
    new Map([
      ["vikings", 0],
      ["persians", 1],
      ["britons", 2],
    ]),
    () => "Arabia",
    (id) => ids.push(id),
  );
  assert.deepEqual(summary.summaries, [
    [1, 1],
    [1, 0],
    [1, 0],
  ]);
  assert.deepEqual(summary.mapTotals, [1]);
  assert.deepEqual(summary.sizeTotals, [1, 0, 0]);
  assert.deepEqual(
    cells.filter((row) => row[3] !== row[4]),
    [[0, 1, 2, 1, 2, 1, 0, 1, 0]],
  );
  assert.deepEqual(cells[0], [0, 1, 2, -1, -1, 2, 1, 2, 1]);
  assert.deepEqual(ids, [1, 2, 3, 4]);
});
