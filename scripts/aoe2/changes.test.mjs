import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { releaseChanges, reportChanges, scoreChanges } from "./changes.mjs";

const score = ["2004-01-03", "Final", 3, 1, 2, 2, 0, 1, null, null, null, null, null];
const reverse = ["2004-01-03", "Final", 3, 2, 1, 0, 2, 1, null, null, null, null, null];
const other = ["2004-01-03", "Final", 3, 1, 2, 1, 2, 2, null, null, null, null, null];
test("distinguishes a score change from a seat swap, additional game or blank pairing", () => {
  assert.equal(scoreChanges([score], [reverse]), 0);
  assert.equal(scoreChanges([score], [score, other]), 0);
  assert.equal(scoreChanges([score, score], [reverse, other]), 1);
  assert.equal(scoreChanges([score], [other]), 1);
  assert.equal(scoreChanges([[null, null, null, 1, 2, 0, 0, null]], [score]), 0);
  assert.equal(scoreChanges([score], []), 1);
});

const snapshot = (values) =>
  new Map(
    Object.entries(values).map(([name, value]) => [
      join("src", "content", "aoe2", name + ".json"),
      Buffer.from(JSON.stringify(value)),
    ]),
  );
const data = {
  competition: {
    players: [{ id: 1, name: "Competitor", rank: 1, path: "/player/1" }],
    events: [{ id: 12, name: "Cup", path: "/tournament/12", roster: [1, 2], outcomes: 1 }],
  },
  results: { events: [{ id: 12, rows: [score] }] },
  ladder: { profiles: 100 },
  patches: { rows: [] },
  official: [],
};
test("highlights missing outcomes, changed rosters and new listings with source links", () => {
  const edited = structuredClone(data);
  edited.competition.players[0].rank = 2;
  edited.competition.events[0].roster = [1, 3];
  edited.results.events[0].rows = [other];
  edited.ladder.profiles = 102;
  edited.official = [{ id: 3, name: "City Cup", start: "2027-01-01", source: "https://example.com/events" }];
  edited.patches.rows = [
    { kind: "Hotfix", version: "345", date: "2026-01-02", url: "https://example.com/fix" },
  ];
  const before = snapshot(data),
    after = snapshot(edited),
    messages = [];
  const diff = releaseChanges(before, after);
  assert.equal(diff.ratings, 1);
  assert.equal(diff.accounts, 2);
  assert.deepEqual(
    diff.out.map((i) => i.type),
    ["event", "calendar", "patch"],
  );
  assert.deepEqual(diff.out[0].fields, ["REVIEW 1 changed or removed score", "roster +1 / −1"]);
  reportChanges(before, after, true, (msg) => messages.push(msg));
  assert.ok(messages.some((line) => line.includes("https://example.com/events")));
});
test("does not mistake today’s check date for new facts and prints all high priority items", () => {
  const edited = structuredClone(data);
  edited.results.events[0].checked = "2026-12-13T04:10:00Z";
  edited.competition.events[0].prize = null;
  assert.deepEqual(releaseChanges(snapshot(data), snapshot(edited)).out, []);
  for (let id = 1; id <= 10; id++)
    edited.competition.events.unshift({ id, name: "New\nEvent", roster: [], start: "2027-01-01" });
  edited.results.events[0].rows = [other];
  const messages = [];
  reportChanges(snapshot(data), snapshot(edited), false, (msg) => messages.push(msg));
  assert.ok(messages.some((line) => line.includes("REVIEW")));
  assert.ok(messages.every((line) => !line.includes("\n")));
  assert.ok(messages.some((line) => line.includes("2 more records")));
});
