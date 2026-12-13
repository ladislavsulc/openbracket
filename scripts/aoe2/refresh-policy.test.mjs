import { test } from "node:test";
import assert from "node:assert/strict";
import { refreshBatch, refreshPriority, missingPairings } from "./refresh-policy.mjs";

const now = Date.parse("2026-12-13T00:01:00Z");
const h = 3600000,
  d = 24 * h;
const event = (id, age = 0) => ({
  id,
  name: "Cup " + id,
  data_status: "done",
  start_timestamp: (now - (age + 1) * d) / 1000,
  end_timestamp: (now - age * d) / 1000,
});
test("cover final days after long breaks, next UTC days and rescheduled events", () => {
  assert.equal(refreshPriority(event(1, 20), null, now - 30 * d, now), 0);
  assert.equal(refreshPriority(event(2), null, now - 2 * 60000, now), 1);
  assert.equal(refreshPriority(event(3, 10), null, now - h, now), null);
  assert.equal(refreshPriority(event(3, 10), { state: "scraped" }, now - h, now), 0);
  assert.equal(refreshPriority(event(4, 101), null, now - 95 * d, now), 3);
  assert.equal(refreshPriority(event(4, 101), null, now - 75 * d, now), 4);
  assert.equal(refreshPriority(event(4, 101), null, now - 35 * d, now), null);
  assert.equal(refreshPriority(event(4, 101), null, 0, now), 2);
});
test("give old events a turn when many current events are due", () => {
  const tasks = Array.from({ length: 25 }, (_, i) => ({
    event: event(i + 1, i < 20 ? 0 : 100),
    priority: i < 20 ? 1 : 4,
    checked: now - i * d,
  }));
  const chosen = refreshBatch(tasks, 10);
  assert.equal(chosen.length, 10);
  assert.deepEqual(
    chosen.map((t) => t.id),
    [20, 19, 18, 17, 16, 15, 14, 13, 25, 24],
  );
  assert.equal(refreshBatch(tasks, 50).length, 25);
  assert.equal(refreshBatch([...tasks, { event: event(99), priority: 0, checked: 0 }], 1)[0].id, 99);
});
test("allow reversed sides, new meetings and score corrections but catch vanished repeat matches", () => {
  const old = [
    [null, null, null, 1, 2],
    [null, null, null, 2, 1],
    [null, null, null, 4, 3],
  ];
  assert.deepEqual(
    missingPairings(old, [
      { a: 1, b: 2 },
      { a: 2, b: 1 },
      { a: 3, b: 4 },
      { a: 3, b: 1 },
    ]),
    [],
  );
  assert.deepEqual(
    missingPairings(old, [
      { a: 1, b: 2 },
      { a: 1, b: 3 },
      { a: 3, b: 4 },
    ]),
    ["1/2"],
  );
});

test("preserve scored rematches regardless of the order of blank rows and corrections", () => {
  const played = [null, null, null, 1, 2, 2, 0, 1];
  const pending = [null, null, null, 2, 1, 0, 0, null];
  const blank = { a: 1, b: 2, scoreA: 0, scoreB: 0 };
  const corrected = { ...blank, a: 2, b: 1, scoreA: 1, winner: 2 };
  assert.deepEqual(missingPairings([pending, played], [corrected, blank]), []);
  assert.deepEqual(missingPairings([pending, played], [blank, blank]), ["1/2"]);
  assert.deepEqual(missingPairings([played, played], [corrected, blank]), ["1/2"]);
  assert.deepEqual(missingPairings([played], [{ ...blank, decision: "admin", winner: 1 }]), []);
});
