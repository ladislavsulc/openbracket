import { test } from "node:test";
import assert from "node:assert/strict";
import { currentKey, readCurrent, storeCurrent } from "../edge/current-cache.mjs";
import { embedVariants, snapshotKey } from "./snapshot.mjs";

const day = "2026-12-13";
const revision = "34".repeat(16);
const keyFor = (
  path,
  { build = "branch1", host = "openbrackets.org", version = revision, date = day, ...init } = {},
) => {
  const url = new URL("https://" + host + path);
  return currentKey(url, snapshotKey(new Request(url, init), date), build, version, date)?.url;
};

test("current HTML keys isolate releases, D1 revisions, UTC days and all embed choices", () => {
  const path = "/tournaments/event";
  const key = keyFor(path);
  assert.ok(key);
  assert.equal(keyFor(path + "?utm_campaign=foo"), key);
  assert.equal(keyFor(path, { method: "HEAD" }), key);
  assert.notEqual(keyFor(path, { build: "branch2" }), key);
  assert.notEqual(keyFor(path, { date: "2026-12-14" }), key);
  assert.notEqual(keyFor(path, { host: "www.openbrackets.org" }), key);
  assert.notEqual(keyFor(path, { version: "35".repeat(16) }), key);
  assert.equal(new Set(embedVariants("/embed/cup").map((p) => keyFor(p))).size, 6);
  assert.equal(
    keyFor("/embed/cup?tracking=1&hideHeader=1&theme=koe"),
    keyFor("/embed/cup?theme=koe&hideHeader=1"),
  );
  assert.ok(!keyFor("/embed/cup?theme=koe").includes("?"));
  assert.equal(keyFor("/games/aoe2/tournaments?year=2026"), keyFor("/games/aoe2/tournaments"));
  assert.equal(keyFor("/players/hera?utm_source=search"), keyFor("/players/hera"));
});

test("never cache edit requests, dynamic API filters, metadata or alternate formats", () => {
  for (const path of [
    "/studio/cup",
    "/api/v1/tournaments/cup",
    "/api/v1/tournaments/cup?editing=1",
    "/sitemap.xml",
    "/api/v1/aoe2/local",
    "/api/v1/players",
    "/api/v1/tournaments",
    "/tournaments/cup?render=server",
    "/embed/cup?theme=x&theme=y",
  ])
    assert.equal(keyFor(path), undefined, path);
  for (const extra of [
    { method: "PATCH" },
    { headers: { Authorization: "Bearer test" } },
    { headers: { RSC: "1" } },
    { headers: { Range: "bytes=0-9" } },
    { headers: { Accept: "text/markdown" } },
    { version: "[old revision]" },
    { version: null },
    { build: "" },
  ])
    assert.equal(keyFor("/tournaments/cup", extra), undefined);
});

test("the browser always revalidates the public revision and a cache failure falls back to fresh reads", async () => {
  const cache = new Map();
  const api = { match: (k) => cache.get(k.url)?.clone(), put: async (k, val) => cache.set(k.url, val) };
  const work = [];
  const ctx = { waitUntil: (promise) => work.push(promise) };
  const key = new Request(keyFor("/players/test"));
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "X-OpenBracket-Render": "current",
    "Cache-Control": "private, no-store",
  };
  const first = new Response("public", { headers });
  for (const response of [
    new Response(null, { headers }),
    new Response("private", { headers: { ...headers, "Set-Cookie": "id=1" } }),
    new Response("no", { status: 404, headers }),
    new Response("api", { headers: { ...headers, "Content-Type": "application/json" } }),
  ])
    storeCurrent(api, key, response, ctx);
  assert.equal(work.length, 0);
  assert.equal(await readCurrent(api, key), undefined);
  storeCurrent(api, key, first, ctx);
  await Promise.all(work);
  assert.equal(first.headers.get("Cache-Control"), "private, no-store");
  assert.equal(await first.text(), "public");
  assert.equal(cache.get(key.url).headers.get("Cache-Control"), "public, max-age=900");
  const hit = await readCurrent(api, key);
  assert.equal(hit.headers.get("Cache-Control"), "private, no-store");
  assert.equal(hit.headers.get("X-OpenBracket-Cache"), "hit");
  assert.equal(await hit.text(), "public");
  assert.equal((await readCurrent(api, key, true)).body, null);
  assert.equal(
    await readCurrent(api, new Request(keyFor("/players/test", { version: "ab".repeat(16) }))),
    undefined,
  );
  assert.equal(
    await readCurrent(
      {
        match: async () => {
          throw Error("cache down");
        },
      },
      key,
    ),
    undefined,
  );
});
