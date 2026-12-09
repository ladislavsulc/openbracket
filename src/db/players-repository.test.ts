import { beforeAll, describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { SEED_PLAYERS } from "@/db/players-data";
import { createTournament, deleteTournament, listTournaments } from "@/db/repository";
import {
  getPlayerBySlug,
  getPlayerTournamentHistory,
  listPlayers,
  upsertPlayer,
} from "@/db/players-repository";
import { playerInputSchema, playerSlugFromName, tournamentInputSchema } from "@/lib/types";

process.env.DATABASE_URL = "file::memory:";

const KOE_SLUG = "king-of-europe-2027";
const koe = SEED_TOURNAMENTS.find((t) => t.slug === KOE_SLUG);

const SYNTHETIC_SLUG = "test-synthetic-entrant-cup-2027";
const SYNTHETIC_NAME = "Synthetic Entrant Test Cup 2027";

/** A tournament whose entrants exist in no seeded profile. */
const SYNTHETIC_TOURNAMENT = tournamentInputSchema.parse({
  slug: SYNTHETIC_SLUG,
  name: SYNTHETIC_NAME,
  game: "aoe2",
  summary: "Temporary cup used to verify that non-seeded entrants resolve to profiles.",
  organizerSlug: "king-of-europe",
  organizers: ["Test Organizers"],
  startDate: "2027-05-01",
  endDate: "2027-05-02",
  status: "upcoming",
  participantCount: 4,
  prizePoolUsd: 100,
  participants: [{ id: "p1", name: "Barles", seed: "1", country: "PL" }],
  bracket: [
    {
      id: "sf",
      title: "Semi-finals",
      matches: [
        {
          id: "SF-1",
          roundId: "sf",
          order: 0,
          status: "pending",
          entrantA: { label: "Barles", seed: "1", country: "PL" },
          entrantB: { label: "Mihai06", seed: "2", country: "RO" },
        },
        {
          id: "SF-2",
          roundId: "sf",
          order: 1,
          status: "pending",
          entrantA: { label: "Winner SF-1" },
          entrantB: { label: "Loser SF-1" },
        },
      ],
    },
  ],
});

const PLACEHOLDER_ENTRANT = /^(winner|loser|tbd|high|low)\b/i;

beforeAll(async () => {
  await listPlayers();
});

describe("SEED_PLAYERS", () => {
  it("contains all 16 King of Europe 2027 players under their canonical slugs", () => {
    expect(koe).toBeDefined();
    const expected = koe!.participants.map((p) => ({
      slug: playerSlugFromName(p.name),
      name: p.name,
    }));
    expect(expected).toHaveLength(16);
    for (const { slug, name } of expected) {
      const player = SEED_PLAYERS.find((entry) => entry.slug === slug);
      expect(player, `missing KoE player ${name} (${slug})`).toBeDefined();
      expect(player!.name.toLowerCase()).toBe(name.toLowerCase());
      expect(player!.game).toBe("aoe2");
      expect(player!.bio.length).toBeGreaterThanOrEqual(10);
      expect(player!.achievements.length).toBeGreaterThanOrEqual(2);
      expect(Object.values(player!.links).filter(Boolean).length).toBeGreaterThan(0);
    }
  });

  it("validates every profile against playerInputSchema", () => {
    for (const player of SEED_PLAYERS) {
      const result = playerInputSchema.safeParse(player);
      expect(result.success, `${player.slug}: ${result.error?.message}`).toBe(true);
    }
  });

  it("never links to liquipedia.net", () => {
    const serialized = JSON.stringify(SEED_PLAYERS).toLowerCase();
    expect(serialized.includes("liquipedia.net")).toBe(false);
    for (const player of SEED_PLAYERS) {
      for (const url of [
        player.links.website,
        player.links.twitch,
        player.links.youtube,
        player.links.x,
        player.links.statsUrl,
      ]) {
        if (!url) continue;
        expect(url.toLowerCase()).not.toContain("liquipedia");
        expect(url).toMatch(/^https:\/\//);
      }
    }
  });

  it("resolves every entrant of every seeded tournament to a native profile", () => {
    const names = new Set(SEED_PLAYERS.map((p) => p.name.trim().toLowerCase()));
    for (const tournament of SEED_TOURNAMENTS) {
      for (const entrant of tournament.participants) {
        expect(names.has(entrant.name.trim().toLowerCase()), `${tournament.slug}: ${entrant.name}`).toBe(
          true
        );
      }
      for (const round of tournament.bracket) {
        for (const match of round.matches) {
          for (const label of [match.entrantA.label, match.entrantB.label]) {
            if (PLACEHOLDER_ENTRANT.test(label)) continue;
            expect(names.has(label.trim().toLowerCase()), `${tournament.slug}: ${label}`).toBe(
              true
            );
          }
        }
      }
    }
  });
});

describe("players repository", () => {
  it("lists the seeded players sorted by name", async () => {
    const all = await listPlayers();
    expect(all.length).toBe(SEED_PLAYERS.length);
    expect(all.map((p) => p.name)).toEqual([...all.map((p) => p.name)].sort());

    const sc2 = await listPlayers({ game: "sc2" });
    expect(sc2.map((p) => p.slug).sort()).toEqual(
      [
        "serral",
        "clem",
        "maru",
        "oliveira",
        "reynor",
        "dark",
        "hero",
        "solar",
        "rogue",
        "classic",
        "byun",
        "shin",
        "percival",
      ].sort()
    );
    expect((await listPlayers({ region: "the world" })).every((p) => p.region === "The World")).toBe(
      true
    );
    expect((await listPlayers({ search: "viper" })).map((p) => p.slug)).toEqual(["theviper"]);
  });

  it("reads a single profile by slug", async () => {
    const liereyy = await getPlayerBySlug("liereyy");
    expect(liereyy?.fullName).toBe("Kai Kallinger");
    expect(liereyy?.country).toBe("AT");
    expect(liereyy?.team).toBe("Team Vitality");
    expect(liereyy?.achievements[0]).toContain("Red Bull Wololo");
    expect(liereyy?.links.statsUrl).toContain("aoe-elo.com");

    const soraKuma = await getPlayerBySlug("sora-kuma");
    expect(soraKuma?.name).toBe("Sora Kuma");
    expect(soraKuma?.fullName).toBe("Hsu Chia-hung");
    expect(soraKuma?.countryName).toBe("Taiwan");

    expect(await getPlayerBySlug("does-not-exist")).toBeNull();
  });

  it("upserts a player by slug", async () => {
    const input = {
      slug: "test-upsert-player",
      name: "Test Upsert Player",
      game: "aoe2" as const,
      country: "DE",
      countryName: "Germany",
      region: "Europe",
      bio: "A temporary profile used to verify upserts.",
      achievements: [],
      links: {},
    };
    const created = await upsertPlayer(input);
    expect(created.createdAt).toBe(created.updatedAt);
    const updated = await upsertPlayer({
      ...input,
      team: "Aftermath",
      achievements: ["Upsert cup"],
    });
    expect(updated.team).toBe("Aftermath");
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.achievements).toEqual(["Upsert cup"]);
    expect((await listPlayers({ search: "test upsert" })).length).toBe(1);
  });

  it("returns King of Europe 2027 and Liereyy's R16-1 match against Nicov", async () => {
    const liereyy = await getPlayerBySlug("liereyy");
    const history = await getPlayerTournamentHistory(liereyy!);

    const koeAppearance = history.find((a) => a.tournament.slug === KOE_SLUG);
    expect(koeAppearance).toBeDefined();
    expect(koeAppearance?.seed).toBe("E1");
    expect(koeAppearance?.region).toBe("Europe");
    expect(koeAppearance?.confirmed).toBe(true);

    expect(koeAppearance?.matches.map((m) => m.id)).toEqual(["R16-1"]);
    const [r16] = koeAppearance!.matches;
    expect(r16.entrantA.label).toBe("Liereyy");
    expect(r16.entrantA.seed).toBe("E1");
    expect(r16.entrantB.label).toBe("Nicov");
    expect(r16.entrantB.seed).toBe("W8");

    expect(history.some((a) => a.tournament.slug === "the-garrison-2026")).toBe(true);
    expect(history.every((a) => a.tournament.game === "aoe2")).toBe(true);
  });

  it("matches player names case-insensitively", async () => {
    const history = await getPlayerTournamentHistory({ slug: "nicov", name: "nIcOv" });
    const koeAppearance = history.find((a) => a.tournament.slug === KOE_SLUG);
    expect(koeAppearance?.seed).toBe("W8");
    expect(koeAppearance?.matches[0].entrantB.label).toBe("Nicov");
  });

  it("returns no appearances for a player outside every bracket", async () => {
    const history = await getPlayerTournamentHistory({ slug: "nobody", name: "Nobody" });
    expect(history).toEqual([]);
  });

  it("resolves team entrants, such as the CS2 squads at PGL Major Singapore 2026", async () => {
    const spirit = await getPlayerBySlug("team-spirit");
    const history = await getPlayerTournamentHistory(spirit!);
    const appearance = history.find((a) => a.tournament.slug === "pgl-major-singapore-2026");
    expect(appearance?.seed).toBe("1");
    expect(appearance?.matches.map((m) => m.id)).toEqual(["QF-1"]);
  });

  it("sees the same tournaments as listTournaments", async () => {
    const tournaments = await listTournaments();
    expect(tournaments.some((t) => t.slug === KOE_SLUG)).toBe(true);
    const solar = await getPlayerBySlug("solar");
    const history = await getPlayerTournamentHistory(solar!);
    expect(history.map((a) => a.matches.length).reduce((sum, n) => sum + n, 0)).toBe(3);
  });
});

describe("dynamic player resolution", () => {
  it("resolves a non-seeded entrant of a created tournament into a full profile", async () => {
    expect(SEED_PLAYERS.some((p) => p.slug === "barles")).toBe(false);
    const baseline = await listPlayers();
    expect(baseline.some((p) => ["barles", "mihai06"].includes(p.slug))).toBe(false);
    await createTournament(SYNTHETIC_TOURNAMENT);

    try {
      const barles = await getPlayerBySlug("barles");
      expect(barles).toMatchObject({
        slug: "barles",
        name: "Barles",
        game: "aoe2",
        country: "PL",
        countryName: "Poland",
        region: "Europe",
        role: "1v1 player",
        achievements: [],
        links: {},
      });
      expect(barles?.team).toBeUndefined();
      expect(barles?.bio).toContain("Age of Empires II");
      expect(barles?.bio).toContain("from Poland");
      expect(barles?.bio).toContain(SYNTHETIC_NAME);

      // An entrant that only appears in a bracket resolves too, with the region derived from the country.
      const mihai = await getPlayerBySlug("mihai06");
      expect(mihai).toMatchObject({
        slug: "mihai06",
        name: "Mihai06",
        game: "aoe2",
        country: "RO",
        countryName: "Romania",
        region: "Europe",
      });

      // Placeholder bracket labels never become profiles.
      expect(await getPlayerBySlug("winner-sf-1")).toBeNull();
      expect(await getPlayerBySlug("loser-sf-1")).toBeNull();

      const all = await listPlayers();
      expect(all).toHaveLength(baseline.length + 2);
      expect(all.find((p) => p.slug === "barles")).toEqual(barles);
      expect(all.map((p) => p.name)).toEqual([...all.map((p) => p.name)].sort());
      expect((await listPlayers({ game: "aoe2" })).map((p) => p.slug)).toContain("barles");
      expect((await listPlayers({ region: "europe" })).map((p) => p.slug)).toEqual(
        expect.arrayContaining(["barles", "mihai06"])
      );
      expect((await listPlayers({ search: "barles" })).map((p) => p.slug)).toEqual(["barles"]);

      const history = await getPlayerTournamentHistory(barles!);
      expect(history).toHaveLength(1);
      expect(history[0].tournament.slug).toBe(SYNTHETIC_SLUG);
      expect(history[0].tournament.name).toBe(SYNTHETIC_NAME);
      expect(history[0].seed).toBe("1");
      expect(history[0].region).toBeUndefined();
      expect(history[0].confirmed).toBe(true);
      expect(history[0].matches.map((m) => m.id)).toEqual(["SF-1"]);
      expect(history[0].matches[0].entrantB.label).toBe("Mihai06");

      const mihaiHistory = await getPlayerTournamentHistory(mihai!);
      expect(mihaiHistory).toHaveLength(1);
      expect(mihaiHistory[0].tournament.slug).toBe(SYNTHETIC_SLUG);
      expect(mihaiHistory[0].seed).toBeUndefined();
      expect(mihaiHistory[0].confirmed).toBe(false);
      expect(mihaiHistory[0].matches.map((m) => m.id)).toEqual(["SF-1"]);
    } finally {
      expect(await deleteTournament(SYNTHETIC_SLUG)).toBe(true);
    }

    // The synthesized profiles disappear with the tournament, leaving the directory exactly as before.
    expect(await getPlayerBySlug("barles")).toBeNull();
    expect(await getPlayerBySlug("mihai06")).toBeNull();
    const after = await listPlayers();
    expect(after.map((p) => p.slug)).toEqual(baseline.map((p) => p.slug));
  });

  it("scopes a synthesized player's history to their game", async () => {
    await createTournament(SYNTHETIC_TOURNAMENT);
    try {
      const barles = (await getPlayerBySlug("barles"))!;
      const history = await getPlayerTournamentHistory(barles);
      expect(history.every((a) => a.tournament.game === barles.game)).toBe(true);
      expect(
        await getPlayerTournamentHistory({ slug: barles.slug, name: barles.name, game: "cs2" })
      ).toEqual([]);
    } finally {
      await deleteTournament(SYNTHETIC_SLUG);
    }
  });
});
