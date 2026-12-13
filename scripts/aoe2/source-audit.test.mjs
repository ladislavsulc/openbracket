import test from "node:test";
import assert from "node:assert/strict";
import { reconcile, sitemapIndex, placeholdersToCheck, reviewedPlaceholders } from "./source-audit.mjs";

const tagged = (path) => "<url><loc>https://aoe-elo.com/" + path + "</loc></url>";
const xml =
  "<urlset>" +
  tagged("player/1/A") +
  tagged("player/2/B") +
  tagged("tournament/58/C") +
  tagged("tournament/13/Nili-s-Appartment-Cup-2") +
  tagged("tournament/700/Other") +
  "</urlset>";
const date = new Date("2026-12-13T23:59:59Z");
const pages = sitemapIndex(xml, date);
const events = [{ id: 58 }, { id: 11 }],
  players = [{ id: 1 }, { id: 7 }];
const checked = reviewedPlaceholders.map((e) => ({ ...e, checked: "2026-12-01" }));

test("reports the two directions of drift by source ID and groups only checked historical pages", () => {
  const audit = reconcile(pages, players, events, checked);
  assert.deepEqual(audit.player, { linked: 2, indexed: 2, matched: 1, missing: [2], extra: [7] });
  assert.deepEqual(audit.tournament, { linked: 3, indexed: 2, matched: 1, missing: [700], extra: [11] });
  assert.deepEqual(
    audit.placeholders.map((e) => e.id),
    [13],
  );
  assert.deepEqual(reconcile(pages, players, events).tournament.missing, [13, 700]);
  assert.deepEqual(reconcile(pages, players, [], checked).tournament.missing, [13, 58, 700]);
  assert.deepEqual(placeholdersToCheck(pages, events, checked, date), []);
  assert.deepEqual(
    placeholdersToCheck(pages, events, [], date).map((p) => p.id),
    [13],
  );
  assert.equal(reconcile({ ...pages, checked: "2027-03-15" }, players, events, checked).placeholders.length, 0);
  assert.equal(
    reconcile(sitemapIndex(xml.replace("Nili-s-Appartment", "Different"), date), players, events, checked)
      .placeholders.length,
    0,
  );
});

test("rejects foreign, truncated, malformed or duplicate sitemap entries", () => {
  for (const bad of [
    xml.slice(0, -3),
    xml.replace("aoe-elo.com", "example.com"),
    xml.replace("player/1", "player/2"),
    xml.replace("player/2", "player/02"),
    xml.replace("<loc>", ""),
    "<urlset></urlset>",
  ])
    assert.throws(() => sitemapIndex(bad));
});
