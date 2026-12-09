import { describe, expect, it } from "vitest";
import { SEED_PLAYERS } from "@/db/players-data";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import type { PlayerTournamentAppearance } from "@/db/players-repository";
import { calculateTier } from "@/lib/rules/tier-calculator";
import {
  compareAppearances,
  computePlayerProfileStats,
  inferPrizeEarnedUsd,
  inferTournamentPlacement,
  isPlayerLabel,
  ordinal,
  resolveOutcome,
  resolvePlayerSide,
  roundLabel,
} from "@/lib/player-stats";
import type {
  BracketMatch,
  BracketRound,
  PlayerRecord,
  PrizeDistributionRow,
  TournamentInput,
  TournamentStatus,
} from "@/lib/types";

const KOE = SEED_TOURNAMENTS.find((t) => t.slug === "king-of-europe-2027")!;
const GARRISON = SEED_TOURNAMENTS.find((t) => t.slug === "the-garrison-2026")!;
const KUNG_FU = SEED_TOURNAMENTS.find((t) => t.slug === "kung-fu-cup-2026-grand-finals")!;
const PGL = SEED_TOURNAMENTS.find((t) => t.slug === "pgl-major-singapore-2026")!;

function toPlayer(input: (typeof SEED_PLAYERS)[number]): PlayerRecord {
  const now = "2026-01-01T00:00:00.000Z";
  return { ...input, createdAt: now, updatedAt: now };
}

const ALL_PLAYERS = SEED_PLAYERS.map(toPlayer);
const player = (slug: string): PlayerRecord => {
  const found = ALL_PLAYERS.find((entry) => entry.slug === slug);
  if (!found) throw new Error(`No seeded player ${slug}`);
  return found;
};

function tournamentOf(input: TournamentInput): PlayerTournamentAppearance["tournament"] {
  return {
    slug: input.slug,
    name: input.name,
    game: input.game,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
    computedTier: calculateTier(input).tier,
    prizePoolUsd: input.prizePoolUsd,
    location: input.location,
    isLan: input.isLan,
    participantCount: input.participantCount,
    prizeDistribution: input.prizeDistribution,
    bracket: input.bracket,
  };
}

function seedAppearances(record: PlayerRecord): PlayerTournamentAppearance[] {
  const name = record.name.trim().toLowerCase();
  const appearances: PlayerTournamentAppearance[] = [];
  for (const tournament of SEED_TOURNAMENTS) {
    const participant = tournament.participants.find(
      (entry) => entry.name.trim().toLowerCase() === name
    );
    const matches = tournament.bracket.flatMap((round) =>
      round.matches.filter(
        (match) =>
          match.entrantA.label.trim().toLowerCase() === name ||
          match.entrantB.label.trim().toLowerCase() === name
      )
    );
    if (!participant && matches.length === 0) continue;
    appearances.push({
      tournament: tournamentOf(tournament),
      seed: participant?.seed,
      region: participant?.region,
      confirmed: participant?.confirmed ?? false,
      matches,
    });
  }
  return appearances;
}

const KOE_PRIZES: PrizeDistributionRow[] = KOE.prizeDistribution;
const GARRISON_PRIZES: PrizeDistributionRow[] = GARRISON.prizeDistribution;

interface KnockoutOptions {
  slug: string;
  status?: TournamentStatus;
  /** One result per round for the test player, e.g. ["W", "W", "L"] loses in the semifinals. */
  path: Array<"W" | "L">;
  prizeDistribution?: PrizeDistributionRow[];
  participantCount?: number;
}

function buildKnockout({ slug, status = "completed", path, prizeDistribution = [], participantCount = 16 }: KnockoutOptions): PlayerTournamentAppearance {
  const roundSizes = [8, 4, 2, 1];
  const titles = ["Round of 16", "Quarterfinals", "Semifinals", "Grand Final"];
  const dates = ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04"];
  const rounds: BracketRound[] = roundSizes.map((size, roundIndex) => ({
    id: `r${roundIndex}`,
    title: titles[roundIndex] ?? `Round ${roundIndex + 1}`,
    bestOf: roundIndex === 3 ? 5 : 3,
    matches: Array.from({ length: size }, (_, matchIndex): BracketMatch => {
      const isPlayerMatch = matchIndex === 0 && roundIndex < path.length;
      const result = path[roundIndex];
      const won = result === "W";
      const bestOf = roundIndex === 3 ? 5 : 3;
      const winScore = Math.ceil(bestOf / 2);
      const lossScore = roundIndex === 3 ? 2 : 1;
      const status: BracketMatch["status"] = isPlayerMatch ? "completed" : "completed";
      return {
        id: `R${roundIndex}-${matchIndex + 1}`,
        roundId: `r${roundIndex}`,
        order: matchIndex,
        bestOf,
        scheduledAt: `${dates[roundIndex]}T12:00:00Z`,
        status,
        entrantA: isPlayerMatch
          ? { label: "Tester", country: "CA", score: won ? winScore : lossScore, winner: won }
          : { label: `Seed ${matchIndex * 2 + 1}`, score: winScore, winner: true },
        entrantB: isPlayerMatch
          ? { label: `Opponent ${titles[roundIndex]}`, country: "DE", score: won ? lossScore : winScore, winner: !won }
          : { label: `Seed ${matchIndex * 2 + 2}`, score: lossScore },
      };
    }),
  }));
  const input: TournamentInput = {
    ...GARRISON,
    slug,
    name: `Synthetic ${slug}`,
    summary: "A synthetic bracket used to verify placement inference.",
    startDate: dates[0] ?? "2026-06-01",
    endDate: dates[3] ?? "2026-06-04",
    status,
    participantCount,
    prizePoolUsd: prizeDistribution.reduce((sum, row) => sum + row.amountUsd * row.players, 0),
    bracket: rounds,
    prizeDistribution,
  };
  const tester: PlayerRecord = {
    slug: "tester",
    name: "Tester",
    game: "aoe2",
    country: "CA",
    countryName: "Canada",
    region: "The World",
    bio: "Synthetic player used by the player-stats test suite.",
    achievements: [],
    links: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const matches = rounds.flatMap((round) =>
    round.matches.filter(
      (match) => match.entrantA.label === "Tester" || match.entrantB.label === "Tester"
    )
  );
  return { tournament: tournamentOf(input), seed: "1", region: "The World", confirmed: true, matches };
}

describe("helpers", () => {
  it("formats ordinals and round labels", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st",
    ]);
    expect(roundLabel("r16")).toBe("R16");
    expect(roundLabel("upper-quarterfinals")).toBe("Upper Quarterfinals");
  });

  it("matches player labels by name or full name", () => {
    const hera = player("hera");
    expect(isPlayerLabel("Hera", hera)).toBe(true);
    expect(isPlayerLabel("hera", hera)).toBe(true);
    expect(isPlayerLabel("Hamzah El-Baher", hera)).toBe(true);
    expect(isPlayerLabel("Hera (Team Vitality)", hera)).toBe(true);
    expect(isPlayerLabel("DauT", hera)).toBe(false);
    expect(isPlayerLabel("Herald", hera)).toBe(false);
    expect(
      resolvePlayerSide(
        { ...GARRISON.bracket[0]!.matches[0]!, entrantA: { label: "Herald" }, entrantB: { label: "hera" } },
        hera
      )
    ).toBe("B");
    expect(resolvePlayerSide(GARRISON.bracket[0]!.matches[0]!, player("sebastian"))).toBe("B");
    expect(resolvePlayerSide(GARRISON.bracket[0]!.matches[0]!, player("daut"))).toBeNull();
  });

  it("resolves outcomes from winner flags or scores", () => {
    const match = GARRISON.bracket[0]!.matches[0]!;
    expect(resolveOutcome(match, false)).toBe("win");
    expect(resolveOutcome(match, true)).toBe("loss");
    expect(resolveOutcome({ ...match, status: "pending" }, false)).toBeNull();
    expect(
      resolveOutcome(
        { ...match, entrantA: { label: "A", score: 2 }, entrantB: { label: "B", score: 2 } },
        false
      )
    ).toBeNull();
  });

  it("orders appearances live first, then upcoming by date, then completed newest first", () => {
    const hera = player("hera");
    const history = seedAppearances(hera);
    const sorted = [...history].sort(compareAppearances);
    expect(sorted.map((a) => a.tournament.slug)).toEqual([
      "king-of-europe-2027",
      "the-garrison-2026",
    ]);
  });
});

describe("inferTournamentPlacement", () => {
  it("detects Hera's The Garrison 2026 title", () => {
    const placement = inferTournamentPlacement(tournamentOf(GARRISON), player("hera"));
    expect(placement).toEqual({ rank: 1, label: "1st", medal: "gold" });
  });

  it("detects a runner-up finish", () => {
    expect(inferTournamentPlacement(tournamentOf(GARRISON), player("sebastian"))).toEqual({
      rank: 2,
      label: "2nd",
      medal: "silver",
    });
    const finalist = buildKnockout({ slug: "finalist", path: ["W", "W", "W", "L"] });
    expect(inferTournamentPlacement(finalist.tournament, { name: "Tester" })).toEqual({
      rank: 2,
      label: "2nd",
      medal: "silver",
    });
  });

  it("detects semifinalist and quarterfinalist bands in a 16-player bracket", () => {
    const semifinalist = buildKnockout({ slug: "semifinalist", path: ["W", "W", "L"] });
    expect(inferTournamentPlacement(semifinalist.tournament, { name: "Tester" })).toEqual({
      rank: 3,
      label: "3rd–4th",
      medal: "bronze",
    });
    const quarterfinalist = buildKnockout({ slug: "quarterfinalist", path: ["W", "L"] });
    expect(inferTournamentPlacement(quarterfinalist.tournament, { name: "Tester" })).toEqual({
      rank: 5,
      label: "5th–8th",
      medal: null,
    });
    const opener = buildKnockout({ slug: "opener", path: ["L"] });
    expect(inferTournamentPlacement(opener.tournament, { name: "Tester" })?.label).toBe("9th–16th");
  });

  it("clamps bands to the recorded field for double-elimination brackets", () => {
    const classic = inferTournamentPlacement(tournamentOf(KUNG_FU), player("classic"));
    expect(classic?.label).toBe("5th–8th");
    const byuN = inferTournamentPlacement(tournamentOf(KUNG_FU), player("byun"));
    expect(byuN?.label).toBe("3rd–4th");
    expect(inferTournamentPlacement(tournamentOf(KUNG_FU), player("solar"))).toEqual({
      rank: 1,
      label: "1st",
      medal: "gold",
    });
    expect(inferTournamentPlacement(tournamentOf(KUNG_FU), player("hero"))).toEqual({
      rank: 2,
      label: "2nd",
      medal: "silver",
    });
  });

  it("returns null for upcoming, live, incomplete, or winless brackets", () => {
    expect(inferTournamentPlacement(tournamentOf(KOE), player("hera"))).toBeNull();
    expect(inferTournamentPlacement(tournamentOf(PGL), player("team-spirit"))).toBeNull();
    const stillRunning = buildKnockout({ slug: "still-running", path: ["W"] });
    expect(inferTournamentPlacement(stillRunning.tournament, { name: "Tester" })).toBeNull();
    const noShows = buildKnockout({ slug: "no-shows", path: [] });
    expect(inferTournamentPlacement(noShows.tournament, { name: "Tester" })).toBeNull();
    expect(inferTournamentPlacement(tournamentOf(GARRISON), player("liereyy"))).toBeNull();
  });
});

describe("inferPrizeEarnedUsd", () => {
  it("matches exact placements and en-dash / hyphen ranges", () => {
    expect(inferPrizeEarnedUsd("1st", GARRISON_PRIZES)).toBe(14000);
    expect(inferPrizeEarnedUsd("2nd", GARRISON_PRIZES)).toBe(10000);
    expect(inferPrizeEarnedUsd("3rd", GARRISON_PRIZES)).toBe(7500);
    expect(inferPrizeEarnedUsd("3rd–4th", KOE_PRIZES)).toBe(600);
    expect(inferPrizeEarnedUsd("3rd-4th", KOE_PRIZES)).toBe(600);
    expect(inferPrizeEarnedUsd("4th", KOE_PRIZES)).toBe(600);
    expect(inferPrizeEarnedUsd("9th–16th", KOE_PRIZES)).toBe(100);
    expect(inferPrizeEarnedUsd("5th–6th", GARRISON_PRIZES)).toBe(3500);
  });

  it("returns zero when no single row covers the placement", () => {
    expect(inferPrizeEarnedUsd("5th–8th", GARRISON_PRIZES)).toBe(0);
    expect(inferPrizeEarnedUsd("17th", GARRISON_PRIZES)).toBe(0);
    expect(inferPrizeEarnedUsd("Champion", GARRISON_PRIZES)).toBe(0);
    expect(inferPrizeEarnedUsd("1st", [])).toBe(0);
    expect(inferPrizeEarnedUsd(null, GARRISON_PRIZES)).toBe(0);
    expect(inferPrizeEarnedUsd("1st", undefined)).toBe(0);
  });
});

describe("computePlayerProfileStats", () => {
  it("summarises Hera: Garrison title, prize earned, and the King of Europe R16 against DauT", () => {
    const hera = player("hera");
    const stats = computePlayerProfileStats(hera, seedAppearances(hera), ALL_PLAYERS);

    expect(stats.tournamentCount).toBe(2);
    expect([stats.liveCount, stats.upcomingCount, stats.completedCount]).toEqual([0, 1, 1]);
    expect(stats.status).toBe("upcoming");
    expect([stats.sTierCount, stats.lanCount]).toEqual([0, 1]);

    const garrison = stats.results.find((r) => r.slug === "the-garrison-2026")!;
    expect(garrison.placement).toEqual({ rank: 1, label: "1st", medal: "gold" });
    expect(garrison.prizeEarnedUsd).toBe(14000);
    expect([garrison.wins, garrison.losses]).toEqual([1, 0]);
    expect(garrison.isLan).toBe(true);
    expect(garrison.tier).toBe("A");

    const koe = stats.results.find((r) => r.slug === "king-of-europe-2027")!;
    expect(koe.placement).toBeNull();
    expect(koe.prizeEarnedUsd).toBe(0);
    expect(koe.seed).toBe("W1");
    expect(koe.confirmed).toBe(true);

    expect(stats.nextMatch).not.toBeNull();
    expect(stats.nextMatch?.isLive).toBe(false);
    expect(stats.nextMatch?.tournamentSlug).toBe("king-of-europe-2027");
    expect(stats.nextMatch?.tournamentTier).toBe("A");
    expect(stats.nextMatch?.match.opponent).toBe("DauT");
    expect(stats.nextMatch?.match.opponentCountry).toBe("RS");
    expect(stats.nextMatch?.match.opponentSlug).toBe("daut");
    expect(stats.nextMatch?.match.bestOf).toBe(3);
    expect(stats.nextMatch?.match.scheduledAt).toBe("2027-01-08T17:15:00Z");
    expect(stats.nextMatch?.match.roundTitle).toBe("Round of 16");

    expect([stats.seriesWins, stats.seriesLosses, stats.seriesWinRate]).toEqual([1, 0, 100]);
    expect([stats.gameWins, stats.gameLosses, stats.gameWinRate]).toEqual([5, 4, 55.6]);
    expect([stats.titles, stats.podiums]).toEqual([1, 1]);
    expect(stats.bestFinish).toEqual({ rank: 1, label: "1st", medal: "gold" });
    expect(stats.prizeEarnedUsd).toBe(14000);
    expect(stats.prizePoolCompetedUsd).toBe(55800);

    expect(stats.recentForm).toHaveLength(1);
    expect(stats.recentForm[0]).toMatchObject({
      outcome: "win",
      opponent: "Sebastian",
      opponentCountry: "UY",
      opponentSlug: "sebastian",
      playerScore: 5,
      opponentScore: 4,
      tournamentSlug: "the-garrison-2026",
    });

    expect(stats.headToHead).toHaveLength(1);
    expect(stats.headToHead[0]).toMatchObject({
      opponent: "Sebastian",
      opponentSlug: "sebastian",
      seriesWins: 1,
      seriesLosses: 0,
      gameWins: 5,
      gameLosses: 4,
    });

    expect(stats.roster.kind).toBe("teammates");
    expect(stats.roster.label).toBe("Team Vitality");
    expect(stats.roster.players.map((member) => member.slug)).toEqual([
      "hearttt",
      "liereyy",
      "maru",
      "solar",
    ]);
    expect(stats.roster.players[0]?.country).toBe("PE");
    expect(stats.roster.players.slice(0, 2).every((member) => member.game === "aoe2")).toBe(true);

    expect(stats.matches.map((match) => match.id)).toEqual([
      "king-of-europe-2027:R16-8",
      "the-garrison-2026:GF-1",
    ]);
  });

  it("records Sebastian's runner-up finish and reverse head-to-head", () => {
    const sebastian = player("sebastian");
    const stats = computePlayerProfileStats(sebastian, seedAppearances(sebastian), ALL_PLAYERS);
    const garrison = stats.results.find((r) => r.slug === "the-garrison-2026")!;
    expect(garrison.placement).toEqual({ rank: 2, label: "2nd", medal: "silver" });
    expect(garrison.prizeEarnedUsd).toBe(10000);
    expect([stats.titles, stats.podiums]).toEqual([0, 1]);
    expect(stats.bestFinish?.label).toBe("2nd");
    expect(stats.headToHead[0]).toMatchObject({
      opponent: "Hera",
      seriesWins: 0,
      seriesLosses: 1,
      gameWins: 4,
      gameLosses: 5,
    });
    expect(stats.nextMatch?.match).toMatchObject({
      opponent: "Sitaux",
      opponentCountry: "FR",
      opponentSlug: "sitaux",
      scheduledAt: "2027-01-08T15:30:00Z",
    });
  });

  it("aggregates Solar's Kung Fu Cup run with null opponent scores handled", () => {
    const solar = player("solar");
    const stats = computePlayerProfileStats(solar, seedAppearances(solar), ALL_PLAYERS);
    const kungFu = stats.results.find((r) => r.slug === "kung-fu-cup-2026-grand-finals")!;
    expect(kungFu.placement).toEqual({ rank: 1, label: "1st", medal: "gold" });
    expect(kungFu.prizeEarnedUsd).toBe(1801);
    expect([kungFu.wins, kungFu.losses]).toEqual([3, 0]);
    expect(kungFu.matches.map((match) => match.opponentSlug)).toEqual(["classic", "byun", "hero"]);
    expect(stats.titles).toBeGreaterThanOrEqual(1);
    expect(stats.headToHead.find((entry) => entry.opponent === "ByuN")).toMatchObject({
      seriesWins: 1,
      gameWins: 3,
      gameLosses: 1,
    });
    // Same-game teammates come first even when the roster spans titles.
    expect(stats.roster.players.map((member) => member.slug)).toEqual([
      "maru",
      "hearttt",
      "hera",
      "liereyy",
    ]);
  });

  it("resolves Liereyy's King of Europe opener against Nicov", () => {
    const liereyy = player("liereyy");
    const stats = computePlayerProfileStats(liereyy, seedAppearances(liereyy), ALL_PLAYERS);
    expect(stats.nextMatch?.match).toMatchObject({
      id: "king-of-europe-2027:R16-1",
      opponent: "Nicov",
      opponentCountry: "AR",
      opponentSlug: "nicov",
      bestOf: 3,
      roundTitle: "Round of 16",
    });
    expect(stats.status).toBe("upcoming");
  });

  it("flags team entries as live when their tournament is running", () => {
    const spirit = player("team-spirit");
    const stats = computePlayerProfileStats(spirit, seedAppearances(spirit), ALL_PLAYERS);
    expect(stats.status).toBe("live");
    expect(stats.liveCount).toBe(1);
    expect(stats.nextMatch).toMatchObject({
      isLive: false,
      tournamentSlug: "pgl-major-singapore-2026",
      tournamentStatus: "live",
      tournamentTier: "S",
      isLan: true,
      match: { opponent: "FURIA", opponentCountry: "BR", opponentSlug: "furia", status: "pending" },
    });
    expect(stats.roster.kind).toBe("peers");
    expect(stats.roster.players.every((member) => member.game === "cs2")).toBe(true);
  });

  it("prefers a live match over a scheduled one for the spotlight", () => {
    const hera = player("hera");
    const liveMatch: BracketMatch = {
      id: "LIVE-1",
      roundId: "group",
      order: 0,
      bestOf: 3,
      status: "live",
      entrantA: { label: "Hera", country: "CA", score: 1 },
      entrantB: { label: "Mr_Yo", country: "CN", score: 1 },
    };
    const liveAppearance: PlayerTournamentAppearance = {
      tournament: {
        ...tournamentOf(GARRISON),
        slug: "live-cup",
        name: "Live Cup",
        status: "live",
        bracket: [{ id: "group", title: "Group Stage", bestOf: 3, matches: [liveMatch] }],
      },
      confirmed: true,
      matches: [liveMatch],
    };
    const stats = computePlayerProfileStats(hera, [liveAppearance, ...seedAppearances(hera)], ALL_PLAYERS);
    expect(stats.status).toBe("live");
    expect(stats.nextMatch).toMatchObject({
      isLive: true,
      tournamentSlug: "live-cup",
      match: { opponent: "Mr_Yo", opponentSlug: "mr-yo", status: "live", playerScore: 1, opponentScore: 1 },
    });
    expect(stats.matches[0]?.id).toBe("live-cup:LIVE-1");
  });

  it("aggregates head-to-head series and games across tournaments", () => {
    const tester: PlayerRecord = {
      slug: "tester",
      name: "Tester",
      game: "aoe2",
      country: "CA",
      countryName: "Canada",
      region: "The World",
      bio: "Synthetic player used by the player-stats test suite.",
      achievements: [],
      links: {},
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const rival: PlayerRecord = { ...tester, slug: "rival", name: "Rival", country: "DE", countryName: "Germany" };
    const match = (
      id: string,
      date: string,
      playerScore: number,
      rivalScore: number
    ): BracketMatch => ({
      id,
      roundId: "final",
      order: 0,
      bestOf: 5,
      scheduledAt: date,
      status: "completed",
      entrantA: { label: "Tester", country: "CA", score: playerScore, winner: playerScore > rivalScore },
      entrantB: { label: "Rival", country: "DE", score: rivalScore, winner: rivalScore > playerScore },
    });
    const appearance = (slug: string, name: string, date: string, matches: BracketMatch[]): PlayerTournamentAppearance => ({
      tournament: {
        ...tournamentOf(GARRISON),
        slug,
        name,
        startDate: date,
        endDate: date,
        prizeDistribution: [],
        bracket: [{ id: "final", title: "Grand Final", bestOf: 5, matches }],
      },
      confirmed: true,
      matches,
    });
    const stats = computePlayerProfileStats(
      tester,
      [
        appearance("cup-a", "Cup A", "2026-03-01", [match("A-1", "2026-03-01T12:00:00Z", 3, 1)]),
        appearance("cup-b", "Cup B", "2026-04-01", [
          match("B-1", "2026-04-01T12:00:00Z", 3, 2),
          match("B-2", "2026-04-02T12:00:00Z", 1, 3),
        ]),
      ],
      [tester, rival]
    );
    expect(stats.headToHead).toHaveLength(1);
    expect(stats.headToHead[0]).toEqual({
      opponent: "Rival",
      opponentCountry: "DE",
      opponentSlug: "rival",
      seriesWins: 2,
      seriesLosses: 1,
      gameWins: 7,
      gameLosses: 6,
      lastPlayedAt: "2026-04-02T12:00:00Z",
    });
    expect([stats.seriesWins, stats.seriesLosses, stats.seriesWinRate]).toEqual([2, 1, 66.7]);
    expect([stats.gameWins, stats.gameLosses]).toEqual([7, 6]);
    expect(stats.recentForm.map((item) => item.outcome)).toEqual(["loss", "win", "win"]);
    expect(stats.titles).toBe(1);
  });

  it("returns an empty but usable profile for players without history", () => {
    const mbl = player("mbl");
    const stats = computePlayerProfileStats(mbl, [], ALL_PLAYERS);
    expect(stats.tournamentCount).toBe(0);
    expect(stats.status).toBe("active");
    expect([stats.seriesWins, stats.seriesLosses, stats.seriesWinRate]).toEqual([0, 0, null]);
    expect([stats.gameWins, stats.gameLosses, stats.gameWinRate]).toEqual([0, 0, null]);
    expect([stats.titles, stats.podiums, stats.bestFinish]).toEqual([0, 0, null]);
    expect([stats.prizeEarnedUsd, stats.prizePoolCompetedUsd]).toEqual([0, 0]);
    expect(stats.results).toEqual([]);
    expect(stats.matches).toEqual([]);
    expect(stats.recentForm).toEqual([]);
    expect(stats.headToHead).toEqual([]);
    expect(stats.nextMatch).toBeNull();
    expect(stats.roster.kind).toBe("peers");
    expect(stats.roster.players.length).toBeGreaterThan(0);
    expect(stats.roster.players.every((member) => member.game === "aoe2")).toBe(true);
    expect(stats.roster.players.some((member) => member.slug === "theviper")).toBe(true);
    expect(stats.roster.players[0]?.country).toBe("NO");
  });
});
