import assert from "node:assert/strict";
import { test } from "node:test";
import { verifySeriesFields, inspectEmptyRecord } from "./quality.mjs";

test("isolates date outliers and raw round codes without losing facts on rebuild", () => {
  const rows = [
    ["2018-01-03", "K.O. Phase", 3, 1, 2, 2, 1],
    ["2023-01-09", "K.O. Phase", 5, 3, 7, 3, 0],
    ["2018-03-16", "Grand Finale", 9, 1, 3, 5, 3],
    ["2017-01-24", "!r1!x", null, 5, 6, 0, 0],
    [null, "Playoffs | !tp", null, 8, 7, 0, 0],
  ];
  const sheet = { rows: structuredClone(rows) };
  verifySeriesFields(sheet, "2018-01-27", "2018-03-19");
  assert.deepEqual(sheet.heldFields, [
    { row: 1, date: "2023-01-09" },
    { row: 3, date: "2017-01-24", stage: "!r1!x" },
    { row: 4, stage: "Playoffs | !tp" },
  ]);
  assert.deepEqual(sheet.rows[1], [null, ...rows[1].slice(1)]);
  assert.deepEqual(sheet.rows[0], rows[0]);
  assert.equal(sheet.rows[3][1], null);
  assert.equal(sheet.rows[4][1], "Playoffs");
  const once = structuredClone(sheet);
  verifySeriesFields(sheet, "2018-01-27", "2018-03-19");
  assert.deepEqual(sheet, once);
  verifySeriesFields(sheet, "2017-01-01", "2023-02-01");
  assert.equal(sheet.rows[1][0], "2023-01-09");
  assert.equal(sheet.rows[3][0], "2017-01-24");
  assert.equal(
    sheet.heldFields.some((r) => r.date),
    false,
  );
});
test("releases placeholder and supplementary standings overrides on source changes", () => {
  const empty = { rows: [], podium: [] };
  const page = {
    id: 774,
    name: "T90 Titans League 4: Platinum League",
    start: "2024-12-10",
    end: "2024-12-10",
    roster: [],
    series: 0,
  };
  assert.equal(inspectEmptyRecord(page, empty).emptyRecord.target, 780);
  assert.equal(inspectEmptyRecord({ ...page, name: "New season" }, empty).emptyRecord, undefined);
  assert.equal(inspectEmptyRecord({ ...page, roster: [28] }, empty).emptyRecord, undefined);
  const event = {
    ...page,
    id: 735,
    name: "Rusaoc Cup 139: Hideout",
    start: "2024-08-11",
    end: "2024-08-11",
    prize: 113,
  };
  const ranked = inspectEmptyRecord(event, empty);
  assert.deepEqual(ranked.podium, [1259, 1317, 245, 606]);
  assert.equal(ranked.series, 0);
  assert.equal(inspectEmptyRecord({ ...event, prize: 200 }, empty).podium, undefined);
  assert.equal(inspectEmptyRecord(event, { rows: [[null, "Group A"]] }).podium, undefined);
});
test("a repeated source title counts as one stage without changing qualifiers", () => {
  const rows = [
    "Final | Final",
    "3rd Place Match | 3rd Place Match",
    "Group A | Final",
    "Final | Final | Final",
    null,
  ].map((s) => [null, s]);
  verifySeriesFields({ rows }, "2026-11-14", "2026-11-15");
  assert.deepEqual(
    rows.map((row) => row[1]),
    ["Final", "3rd Place Match", "Group A | Final", "Final | Final | Final", null],
  );
});
