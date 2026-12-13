import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeOfficial } from "./official.mjs";
const event = {
  title: "Open &amp; Invitational",
  id: 1,
  game: "age2",
  eventType: "esports",
  permalink: "open",
  start: "2026-12-01 00:00:00",
  end: "2026-12-15 00:00:00",
  external_event_link: false,
};

test("import only AoE2 esports, preserve addresses through title and event link changes", () => {
  const old = mergeOfficial(
    [event, { ...event, game: "age4" }, { ...event, eventType: "merch" }],
    [],
    "2026-11-01",
  );
  assert.equal(old.length, 1);
  assert.equal(old[0].name, "Open & Invitational");
  const next = mergeOfficial([{ ...event, permalink: "open-2026" }], old, "2026-11-02");
  assert.equal(next[0].slug, "open");
  assert.equal(next[0].source, "https://www.ageofempires.com/events/open-2026/");
});

test("reject unexpected withdrawals, duplicates and invalid dates, retaining historical events", () => {
  const old = mergeOfficial([event], [], "2026-11-01");
  const another = { ...event, id: 2, permalink: "other" };
  assert.throws(() => mergeOfficial([another], old, "2026-11-02"), /disappeared/);
  assert.equal(mergeOfficial([another], old, "2026-12-16")[0].checked, "2026-11-01");
  assert.throws(() => mergeOfficial([event, event]));
  assert.throws(() => mergeOfficial([]));
  assert.throws(() => mergeOfficial([{ ...event, start: "2026-12-34" }]));
  assert.throws(() => mergeOfficial([{ ...event, permalink: "../../example" }]));
});
