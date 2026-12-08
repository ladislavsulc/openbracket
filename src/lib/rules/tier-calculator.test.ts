import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { GAMES, GAME_LIST } from "@/lib/games";
import {
  FIELD_STRENGTH_FULL_TOP_RANKED_COUNT,
  FORMAT_DEPTH_BONUS,
  LAN_BONUS_POINTS,
  PRIZE_BENCHMARK_POINTS,
  QUALIFICATION_MODEL_BASE_POINTS,
  TIER_CRITERION_MAX_POINTS,
  TIER_FORMULA_VERSION,
  TIER_SCORE_THRESHOLDS,
  VERIFIED_ORGANIZER_BONUS_POINTS,
  calculateTier,
  tierBandLabel,
  tierForScore,
  type TierInput,
} from "@/lib/rules/tier-calculator";
import { TOURNAMENT_FORMATS } from "@/lib/types";
import type {
  GameSlug,
  QualificationModel,
  Tier,
  TierEvaluation,
  TournamentFormat,
} from "@/lib/types";

const GAME_SLUGS: readonly GameSlug[] = [
  "aoe2",
  "sc2",
  "cs2",
  "dota2",
  "valorant",
];
const FORMATS: readonly TournamentFormat[] = [
  "single-elimination",
  "round-robin",
  "double-elimination",
  "groups-playoffs",
  "swiss-playoffs",
];
const QUALIFICATION_MODELS: readonly QualificationModel[] = [
  "open-qualifier",
  "mixed",
  "invitational",
];

const baseInput = (overrides: Partial<TierInput> = {}): TierInput => ({
  game: "aoe2",
  prizePoolUsd: 0,
  participantCount: 4,
  topRankedCount: 0,
  format: "single-elimination",
  qualificationModel: "invitational",
  isLan: false,
  verifiedOrganizer: false,
  ...overrides,
});

const seedInput = (slug: string): TierInput => {
  const tournament = SEED_TOURNAMENTS.find((item) => item.slug === slug);
  if (!tournament) throw new Error(`Unknown seed tournament ${slug}`);
  return {
    game: tournament.game,
    prizePoolUsd: tournament.prizePoolUsd,
    participantCount: tournament.participantCount,
    topRankedCount: tournament.topRankedCount,
    format: tournament.format,
    qualificationModel: tournament.qualificationModel,
    isLan: tournament.isLan,
    verifiedOrganizer: tournament.verifiedOrganizer,
  };
};

const criterion = (evaluation: TierEvaluation, id: string) =>
  evaluation.criteria.find((item) => item.id === id)!;

const communityCup = (game: GameSlug): TierInput => ({
  game,
  prizePoolUsd: 500,
  participantCount: 8,
  topRankedCount: 2,
  format: "single-elimination",
  qualificationModel: "open-qualifier",
  isLan: false,
  verifiedOrganizer: false,
});

const flagshipEvent = (game: GameSlug): TierInput => ({
  game,
  prizePoolUsd: GAMES[game].prizeBenchmarksUsd.S * 2,
  participantCount: 32,
  topRankedCount: 16,
  format: "groups-playoffs",
  qualificationModel: "open-qualifier",
  isLan: true,
  verifiedOrganizer: true,
});

describe("published constants", () => {
  it("pins the formula version and tier thresholds", () => {
    expect(TIER_FORMULA_VERSION).toBe("2026.1");
    expect(TIER_SCORE_THRESHOLDS).toEqual({
      S: 80,
      A: 60,
      B: 40,
      C: 20,
      Community: 0,
    });
    expect(Object.values(TIER_CRITERION_MAX_POINTS).reduce((a, b) => a + b, 0)).toBe(100);
    expect(QUALIFICATION_MODEL_BASE_POINTS).toEqual({
      "open-qualifier": 15,
      mixed: 12,
      invitational: 9,
    });
    expect(LAN_BONUS_POINTS).toBe(3);
    expect(VERIFIED_ORGANIZER_BONUS_POINTS).toBe(2);
  });

  it("labels tier bands from the thresholds", () => {
    expect(tierBandLabel("S")).toBe("80–100");
    expect(tierBandLabel("A")).toBe("60–79.9");
    expect(tierBandLabel("B")).toBe("40–59.9");
    expect(tierBandLabel("C")).toBe("20–39.9");
    expect(tierBandLabel("Community")).toBe("0–19.9");
  });
});

describe("tier boundaries", () => {
  it.each([
    [100, "S"],
    [80, "S"],
    [79.9, "A"],
    [60, "A"],
    [59.9, "B"],
    [40, "B"],
    [39.9, "C"],
    [20, "C"],
    [19.9, "Community"],
    [0, "Community"],
  ] as const)("maps %s to %s", (score, tier) => {
    expect(tierForScore(score)).toBe(tier);
  });
});

describe("evaluation shape", () => {
  it("returns five criteria whose scores add up to the total and respect their caps", () => {
    for (const game of GAME_SLUGS) {
      const evaluation = calculateTier(flagshipEvent(game));
      expect(evaluation.criteria.map((item) => item.id)).toEqual([
        "prize-pool",
        "field-strength",
        "format-openness",
        "event-scale",
        "production-trust",
      ]);
      for (const item of evaluation.criteria) {
        expect(item.score).toBeGreaterThanOrEqual(0);
        expect(item.score).toBeLessThanOrEqual(item.maxScore);
        expect(item.maxScore).toBe(TIER_CRITERION_MAX_POINTS[item.id as keyof typeof TIER_CRITERION_MAX_POINTS]);
        expect(item.detail.length).toBeGreaterThan(10);
      }
      expect(
        evaluation.criteria.reduce((sum, item) => sum + item.score, 0)
      ).toBeCloseTo(evaluation.totalScore, 5);
      expect(evaluation.maxScore).toBe(100);
      expect(evaluation.thresholds).toBe(TIER_SCORE_THRESHOLDS);
      expect(evaluation.formulaVersion).toBe(TIER_FORMULA_VERSION);
      expect(evaluation.rationale).toContain(`v${TIER_FORMULA_VERSION}`);
      expect(evaluation.rationale).toContain(evaluation.tier);
    }
  });

  it("is deterministic and has at most one decimal place", () => {
    const input = flagshipEvent("aoe2");
    expect(calculateTier(input)).toEqual(calculateTier(input));
    const evaluation = calculateTier(input);
    expect(evaluation.totalScore).toBe(Math.round(evaluation.totalScore * 10) / 10);
  });

  it("never exceeds 100 points even for absurd inputs", () => {
    const evaluation = calculateTier(
      baseInput({
        prizePoolUsd: 10_000_000,
        participantCount: 512,
        topRankedCount: 64,
        format: "swiss-playoffs",
        qualificationModel: "open-qualifier",
        isLan: true,
        verifiedOrganizer: true,
      })
    );
    expect(evaluation.totalScore).toBe(100);
    expect(evaluation.tier).toBe("S");
  });
});

describe("prize pool (0–45, game-normalized)", () => {
  it("awards the published anchor points for reaching each benchmark in every game", () => {
    for (const game of GAME_SLUGS) {
      for (const benchmark of ["C", "B", "A", "S"] as const) {
        const evaluation = calculateTier(
          baseInput({ game, prizePoolUsd: GAMES[game].prizeBenchmarksUsd[benchmark] })
        );
        expect(criterion(evaluation, "prize-pool").score).toBe(
          PRIZE_BENCHMARK_POINTS[benchmark]
        );
      }
    }
  });

  it("gives zero points for no prize pool and caps at 45 above the S benchmark", () => {
    expect(criterion(calculateTier(baseInput()), "prize-pool").score).toBe(0);
    expect(
      criterion(
        calculateTier(baseInput({ prizePoolUsd: GAMES.aoe2.prizeBenchmarksUsd.S * 50 })),
        "prize-pool"
      ).score
    ).toBe(45);
  });

  it("interpolates on a log scale between benchmarks", () => {
    const evaluation = calculateTier(baseInput({ prizePoolUsd: 5800 }));
    expect(criterion(evaluation, "prize-pool").score).toBeCloseTo(34.4, 1);
    expect(criterion(evaluation, "prize-pool").detail).toContain("AoE2 A (US$4,000)");
    expect(criterion(evaluation, "prize-pool").detail).toContain("log interpolation");
  });

  it("scales linearly below the C benchmark", () => {
    const evaluation = calculateTier(baseInput({ prizePoolUsd: 125 }));
    expect(criterion(evaluation, "prize-pool").score).toBeCloseTo(4.5, 1);
    expect(criterion(evaluation, "prize-pool").detail).toContain("below the AoE2 C benchmark");
  });

  it("increases monotonically across the whole ladder", () => {
    const { prizeBenchmarksUsd: b } = GAMES.aoe2;
    const steps = [0, 100, b.C, 500, b.B, 2000, b.A, 5800, 10_000, b.S, 100_000];
    const scores = steps.map(
      (prizePoolUsd) => criterion(calculateTier(baseInput({ prizePoolUsd })), "prize-pool").score
    );
    for (let index = 1; index < scores.length; index += 1) {
      expect(scores[index]).toBeGreaterThanOrEqual(scores[index - 1]);
    }
  });

  it("normalizes the same US$5,800 against each game's economy", () => {
    const scores = Object.fromEntries(
      GAME_SLUGS.map((game) => [
        game,
        criterion(calculateTier(baseInput({ game, prizePoolUsd: 5800 })), "prize-pool").score,
      ])
    );
    expect(scores.aoe2).toBeCloseTo(34.4, 1);
    expect(scores.sc2).toBeCloseTo(23.7, 1);
    expect(scores.cs2).toBeCloseTo(15.0, 1);
    expect(scores.dota2).toBeCloseTo(15.0, 1);
    expect(scores.valorant).toBeCloseTo(16.6, 1);
  });

  it("scores an event at the A benchmark identically in every game", () => {
    const totals = GAME_SLUGS.map((game) =>
      calculateTier(
        baseInput({
          game,
          prizePoolUsd: GAMES[game].prizeBenchmarksUsd.A,
          participantCount: 16,
          topRankedCount: 8,
        })
      ).totalScore
    );
    expect(new Set(totals).size).toBe(1);
    expect(totals[0]).toBeCloseTo(57.8, 1);
  });
});

describe("field strength (0–25)", () => {
  it.each([
    [0, 0],
    [4, 6.3],
    [8, 12.5],
    [15, 23.4],
    [16, 25],
    [32, 25],
    [64, 25],
  ] as const)("scores %i top-ranked entrants as %s", (topRankedCount, expected) => {
    const evaluation = calculateTier(baseInput({ topRankedCount }));
    expect(criterion(evaluation, "field-strength").score).toBeCloseTo(expected, 1);
  });

  it("saturates at the published full-strength count", () => {
    expect(FIELD_STRENGTH_FULL_TOP_RANKED_COUNT).toBe(16);
    const evaluation = calculateTier(
      baseInput({ participantCount: 16, topRankedCount: 15 })
    );
    expect(criterion(evaluation, "field-strength").detail).toContain("94% of the field");
  });
});

describe("format & competitive depth (0–15)", () => {
  it("gives open qualifiers the full 15 regardless of bracket depth", () => {
    for (const format of FORMATS) {
      const evaluation = calculateTier(
        baseInput({ format, qualificationModel: "open-qualifier" })
      );
      expect(criterion(evaluation, "format-openness").score).toBe(15);
    }
  });

  it("adds the published depth bonus to invitationals and mixed events", () => {
    const expected: Record<TournamentFormat, { invitational: number; mixed: number }> = {
      "single-elimination": { invitational: 9, mixed: 12 },
      "round-robin": { invitational: 10, mixed: 13 },
      "double-elimination": { invitational: 11, mixed: 14 },
      "groups-playoffs": { invitational: 12, mixed: 15 },
      "swiss-playoffs": { invitational: 12, mixed: 15 },
    };
    for (const format of FORMATS) {
      expect(
        criterion(
          calculateTier(baseInput({ format, qualificationModel: "invitational" })),
          "format-openness"
        ).score
      ).toBe(expected[format].invitational);
      expect(
        criterion(
          calculateTier(baseInput({ format, qualificationModel: "mixed" })),
          "format-openness"
        ).score
      ).toBe(expected[format].mixed);
      expect(FORMAT_DEPTH_BONUS[format]).toBeLessThanOrEqual(3);
    }
  });

  it("documents the cap when an open qualifier's depth would exceed 15", () => {
    const evaluation = calculateTier(
      baseInput({ format: "groups-playoffs", qualificationModel: "open-qualifier" })
    );
    expect(criterion(evaluation, "format-openness").score).toBe(15);
    expect(criterion(evaluation, "format-openness").detail).toContain("= 18 → capped at 15");
  });
});

describe("bracket scale (0–10)", () => {
  it.each([
    [2, 0],
    [4, 0],
    [8, 1.4],
    [16, 4.3],
    [24, 7.1],
    [32, 10],
    [512, 10],
  ] as const)("scores %i participants as %s", (participantCount, expected) => {
    const evaluation = calculateTier(baseInput({ participantCount }));
    expect(criterion(evaluation, "event-scale").score).toBeCloseTo(expected, 1);
  });
});

describe("production & verification (0–5)", () => {
  it.each([
    [false, false, 0],
    [true, false, 3],
    [false, true, 2],
    [true, true, 5],
  ] as const)("LAN=%s verified=%s → %s", (isLan, verifiedOrganizer, expected) => {
    const evaluation = calculateTier(baseInput({ isLan, verifiedOrganizer }));
    expect(criterion(evaluation, "production-trust").score).toBe(expected);
  });
});

describe("published scenarios", () => {
  it("scores King of Europe 2027 as a clear A-Tier (70–79)", () => {
    const evaluation = calculateTier(seedInput("king-of-europe-2027"));
    expect(evaluation.tier).toBe("A");
    expect(evaluation.totalScore).toBeGreaterThanOrEqual(70);
    expect(evaluation.totalScore).toBeLessThan(80);
    expect(evaluation.totalScore).toBeCloseTo(73.1, 1);
    expect(criterion(evaluation, "prize-pool").score).toBeCloseTo(34.4, 1);
    expect(criterion(evaluation, "field-strength").score).toBeCloseTo(23.4, 1);
    expect(criterion(evaluation, "format-openness").score).toBe(9);
  });

  it("scores T90 Titans League 6: Platinum League (AoE2) as S-Tier", () => {
    const evaluation = calculateTier(seedInput("t90-titans-league-6-platinum"));
    expect(evaluation.tier).toBe("S");
    expect(evaluation.totalScore).toBeGreaterThanOrEqual(80);
  });

  it("scores DreamLeague Season 30 (Dota 2) as S-Tier", () => {
    const evaluation = calculateTier(seedInput("dreamleague-season-30"));
    expect(evaluation.tier).toBe("S");
    expect(evaluation.totalScore).toBeGreaterThanOrEqual(80);
  });

  it("scores PGL Major Singapore 2026 (CS2) as S-Tier", () => {
    const evaluation = calculateTier(seedInput("pgl-major-singapore-2026"));
    expect(evaluation.tier).toBe("S");
    expect(evaluation.totalScore).toBeGreaterThanOrEqual(80);
  });

  it("evaluates a US$500 community cup as C-Tier or Community in every game", () => {
    for (const game of GAME_SLUGS) {
      const evaluation = calculateTier(communityCup(game));
      expect(["C", "Community"]).toContain(evaluation.tier);
    }
    expect(calculateTier(communityCup("aoe2")).tier).toBe("C");
    expect(calculateTier(communityCup("aoe2")).totalScore).toBeCloseTo(33, 0);
  });

  it("evaluates a tiny cup with no prize pool as Community", () => {
    const evaluation = calculateTier(
      baseInput({ participantCount: 4, qualificationModel: "open-qualifier" })
    );
    expect(evaluation.tier).toBe("Community");
  });

  it("reaches 100 points for a flagship event in every game", () => {
    for (const game of GAME_SLUGS) {
      const evaluation = calculateTier(flagshipEvent(game));
      expect(evaluation.tier).toBe("S");
      expect(evaluation.totalScore).toBe(100);
    }
  });

  it("does not punish a compact single-elimination invitational stacked with top players", () => {
    const compact = calculateTier(
      baseInput({ prizePoolUsd: 5800, participantCount: 16, topRankedCount: 15, verifiedOrganizer: true })
    );
    const deepButWeak = calculateTier(
      baseInput({
        prizePoolUsd: 5800,
        participantCount: 32,
        topRankedCount: 4,
        format: "groups-playoffs",
        qualificationModel: "mixed",
        verifiedOrganizer: true,
      })
    );
    expect(compact.tier).toBe("A");
    expect(deepButWeak.tier).toBe("A");
    expect(compact.totalScore).toBeGreaterThan(deepButWeak.totalScore);
  });

  it("rewards more prize pool, stronger fields, and verified LAN production monotonically", () => {
    const low = calculateTier(baseInput({ prizePoolUsd: 1000 })).totalScore;
    const high = calculateTier(baseInput({ prizePoolUsd: 5000 })).totalScore;
    expect(high).toBeGreaterThan(low);

    const weakField = calculateTier(baseInput({ topRankedCount: 3 })).totalScore;
    const strongField = calculateTier(baseInput({ topRankedCount: 12 })).totalScore;
    expect(strongField).toBeGreaterThan(weakField);

    const online = calculateTier(baseInput()).totalScore;
    const lanVerified = calculateTier(baseInput({ isLan: true, verifiedOrganizer: true })).totalScore;
    expect(lanVerified - online).toBe(5);
  });

  it("handles every format × qualification model combination with open ≥ mixed ≥ invitational", () => {
    for (const format of TOURNAMENT_FORMATS) {
      const totals = QUALIFICATION_MODELS.map((qualificationModel) =>
        calculateTier(baseInput({ format, qualificationModel, prizePoolUsd: 5800, participantCount: 16 }))
      );
      for (const evaluation of totals) {
        expect(["S", "A", "B", "C", "Community"]).toContain(evaluation.tier);
        expect(evaluation.criteria).toHaveLength(5);
      }
      expect(totals[0].totalScore).toBeGreaterThanOrEqual(totals[1].totalScore);
      expect(totals[1].totalScore).toBeGreaterThanOrEqual(totals[2].totalScore);
    }
  });
});
