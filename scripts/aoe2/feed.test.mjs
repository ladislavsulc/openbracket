import { activeScores, readSheet, scoreSources } from "../../edge/active-scores.mjs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fetchFeed, serveFeed } from "../../edge/aoe2-feed.mjs";
import catalog from "../../src/content/aoe2/competition.json" with { type: "json" };

function adapter() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE site_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...params) {
          // SQLite numbered parameters are represented as named values in node:sqlite.
          const values = Object.fromEntries(params.map((v, i) => ["?" + (i + 1), v]));
          return {
            async first(name) {
              return statement.get(values)?.[name] ?? null;
            },
            async run() {
              return statement.run(values);
            },
          };
        },
      };
    },
  };
}

const players = catalog.players.map((p) => ({
  ...p,
  url: p.path,
  elo: p.elo ?? 0,
  elo_peak: p.peak,
  team_name: p.team,
  last_series_time: p.lastPlayed,
  private: "excluded",
}));
const events = catalog.events.map((e) => ({
  ...e,
  url: e.path,
  start_timestamp: Date.parse(e.start) / 1000,
  end_timestamp: Date.parse(e.end) / 1000,
  data_status: e.state,
}));
const epoch = Date.parse("2026-12-12");
const options = (rows) => ({ now: epoch, fetch: async () => Response.json(rows) });

test("projects both lists, preserves nullable values, and omits unrelated fields", async () => {
  const db = adapter();
  const people = JSON.parse(await fetchFeed(db, "players", options(players)));
  assert.equal(people.rows.length, players.length);
  assert.equal(people.rows[0].name, players[0].name);
  assert.equal(people.rows.at(-1).rank, players.at(-1).rank);
  assert.equal(people.rows[0].private, undefined);
  const items = JSON.parse(await fetchFeed(db, "tournaments", options(events)));
  assert.equal(items.rows[0].start, events[0].start);
  assert.equal(items.rows.at(-1).end, events.at(-1).end);
  assert.equal(items.rows[0].roster, undefined);
});

test("global lease handles collisions and does not retry failed calls for an hour", async () => {
  const db = adapter();
  let calls = 0;
  const fetch = async () => {
    calls++;
    return Response.json({}, { status: 429 });
  };
  await Promise.all(Array.from({ length: 10 }, () => fetchFeed(db, "players", { now: epoch, fetch })));
  await fetchFeed(db, "players", { now: epoch + 3599999, fetch });
  assert.equal(calls, 1);
  await fetchFeed(db, "players", { now: epoch + 3600000, fetch });
  assert.equal(calls, 2);
  assert.equal(await fetchFeed(db, "bad", { now: epoch, fetch }), null);
  assert.equal(calls, 2);
});

test("returns the previous snapshot on invalid, incomplete or duplicate data", async () => {
  const db = adapter();
  const good = await fetchFeed(db, "players", options(players));
  assert.ok(good);
  let now = epoch;
  for (const bad of [
    [],
    [players[1], ...players],
    [{ ...players[0], rank: -1 }, ...players.slice(1)],
    "broken",
  ]) {
    now += 3600001;
    assert.equal(await fetchFeed(db, "players", { ...options(bad), now }), good);
  }
});

const active = [1, 2, 3, 4, 5, 6, 7].map((id) => ({
  id,
  name: "Test " + id,
  path: "/tournament/" + id + "/Test",
  start: "2026-12-01",
  end: "2026-12-14",
  roster: [10, 20],
  recorded: 1,
}));
const sourceHtml = (id = 1, rows = 1) => `<html>
<link rel="canonical" href="https://aoe-elo.com/tournament/${id}/Test"/>
<h1 class="title">Test ${id}</h1>
<table><caption>Rated series of Test ${id}, latest first</caption><tbody>
<tr><th scope="colgroup">Opening Round (Bo3)</th></tr>
<tr><th scope="colgroup">Dec 10, 2026</th></tr>
${(
  '<tr><td>2100</td><td>−3</td><td><a href="/player/10/a">ABC</a></td><td class="text-match-loss">1</td>' +
  '<td class="text-match-win">2</td><td><a href="/player/20/b">DEF</a></td><td>+3</td><td>1950</td></tr>'
).repeat(rows)}
<tr><td colSpan="8">Forfeit win</td></tr>
</tbody></table>
<p class="quantity">${rows}<svg/></p><p class="label">Series</p>
</html>`;
const page = (html) => new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });

test("feed requests use Worker-compatible redirect handling and ignore redirects", async () => {
  const db = adapter();
  const redirects = [];
  const fetch = async (url, init) => {
    redirects.push(init.redirect);
    // A redirect can have a complete-looking body. Never treat it as data or follow it.
    const scores = url.includes("/tournament/");
    return new Response(scores ? sourceHtml(1) : JSON.stringify(players), {
      status: 302,
      headers: { Location: "https://example.org/", "Content-Type": scores ? "text/html" : "application/json" },
    });
  };
  assert.equal(await fetchFeed(db, "players", { now: epoch, fetch }), null);
  assert.deepEqual(JSON.parse(await activeScores(db, active, 1, { now: epoch, fetch })), []);
  assert.deepEqual(redirects, ["manual", "manual"]);
});

test("cold misses never put a 204 in the Worker cache, and successful lists keep trimmed handles", async (t) => {
  const db = adapter();
  const cache = { match: async () => undefined, put: t.mock.fn(async () => {}) };
  const ctx = { waitUntil: t.mock.fn() };
  const req = new Request("https://openbrackets.org/api/v1/aoe2/feed/players");
  const source = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const empty = await serveFeed(req, { DB: db }, ctx, "players", cache);
  assert.equal(empty.status, 204);
  assert.equal(cache.put.mock.callCount(), 0);
  assert.equal(ctx.waitUntil.mock.callCount(), 0);
  source.mock.mockImplementation(async () =>
    Response.json([{ ...players[0], name: "  Example " }, ...players.slice(1)]),
  );
  const ok = await serveFeed(req, { DB: adapter() }, ctx, "players", cache);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).rows[0].name, "Example");
  assert.equal(cache.put.mock.callCount(), 1);
  assert.equal(ctx.waitUntil.mock.callCount(), 1);
  assert.equal(cache.put.mock.calls[0].arguments[1].status, 200);
});

test("bounded live projection requires release identities, matching counts and a complete score table", () => {
  const html = sourceHtml();
  const read = (text) => readSheet(text, active[0], epoch);
  assert.deepEqual(read(html).rows, [
    ["2026-12-10", "Opening Round", 3, 10, 20, 1, 2, 20, 2100, 1950, -3, 3, "forfeit"],
  ]);
  for (const bad of [
    html.replace('class="quantity">1', 'class="quantity">2'),
    html.replace("/player/20/", "/player/99/"),
    html.replace("/player/20/", "/player/10/"),
    html.replace("text-match-win", "text-match-loss"),
    html.replace("Rated series", "Incomplete"),
    html.replace("/tournament/1/", "/tournament/2/"),
    html.replace(">Test 1</h1>", ">Different</h1>"),
    html.replace("2</td>", "–</td>"),
    html.repeat(2000),
    undefined,
  ]) {
    assert.equal(read(bad), undefined);
  }
  assert.equal(readSheet(html, { ...active[0], slots: [[10, 30, 1]] }, epoch), undefined);
  const seededHtml = html.replace("/player/20/b\">DEF", "/player/99/c\">Seeded");
  assert.equal(readSheet(seededHtml, active[0], epoch, [10, 20]), undefined);
  assert.deepEqual(readSheet(seededHtml, active[0], epoch, [10, 20, 99]), {
    id: 1,
    checked: new Date(epoch).toISOString(),
    rows: [["2026-12-10", "Opening Round", 3, 10, 99, 1, 2, 99, 2100, 1950, -3, 3, "forfeit"]],
    people: [[99, "Seeded"]],
  });
  assert.equal(scoreSources({ events: active }, "2026-12-01").length, active.length);
  assert.equal(scoreSources({ events: [{ ...active[0], path: "//example.org/" }] }, "2026-12-01").length, 0);
});

test("global score leases survive concurrent requests, redeploys and failed refreshes", async () => {
  const db = adapter();
  const ids = [];
  const fetch = async (url) => {
    const id = Number(url.split("/")[4]);
    assert.ok(url.startsWith("https://aoe-elo.com/tournament/"));
    ids.push(id);
    return page(sourceHtml(id, 2));
  };
  await Promise.all(Array.from({ length: 12 }, () => activeScores(db, active, 1, { now: epoch, fetch })));
  assert.deepEqual(ids, [1]);
  await Promise.all(active.map((row) => activeScores(db, active, row.id, { now: epoch, fetch })));
  assert.deepEqual(ids, [1, 2, 3, 4, 5]);
  await activeScores(db, active.slice(5), 6, { now: epoch, fetch });
  assert.equal(ids.length, 5);
  assert.equal(await activeScores(db, active, 9876, { now: epoch, fetch }), null);
  const items = JSON.parse(await activeScores(db, active, 0, { now: epoch, fetch }));
  assert.equal(items.length, 5);
  assert.equal(items[0].rows.length, 2);
  assert.equal(JSON.stringify(items).includes("Forfeit win"), false);
  let now = epoch;
  const partial = sourceHtml(1, 2)
    .replace('class="text-match-loss">1', 'class="text-match-loss">0')
    .replace('class="text-match-win">2', 'class="text-match-loss">0');
  assert.equal(readSheet(partial, active[0], epoch).rows[0][7], null);
  for (const fail of [
    () => page(partial),
    () => page(sourceHtml(1)),
    () => page("incomplete"),
    () => {
      throw Error("offline");
    },
    () => page(sourceHtml(1).repeat(1000)),
  ]) {
    now += 3700000;
    const previous = JSON.parse(await activeScores(db, active, 1, { now, fetch: fail }));
    assert.equal(previous[0].rows.length, 2);
    assert.equal(previous[0].checked, new Date(epoch).toISOString());
    await activeScores(db, active, 1, { now: now + 50, fetch });
    assert.equal(ids.length, 5);
  }
  const last = JSON.parse(await activeScores(db, active, 1, { now: epoch + 86400000 * 10, fetch }));
  assert.equal(last[0].rows.length, 2);
  assert.equal(ids.length, 5);
  assert.equal(await activeScores(db, active, 1, { now: Date.parse("2026-11-30"), fetch }), null);
});
