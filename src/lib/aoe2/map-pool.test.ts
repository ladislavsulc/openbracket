import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { MAP_CATALOG, mapSlugFromName } from "@/lib/maps";
import { tournamentMapPack } from "./map-packs";
import keys from "@/content/aoe2/map-keys.json";
import { stats, teamStats } from "./stats";
import { releases } from "./news";
import { lobbyGames, mapActivity, mapTimestamps } from "./map-activity";
import {
  asPoolItem,
  createWithPool,
  maxPoolSize,
  poolLink,
  poolParam,
  previewPool,
  readMapPool,
} from "./map-pool";

const entries = MAP_CATALOG.filter((m) => m.game === "aoe2");
const all = new Map(entries.map((m) => [m.name, m]));
describe("map activity and map pools", () => {
  it("keeps all nine King of Europe maps reusable and scopes the official previews to this edition", () => {
    const event = SEED_TOURNAMENTS.find((t) => t.slug === "king-of-europe-2027")!;
    const pack = tournamentMapPack(event)!;
    const slugs = event.mapPool.map((m) => mapSlugFromName(m.name));
    expect(slugs).toEqual([
      "vitkov-ridge", "arabian-desert", "basmo", "double-meadow", "drumlin",
      "le-grand-fosse", "mauerfall", "shorelines", "thames",
    ]);
    expect(readMapPool(slugs.join(",")).map(asPoolItem)).toEqual(
      event.mapPool.map(({ name, custom }) => ({ name, custom, mode: "Random Map" })),
    );
    for (const map of event.mapPool) {
      expect(map.mode).toBe("Random Map");
      expect(existsSync("public" + pack.preview(map.name)), map.name).toBe(true);
    }
    expect(tournamentMapPack({ ...event, slug: "another-tournament" })).toBeUndefined();
    expect(tournamentMapPack({ ...event, mapPool: [{ name: "Arena" }] })).toBeUndefined();
  });
  it("uses each public identifier once and routes all patches and ranked games to catalog maps", () => {
    expect(new Set(Object.values(keys)).size).toBe(Object.keys(keys).length);
    expect(
      entries
        .filter((m) => !m.custom)
        .map((m) => m.name)
        .sort(),
    ).toEqual(Object.values(keys).sort());
    for (const [id, name] of Object.entries(keys)) {
      expect(id).toMatch(/^(?:rm|rwm|cm|sm)_/);
      expect(id).not.toContain("_ctr_");
      expect(mapActivity(name).id).toBe(id);
      expect(all.get(name)?.description.length).toBeGreaterThan(30);
    }
    const names = releases.flatMap((r) => r.maps);
    expect(new Set(names).size).toBeGreaterThan(100);
    for (const name of names) expect(all.has(name)).toBe(true);
    const activity = entries.map((m) => mapActivity(m.name));
    expect(activity.reduce((n, m) => n + m.solo, 0)).toBe(stats.games);
    expect(activity.reduce((n, m) => n + m.team, 0)).toBe(teamStats.games);
    expect(activity.reduce((n, m) => n + m.lobby, 0)).toBe(lobbyGames);
    expect(mapTimestamps).toEqual([stats.start, stats.end]);
  });
  it("previews names and links without importing unknown maps or replacing host edits", () => {
    const old = [{ name: "Arabia", mode: "Empire Wars", note: "Decider" }];
    const preview = previewPool("Arabia, TEAM islands;Team Islands\nYucatan, Custom map", old);
    expect(preview.add.map((m) => m.name)).toEqual(["Team Islands", "Yucatán"]);
    expect(preview.duplicate).toBe(2);
    expect(preview.unknown).toEqual(["Custom map"]);
    const link = previewPool(
      "https://openbrackets.org/games/aoe2/maps?pool=arabia%2Cteam-islands%2Cyucatan",
      old,
    );
    expect(link.add).toEqual(preview.add);
    expect(previewPool("https://example.net/?pool=arabia", []).add).toEqual([]);
    expect(previewPool("Arena", Array(64).fill(old[0])).over).toBe(true);
    expect(old[0].note).toBe("Decider");
  });
  it("keeps the first use of a map in order and never accepts other games or arbitrary names", () => {
    const sample = readMapPool("arena,dust-ii,arabia,ARENA,,<script>,constructor,captains-mode,vitkov-ridge");
    expect(poolParam(sample)).toBe("arena,arabia,vitkov-ridge");
    expect(poolLink(sample)).toBe("/games/aoe2/maps?pool=arena,arabia,vitkov-ridge");
    expect(createWithPool(sample)).toBe("/studio?new=1&game=aoe2&pool=arena,arabia,vitkov-ridge");
    expect(sample.map(asPoolItem).at(-1)).toMatchObject({ name: "Vítkov Ridge", custom: true });
    const byLength = entries.toSorted((a, b) => b.slug.length - a.slug.length);
    expect(readMapPool(poolParam(byLength))).toEqual(byLength.slice(0, maxPoolSize));
  });
});
