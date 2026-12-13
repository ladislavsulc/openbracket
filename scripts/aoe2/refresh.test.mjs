import { test } from "node:test";
import assert from "node:assert/strict";
import { publish } from "./refresh.mjs";

const files = (values) => new Map(Object.entries(values).map(([name, value]) => [name, Buffer.from(value)]));
test("refresh compares against the working files before applying a validated dataset", () => {
  const old = files({ scores: "yesterday", players: "before" });
  const next = files({ scores: "today", players: "after" });
  for (const changed of [
    { scores: "today", players: "before" },
    { players: "before" },
    { scores: "yesterday", players: "before", new: "note" },
  ]) {
    const writes = [];
    assert.throws(
      () => publish(old, next, (...args) => writes.push(args), files(changed)),
      /Local data changed/,
    );
    assert.deepEqual(writes, []);
  }
  const done = files({ scores: "yesterday", players: "after" });
  const writes = [];
  assert.equal(
    publish(old, done, (...args) => writes.push(args), new Map(old)),
    1,
  );
  assert.deepEqual(writes, [["players", Buffer.from("after")]]);
});
test("a failed refresh restores overwritten files and removes only its own additions", () => {
  const old = files({ scores: "yesterday", players: "before" });
  const next = files({ scores: "today", extra: "new", players: "after" });
  const current = new Map(old);
  assert.throws(
    () =>
      publish(
        old,
        next,
        (name, bytes) => {
          if (name === "players") throw Error("disk error");
          if (bytes) current.set(name, bytes);
          else current.delete(name);
        },
        current,
      ),
    /disk error/,
  );
  assert.deepEqual(current, old);
});
