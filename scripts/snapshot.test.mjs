import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshotKey, embedVariants } from "./snapshot.mjs";

const key = (path, init, day = "2026-12-12") =>
  snapshotKey(new Request("https://openbrackets.org" + path, init), day);

test("only visibility-dependent routes vary by UTC day", () => {
  for (const path of ["/", "/games/aoe2", "/tournaments/cup", "/api/v1/tournaments", "/api/v1/tournaments/cup"])
    assert.notEqual(key(path), key(path, {}, "2026-12-13"));
  for (const path of [
    "/maps",
    "/players/name",
    "/embed/cup",
    "/api/v1/maps",
    "/sitemap.xml",
    "/api/v1/calendar.ics",
    "/api/v1/tournaments/cup/ical",
  ])
    assert.equal(key(path, { method: "HEAD" }), path);
});

test("management, API filters, writes and alternate representations stay dynamic", () => {
  for (const path of [
    "/studio",
    "/organizers",
    "/api/v1/webhooks",
    "/api/v1/calendar.ics?game=aoe2",
    "/api/v1/players?q=alex",
    "/api/v1/tournaments?game=aoe2",
    "/embed/cup?render=server",
  ])
    assert.equal(key(path), null);
  for (const method of ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
    assert.equal(key("/api/v1/tournaments", { method }), null);
  for (const headers of [
    { RSC: "1" },
    { Accept: "text/markdown" },
    { Authorization: "Bearer test" },
    { Range: "bytes=0-10" },
  ])
    assert.equal(key("/api/v1/players/alex", { headers }), null);
});

test("client-side filters share a page snapshot", () => {
  for (const path of ["/", "/players", "/maps", "/games/aoe2/tournaments"])
    assert.equal(key(path + "?q=alex&game=aoe2&page=2"), key(path));
});
test("public changes atomically invalidate a snapshot without rereading the archive", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { buildVersionSql, currentVersion } = await import("./snapshot.mjs");
  const sql = new DatabaseSync(":memory:");
  const db = {
    prepare(text) {
      const prepared = sql.prepare(text);
      return { first: (key) => prepared.get()?.[key] ?? null, run: () => ({ results: prepared.all() }) };
    },
    batch: (queries) => queries.map((q) => q.run()),
  };
  try {
    assert.equal(await currentVersion(db), null);
    sql.exec(`CREATE TABLE tournaments(id TEXT PRIMARY KEY, slug TEXT, updated_at TEXT);
      CREATE TABLE players(id TEXT PRIMARY KEY, slug TEXT, updated_at TEXT);
      CREATE TABLE revisions(id TEXT PRIMARY KEY, updated_at TEXT);
      CREATE TABLE site_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      INSERT INTO tournaments VALUES ('seed','first','2026-01-01');`);
    const before = sql.prepare(buildVersionSql).get();
    assert.deepEqual(JSON.parse(before.version), [["first:2026-01-01"], [], []]);
    assert.equal(before.revision, before.version);
    assert.equal(await currentVersion(db), before.revision);
    sql.exec("INSERT INTO site_meta VALUES ('aoe2:v1:players', 'new feed')");
    assert.equal(await currentVersion(db), before.revision);
    let version = before.revision;
    for (const table of ["players", "revisions", "tournaments"]) {
      for (const statement of [
        `INSERT OR IGNORE INTO ${table} (id) VALUES ('next')`,
        `UPDATE ${table} SET updated_at='now' WHERE id='next'`,
        `DELETE FROM ${table} WHERE id='next'`,
      ]) {
        sql.exec(statement);
        const current = await currentVersion(db);
        assert.notEqual(current, version);
        assert.equal(current, sql.prepare(buildVersionSql).get().revision);
        version = current;
      }
    }
    sql.exec("BEGIN; DELETE FROM tournaments; ROLLBACK;");
    assert.equal(await currentVersion(db), version);
    assert.equal(sql.prepare(buildVersionSql).get().version, before.version);
  } finally {
    sql.close();
  }
});

test("embed cache keys distinguish all six public views and normalize real host parameters", () => {
  const base = "/embed/king-of-europe-2027";
  const urls = embedVariants(base);
  assert.equal(new Set(urls.map((url) => key(url))).size, 6);
  for (const url of urls) assert.equal(key(url), url);
  assert.equal(key(base + "?theme=dark"), base);
  assert.equal(key(base + "?theme=dark&hideHeader=1"), base + "?hideHeader=1");
  assert.equal(key(base + "?hideHeader=1&source=host&theme=koe"), base + "?theme=koe&hideHeader=1");
  assert.equal(key(base + "?theme=light&hideHeader=0"), base + "?theme=light");
  assert.equal(key(base + "?hideHeader=1&hideHeader=0"), null);
  assert.equal(key(base + "?theme=light", { headers: { RSC: "1" } }), null);
  assert.equal(key("/?render=server"), null);
});
