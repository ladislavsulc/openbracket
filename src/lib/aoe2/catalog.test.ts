import { describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import tree from "@/content/aoe2/tech-tree.json";
import {
  appearances,
  asOf,
  byCiv,
  byEvent,
  byPlayer,
  checks,
  civs,
  events,
  numericRecord,
  players,
  ranked,
  teams,
} from "./catalog";
import { archiveEntry, combineCalendar, period, range, type CalendarEntry } from "./calendar";
import { searchCatalog, type Catalog } from "./client";
import { updateEvents, updatePlayers } from "./freshness";
import { eloBySlug, entrantSlug, identities, playerKey, profilePath } from "./identity";
import { techSlug } from "./tech";
import { MAP_CATALOG } from "@/lib/maps";
import { isPlayerLabel } from "@/lib/player-stats";

const catalog = { players, events, asOf, civs, items: tree };
describe("published AoE2 data", () => {
  it("finds linked DE IDs without copying the ranked score into tournament results", async () => {
    const { GET } = await import("@/app/api/v1/aoe2/catalog/route");
    const release: Catalog = await GET().json();
    const [player, account] = searchCatalog(release, "DE #199325");
    expect(player.href).toBe("/games/aoe2/players/28");
    expect(account.href).toBe("/games/aoe2/ladder?mode=rm_1v1&profile=199325");
    expect(release.players.find((p) => p.id === 28)?.elo).toBe(byPlayer.get(28)?.elo);
    expect(searchCatalog(release, "#199325")[0].href).toBe(player.href);
  });
  it("keeps all source IDs and aliases navigable without cross-game collisions", () => {
    expect(byPlayer.size).toBe(players.length);
    expect(byEvent.size).toBe(events.length);
    expect(players.length).toBeGreaterThan(1700);
    expect(events.length).toBeGreaterThan(890);
    expect(new Set(ranked.map((p) => p.rank)).size).toBe(ranked.length);
    expect(eloBySlug.size).toBe(Object.keys(identities).length);
    for (const [id, info] of Object.entries(identities)) {
      expect(byPlayer.has(Number(id))).toBe(true);
      if (info.portrait) expect(existsSync("public/images/players/" + info.portrait)).toBe(true);
    }
    expect(playerKey("Yo", "aoe2")).toBe(playerKey("Mr_Yo", "aoe2"));
    expect(playerKey("Yo", "sc2")).not.toBe(playerKey("Mr_Yo", "sc2"));
    expect(isPlayerLabel("Yo", { name: "Mr_Yo", game: "aoe2" })).toBe(true);
    expect(entrantSlug("Dark", "aoe2")).not.toBe(entrantSlug("Dark", "sc2"));
    expect(profilePath("Dark", "aoe2", "/games/aoe2/players/752")).toBe("/games/aoe2/players/752");
    expect(profilePath("Dark", "sc2", "/games/aoe2/players/752")).toBe("/players/dark");
    expect(profilePath("Yo", "aoe2", "https://example.com")).toBe("/players/mr-yo");
    expect(numericRecord(byPlayer, "028")).toBeUndefined();
    expect(numericRecord(byPlayer, "28e0")).toBeUndefined();
    expect(numericRecord(byPlayer, "28")?.name).toBe("Hera");
  });
  it("has unique pages and valid back-links for every roster, team and map", () => {
    expect(teams.size).toBe(new Set(players.map((p) => p.team).filter(Boolean)).size);
    expect(new Set(MAP_CATALOG.map((m) => m.slug)).size).toBe(MAP_CATALOG.length);
    expect(
      events.every(
        (e) => e.start <= e.end && e.roster.every((id) => byPlayer.has(id) && appearances.get(id)?.includes(e)),
      ),
    ).toBe(true);
    expect(events.every((e) => e.roster.length === new Set(e.roster).size)).toBe(true);
    expect(byEvent.get(915)?.roster).toContain(19);
    expect(appearances.get(19)?.some((e) => e.id === 915)).toBe(true);
  });
  it("resolves all unique units, technologies and comparison checks", () => {
    expect(civs.length).toBe(byCiv.size);
    expect(tree.length).toBe(new Set(tree.map((item) => techSlug(item.kind, item.name))).size);
    for (const civ of civs) {
      const items = tree.filter((item) => item.civilizations.includes(civ.name));
      const links = items.map((t) => techSlug(t.kind, t.name));
      for (const name of civ.units) expect(links).toContain(techSlug("Unit", name));
      for (const name of civ.techs) expect(links).toContain(techSlug("Tech", name));
      expect(civ.available).toEqual(checks.filter((c) => items.some((item) => item.name === c)));
    }
  });
  it("finds aliases, teams, units and tournament titles", () => {
    expect(searchCatalog(catalog, "Mr_Yo")[0]?.href).toBe("/games/aoe2/players/19");
    expect(searchCatalog(catalog, "AoE2 Mr Yo")[0]?.href).toBe("/games/aoe2/players/19");
    expect(searchCatalog(catalog, "Barracks")[0]?.href).toBe("/games/aoe2/tech-tree/building-barracks");
    expect(searchCatalog(catalog, "Wheelbarrow")[0]?.href).toBe("/games/aoe2/tech-tree/tech-wheelbarrow");
    expect(searchCatalog(catalog, "Vitality")[0]?.href).toBe("/games/aoe2/teams/vitality");
    expect(searchCatalog(catalog, "Mangudai").some((item) => item.href.endsWith("/mongols"))).toBe(true);
    expect(searchCatalog(catalog, "The Garrison 2026")[0]?.href).toBe("/games/aoe2/tournaments/915");
  });
});

describe("calendar", () => {
  const local: CalendarEntry = {
    name: "The Garrison 2026",
    slug: "the-garrison-2026",
    verified: true,
    start: "2026-11-25",
    end: "2026-11-29",
    href: "/tournaments/the-garrison-2026",
    entrants: [10000],
    participants: 12,
    series: null,
    eloId: 915,
  };
  it("preserves organizer details, merges coverage, and keeps independent years", () => {
    const source = byEvent.get(915)!;
    const merged = combineCalendar([source], [local]);
    expect(merged).toHaveLength(1);
    expect(merged[0].href).toBe(local.href);
    expect(merged[0].entrants).toEqual(expect.arrayContaining([19, 10000]));
    expect(merged[0].participants).toBe(12);
    expect(combineCalendar([source], [{ ...local, eloId: undefined, start: "2027-11-25" }])).toHaveLength(2);
    expect(combineCalendar([source], [])[0].href).toBe("/games/aoe2/tournaments/915");
  });
  it("keeps unrelated hosts from replacing the reviewed page regardless of insertion order", () => {
    const source = byEvent.get(915)!;
    const replica = {
      ...local,
      slug: "unconfirmed-cup",
      href: "/tournaments/unconfirmed-cup",
      verified: false,
    };
    for (const rows of [
      [replica, local],
      [local, replica],
    ]) {
      const combined = combineCalendar([source], rows);
      expect(combined).toHaveLength(2);
      expect(combined.find((r) => r.eloId === 915)?.slug).toBe(local.slug);
      expect(combined.find((r) => r.slug === replica.slug)?.sourceEventId).toBe(915);
    }
    const duplicate = combineCalendar([source], [replica]);
    expect(duplicate.find((r) => r.eloId === 915)?.href).toBe("/games/aoe2/tournaments/915");
    expect(combineCalendar([source], [{ ...replica, eloId: undefined }])).toHaveLength(2);
  });
  it("uses UTC windows and never assigns a live flag from dates", () => {
    const event = archiveEntry(byEvent.get(915)!);
    expect(period(event, "2026-11-25")).toBe("current");
    expect(period(event, "2026-11-29")).toBe("current");
    expect(event.status).toBeUndefined();
    expect(period({ ...event, status: "live" }, "2026-12-01")).toBe("past");
    expect(range("2026-12-31", "2027-01-02")).toBe("Dec 31, 2026 – Jan 2, 2027");
  });
});

describe("freshness overlay", () => {
  const base: Catalog = { players: players.slice(0, 2), events: events.slice(0, 2), asOf: "2026-01-01", civs };
  const date = "2026-01-02T00:00:00.000Z";
  const updated = base.players.map((p) => ({ ...p, url: p.path, elo: 2000 }));
  it("only accepts complete projections with safe source links and original IDs", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(date));
    try {
      expect(updatePlayers(base, { checked: date, rows: updated })[0].elo).toBe(2000);
      expect(() => updatePlayers(base, { checked: date, rows: updated.slice(0, 1) })).toThrow();
      expect(() => updatePlayers(base, { checked: date, rows: [updated[0], updated[0]] })).toThrow();
      expect(() =>
        updatePlayers(base, {
          checked: date,
          rows: updated.map((p) => ({ ...p, url: "https://example.org" + p.path })),
        }),
      ).toThrow();
      expect(() => updatePlayers(base, { checked: "2025-01-01", rows: updated })).toThrow();
      const changed = updateEvents(base, {
        checked: date,
        rows: base.events.map((e) => ({ ...e, url: e.path, roster: [] })),
      });
      expect(changed[0].roster).toEqual(base.events[0].roster);
    } finally {
      vi.useRealTimers();
    }
  });
});
