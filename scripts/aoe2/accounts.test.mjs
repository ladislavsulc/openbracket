import { test } from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { accountRows } from "./accounts.mjs";

const check = createHash("sha256").update("Player|CA").digest("hex").slice(0, 12);
const people = new Map([
  [32, { country: "CA" }],
  [1, { country: "CA" }],
]);
const reviews = [[32, 100, 54, check]];
const board = (id, handle) => [
  { mode: "rm_team", rows: [[17, id, handle, "CA", 1800, 1900, 100, 90, 1, "2026-03-01"]] },
];

test("a same-name account never inherits a pro link, and changed handles suspend display", () => {
  assert.equal(accountRows(reviews, people, board(222, "Player"))[0].state, "inactive");
  assert.equal(accountRows(reviews, people, board(100, "Player"))[0].state, "active");
  const changed = accountRows(reviews, people, board(100, "Other"))[0];
  assert.equal(changed.state, "review");
  assert.equal(changed.boards, undefined);
  assert.throws(() => accountRows([...reviews, [1, 100, 95, check]], people, []));
  assert.throws(() => accountRows([...reviews, [32, 500, 95, check]], people, []));
});
