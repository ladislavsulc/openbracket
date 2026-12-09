import { beforeAll, describe, expect, it } from "vitest";
import { getMapBySlug, listMaps } from "@/db/maps-repository";
import { createTournament, deleteTournament, listTournaments } from "@/db/repository";
import { MAP_CATALOG, fallbackMapDescription, mapSlugFromName } from "@/lib/maps";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { TIERS, tournamentInputSchema } from "@/lib/types";

process.env.DATABASE_URL = "file::memory:";

const SYNTHETIC_SLUG = "test-custom-map-cup-2027";
const SYNTHETIC_MAP = "Test Ridge 3000";
const SYNTHETIC_MAP_SLUG = "test-ridge-3000";
const SYNTHETIC_NOTE = "Brand-new custom map for the test cup.";

beforeAll(async () => {
  await listMaps();
});

describe("mapSlugFromName", () => {
  it.each([
    ["Arabia", "arabia"],
    ["Vítkov Ridge", "vitkov-ridge"],
    ["Dust2", "dust2"],
    ["Captains Mode", "captains-mode"],
    ["  Black--Forest  ", "black-forest"],
    ["King of the Desert IV", "king-of-the-desert-iv"],
  ])("slugifies %s into %s", (name, slug) => {
    expect(mapSlugFromName(name)).toBe(slug);
  });

  it("gives every catalog entry a unique, URL-safe slug derived from its name", () => {
    const slugs = MAP_CATALOG.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const entry of MAP_CATALOG) {
      expect(entry.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(mapSlugFromName(entry.name)).toBe(entry.slug);
    }
  });

  it("returns an empty slug for names without alphanumeric characters", () => {
    expect(mapSlugFromName("")).toBe("");
    expect(mapSlugFromName("---")).toBe("");
  });
});

describe("maps repository", () => {
  it("lists every catalog and tournament map with consistent aggregates", async () => {
    const maps = await listMaps();
    const slugs = maps.map((map) => map.slug);
    for (const entry of MAP_CATALOG) {
      expect(slugs).toContain(entry.slug);
    }

    for (const map of maps) {
      expect(map.name.length).toBeGreaterThan(0);
      expect(map.description.length).toBeGreaterThan(0);
      expect(map.category.length).toBeGreaterThan(0);
      expect(map.modes.length).toBeGreaterThan(0);
      expect(map.tournaments).toHaveLength(map.tournamentCount);
      expect(map.tournaments.every((t) => t.game === map.game)).toBe(true);
      expect(map.activeTournamentCount).toBe(
        map.tournaments.filter((t) => t.status === "live" || t.status === "upcoming").length
      );
      expect(map.totalPrizePoolUsd).toBe(
        map.tournaments.filter((t) => t.status !== "cancelled").reduce((sum, t) => sum + t.prizePoolUsd, 0)
      );
      expect(map.sTierCount).toBe(
        map.tournaments.filter((t) => t.status !== "cancelled" && t.tier === "S").length
      );
      for (const tournament of map.tournaments) {
        expect(TIERS).toContain(tournament.tier);
      }
    }

    for (let index = 1; index < maps.length; index += 1) {
      const previous = maps[index - 1]!;
      const current = maps[index]!;
      expect(previous.tournamentCount).toBeGreaterThanOrEqual(current.tournamentCount);
      if (previous.tournamentCount === current.tournamentCount) {
        expect(previous.name.localeCompare(current.name)).toBeLessThanOrEqual(0);
      }
    }

    // Catalog maps that no tournament lists still resolve with their curated defaults.
    const anubis = maps.find((map) => map.slug === "anubis");
    expect(anubis).toMatchObject({
      name: "Anubis",
      game: "cs2",
      category: "Bomb defusal",
      modes: ["Active Duty"],
      custom: false,
      tournamentCount: 0,
      tournaments: [],
      activeTournamentCount: 0,
      totalPrizePoolUsd: 0,
    });
    expect(anubis?.description).toBe(MAP_CATALOG.find((entry) => entry.slug === "anubis")?.description);
  });

  it("matches the tier recorded by the tier calculator for every appearance", async () => {
    const tournaments = await listTournaments();
    const bySlug = new Map(tournaments.map((tournament) => [tournament.slug, tournament]));
    for (const map of await listMaps()) {
      for (const appearance of map.tournaments) {
        expect(appearance.tier).toBe(calculateTier(bySlug.get(appearance.slug)!).tier);
      }
    }
  });

  it("reads Arabia with its tournaments, modes, and prize totals", async () => {
    const arabia = await getMapBySlug("arabia");
    expect(arabia).toMatchObject({
      slug: "arabia",
      name: "Arabia",
      game: "aoe2",
      category: "Open land",
      custom: false,
      tournamentCount: 2,
      activeTournamentCount: 1,
      totalPrizePoolUsd: 150000,
      notes: [],
    });
    expect(arabia?.modes).toEqual(["Random Map"]);
    expect(arabia?.tournaments.map((t) => t.slug).sort()).toEqual([
      "t90-titans-league-6-platinum",
      "the-garrison-2026",
    ]);
    const garrison = arabia?.tournaments.find((t) => t.slug === "the-garrison-2026");
    expect(garrison).toMatchObject({
      name: "The Garrison 2026",
      status: "completed",
      isLan: true,
      mode: "Random Map",
      note: undefined,
      custom: false,
      prizePoolUsd: 50000,
    });
    // Lookups are case-insensitive.
    expect(await getMapBySlug("ARABIA")).toEqual(arabia);
  });

  it("resolves the custom Vítkov Ridge map with its catalog copy and tournament note", async () => {
    const vitkov = await getMapBySlug("vitkov-ridge");
    expect(vitkov).toMatchObject({
      slug: "vitkov-ridge",
      name: "Vítkov Ridge",
      game: "aoe2",
      category: "Custom tournament map",
      custom: true,
      modes: ["Random Map"],
    });
    expect(vitkov?.description).toBe(MAP_CATALOG.find((entry) => entry.slug === "vitkov-ridge")?.description);
    expect(vitkov?.tournaments.map((t) => t.slug)).toEqual(["king-of-europe-2027"]);
    expect(vitkov?.tournaments[0]).toMatchObject({ custom: true, mode: "Random Map" });
    expect(vitkov?.notes).toEqual([
      "Signature custom tournament map inspired by the 1420 Battle of Vítkov Hill",
    ]);
  });

  it("filters by game and searches names, categories, and modes", async () => {
    const cs2 = await listMaps({ game: "cs2" });
    expect(cs2.length).toBeGreaterThan(0);
    expect(cs2.every((map) => map.game === "cs2")).toBe(true);
    expect(cs2.map((map) => map.slug)).not.toContain("arabia");

    expect((await listMaps({ search: "arabia" })).map((map) => map.slug)).toContain("arabia");
    expect((await listMaps({ search: "regicide" })).map((map) => map.slug)).toEqual(["fortress"]);
    expect((await listMaps({ search: "bomb" })).every((map) => map.category === "Bomb defusal")).toBe(true);
    expect((await listMaps({ game: "valorant", search: "haven" })).map((map) => map.slug)).toEqual([
      "haven",
    ]);
  });

  it("resolves a brand-new custom map from a newly created tournament", async () => {
    expect(MAP_CATALOG.some((entry) => entry.slug === SYNTHETIC_MAP_SLUG)).toBe(false);
    expect(await getMapBySlug(SYNTHETIC_MAP_SLUG)).toBeNull();

    await createTournament(
      tournamentInputSchema.parse({
        slug: SYNTHETIC_SLUG,
        name: "Custom Map Test Cup 2027",
        game: "aoe2",
        summary: "Temporary cup used to verify dynamic map resolution.",
        organizerSlug: "king-of-europe",
        organizers: ["Test Organizers"],
        startDate: "2027-05-01",
        endDate: "2027-05-02",
        status: "upcoming",
        participantCount: 4,
        prizePoolUsd: 250,
        mapPool: [
          { name: SYNTHETIC_MAP, mode: "Random Map", custom: true, note: SYNTHETIC_NOTE },
          { name: "Arabia", mode: "Random Map" },
        ],
      })
    );

    try {
      expect(mapSlugFromName(SYNTHETIC_MAP)).toBe(SYNTHETIC_MAP_SLUG);

      const map = await getMapBySlug(SYNTHETIC_MAP_SLUG);
      expect(map).toMatchObject({
        slug: SYNTHETIC_MAP_SLUG,
        name: SYNTHETIC_MAP,
        game: "aoe2",
        custom: true,
        category: "Custom map",
        modes: ["Random Map"],
        notes: [SYNTHETIC_NOTE],
        tournamentCount: 1,
        activeTournamentCount: 1,
        totalPrizePoolUsd: 250,
      });
      expect(map?.description).toBe(
        fallbackMapDescription(SYNTHETIC_MAP, "aoe2", "Random Map", true)
      );
      expect(map?.description).toContain("custom tournament map in Age of Empires II: DE played in Random Map");
      expect(map?.tournaments).toEqual([
        expect.objectContaining({
          slug: SYNTHETIC_SLUG,
          name: "Custom Map Test Cup 2027",
          game: "aoe2",
          status: "upcoming",
          mode: "Random Map",
          note: SYNTHETIC_NOTE,
          custom: true,
          prizePoolUsd: 250,
        }),
      ]);

      expect((await listMaps()).some((entry) => entry.slug === SYNTHETIC_MAP_SLUG)).toBe(true);
      expect((await listMaps({ game: "aoe2" })).some((entry) => entry.slug === SYNTHETIC_MAP_SLUG)).toBe(true);
      expect((await listMaps({ game: "cs2" })).some((entry) => entry.slug === SYNTHETIC_MAP_SLUG)).toBe(false);
      expect((await listMaps({ search: "test ridge" })).map((entry) => entry.slug)).toContain(
        SYNTHETIC_MAP_SLUG
      );

      // Catalog maps pick up the new tournament as an additional appearance.
      expect((await getMapBySlug("arabia"))?.tournamentCount).toBe(3);
    } finally {
      expect(await deleteTournament(SYNTHETIC_SLUG)).toBe(true);
    }

    expect(await getMapBySlug(SYNTHETIC_MAP_SLUG)).toBeNull();
    expect((await listMaps()).some((entry) => entry.slug === SYNTHETIC_MAP_SLUG)).toBe(false);
    expect((await getMapBySlug("arabia"))?.tournamentCount).toBe(2);
  });

  it("returns null for unknown maps", async () => {
    expect(await getMapBySlug("no-such-map")).toBeNull();
    expect(await getMapBySlug("")).toBeNull();
    expect(await getMapBySlug("   ")).toBeNull();
  });
});
