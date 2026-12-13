import assert from "node:assert/strict";
import { test } from "node:test";
import { placements } from "./placements.mjs";

const day = "2026-03-01";
const final = [day, "Playoffs | Grand Final", 7, 1, 2, 4, 2, 1, null, null, null, null, null];
const sheet = { rows: [final], podium: [], checked: "2026-04-04T00:01:00Z" };

test("reports only a decisive unambiguous championship, preserving the original podium", () => {
  assert.deepEqual(placements(sheet, day), { podium: [1, 2], placement: "final" });
  assert.deepEqual(placements({ ...sheet, podium: [1, 2] }, day), { podium: [1, 2], placement: "published" });
  for (const stage of ["LB Final", "Semifinals", "Group 4 | Final", "WB Final", "Grand Finals | Semifinals"]) {
    assert.equal(placements({ ...sheet, rows: [[day, stage, ...final.slice(2)]] }, day).placement, null);
  }
  assert.equal(placements({ ...sheet, rows: [final, final] }, day).placement, null);
  assert.equal(
    placements({ ...sheet, rows: [final, ["2026-03-02", "Reset", ...final.slice(2)]] }, day).placement,
    null,
  );
  assert.equal(placements(sheet, "2026-04-05").placement, null);
});

test("disagreements need review and remain flagged on subsequent imports", () => {
  for (const podium of [
    [2, 1],
    [1, 3],
    [2, 2],
    [null, 1],
  ]) {
    const result = placements({ ...sheet, podium }, day);
    assert.deepEqual(result, { podium: [], placement: "conflict" });
    assert.deepEqual(placements({ ...sheet, reported: podium, ...result }, day), result);
  }
});
test("uses a reviewed placing only while the winner, opponent and date match the final", () => {
  const result = ["2025-03-30", "Grand Finale", null, 55, 635, 4, 3, 55, null, null, null, null, null];
  const event = { ...sheet, id: 789, reported: [635, 1], rows: [result] };
  const checked = placements(event, "2025-03-10");
  assert.equal(checked.placement, "reviewed");
  assert.deepEqual(checked.podium, [55, 635]);
  assert.equal(checked.evidence.end, result[0]);
  assert.deepEqual(event.reported, [635, 1]);
  for (const [index, value] of [
    [0, "2025-02-13"],
    [4, 1],
    [5, 1],
    [7, 635],
    [1, "Lower final"],
  ]) {
    const changed = [...result];
    changed[index] = value;
    assert.deepEqual(placements({ ...event, rows: [changed] }, "2025-03-10"), {
      podium: [],
      placement: "conflict",
    });
  }
  assert.equal(placements({ ...event, rows: [result, result] }, "2025-03-10").placement, "conflict");
});

test("undated qualifiers require a checked result with the exact score", () => {
  const row = [null, "Grand Finale", null, 5, 16, 1, 5, 16, null, null, null, null, null];
  const event = { ...sheet, id: 8, reported: [16, 55], rows: [row] };
  const result = placements(event, "2018-11-13");
  assert.deepEqual(result.podium, [16, 5]);
  assert.equal(result.evidence.end, "2018-11-11");
  assert.equal(row[0], null);
  for (const [index, value] of [
    [5, 2],
    [6, 4],
    [0, "2019-01-01"],
  ]) {
    const changed = [...row];
    changed[index] = value;
    assert.equal(placements({ ...event, rows: [changed] }, "2018-11-13").placement, "conflict");
  }
});
test("team stages do not award solo titles, even before team standings are researched", () => {
  for (const id of [99, 100, 101, 102, 103])
    assert.deepEqual(placements({ ...sheet, id, podium: [1, 2] }, day), { podium: [], placement: "team" });
});

test("a dated group day supports a checked, undated final without inventing match dates", () => {
  const championship = [null, "Grand Finale", null, 373, 205, 1, 0, 373, null, null, null, null, null];
  const group = ["2001-12-06", "Group Stage", null, 373, 274, 1, 0, 373, null, null, null, null, null];
  const event = { ...sheet, id: 142, reported: [205, 274], rows: [championship, group] };
  assert.deepEqual(placements(event, "2001-12-09").podium, [373, 205]);
  assert.equal(championship[0], null);
  for (const [index, value] of [
    [0, "2001-12-13"],
    [1, "Playoffs"],
  ]) {
    const changed = [...group];
    changed[index] = value;
    assert.equal(placements({ ...event, rows: [championship, changed] }, "2001-12-09").placement, "conflict");
  }
});
