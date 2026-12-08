import { beforeAll, describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { SEED_PLAYERS } from "@/db/players-data";
import { listTournaments } from "@/db/repository";
import {
  getPlayerBySlug,
  getPlayerTournamentHistory,
  listPlayers,
  upsertPlayer,
} from "@/db/players-repository";
import { playerInputSchema, playerSlugFromName } from "@/lib/types";

process.env.DATABASE_URL = "file::memory:";

const KOE_SLUG = "king-of-europe-2027";
const koe = SEED_TOURNAMENTS.find((t) => t.slug === KOE_SLUG);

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
