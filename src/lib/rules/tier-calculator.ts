import { GAMES } from "@/lib/games";
import type { GameConfig } from "@/lib/games";
import type {
  QualificationModel,
  Tier,
  TierCriterionBreakdown,
  TierEvaluation,
  TournamentFormat,
  TournamentInput,
} from "@/lib/types";

export const TIER_FORMULA_VERSION = "2026.1";

export const TIER_SCORE_THRESHOLDS: Record<Tier, number> = {
  S: 80,
  A: 60,
  B: 40,
  C: 20,
  Community: 0,
};

export type TierInput = Pick<
  TournamentInput,
  | "game"
  | "prizePoolUsd"
  | "participantCount"
  | "topRankedCount"
  | "format"
  | "qualificationModel"
  | "isLan"
  | "verifiedOrganizer"
>;

export type TierCriterionId =
  | "prize-pool"
  | "field-strength"
  | "format-openness"
  | "event-scale"
  | "production-trust";

export type PrizeBenchmark = "C" | "B" | "A" | "S";

/** Maximum points each criterion can contribute to the 100-point total. */
export const TIER_CRITERION_MAX_POINTS: Record<TierCriterionId, number> = {
  "prize-pool": 45,
  "field-strength": 25,
  "format-openness": 15,
  "event-scale": 10,
  "production-trust": 5,
};

/**
 * Points earned for exactly reaching each published prize benchmark of a game.
 * Scores between benchmarks are interpolated on a log scale, below C linearly
 * from US$0, and above S capped at the criterion maximum.
 */
export const PRIZE_BENCHMARK_POINTS: Record<PrizeBenchmark, number> = {
  C: 9,
  B: 18,
  A: 32,
  S: 45,
};

/** Number of confirmed top-32 entrants at which Field Strength is full. */
export const FIELD_STRENGTH_FULL_TOP_RANKED_COUNT = 16;

export const QUALIFICATION_MODEL_BASE_POINTS: Record<
  QualificationModel,
  number
> = {
  "open-qualifier": 15,
  mixed: 12,
  invitational: 9,
};

/** Extra points for bracket depth, added to the qualification base (capped). */
export const FORMAT_DEPTH_BONUS: Record<TournamentFormat, number> = {
  "single-elimination": 0,
  "round-robin": 1,
  "double-elimination": 2,
  "groups-playoffs": 3,
  "swiss-playoffs": 3,
};

export const SCALE_MIN_PARTICIPANTS = 4;
export const SCALE_MAX_PARTICIPANTS = 32;

export const LAN_BONUS_POINTS = 3;
export const VERIFIED_ORGANIZER_BONUS_POINTS = 2;

const PRIZE_LADDER: readonly PrizeBenchmark[] = ["C", "B", "A", "S"];
const TIER_ORDER: readonly Tier[] = ["Community", "C", "B", "A", "S"];

/** Plain-English names for the published qualification models. */
export const QUALIFICATION_MODEL_LABEL: Record<QualificationModel, string> = {
  "open-qualifier": "Open qualifier",
  mixed: "Mixed qualifiers + invites",
  invitational: "Invitational",
};

/** Plain-English names for the published bracket formats. */
export const TOURNAMENT_FORMAT_LABEL: Record<TournamentFormat, string> = {
  "single-elimination": "Single elimination",
  "round-robin": "Round robin",
  "double-elimination": "Double elimination",
  "groups-playoffs": "Groups + playoffs",
  "swiss-playoffs": "Swiss + playoffs",
};

const FORMAT_DEPTH_LABEL: Record<TournamentFormat, string> = {
  "single-elimination": "single bracket",
  "round-robin": "full round-robin",
  "double-elimination": "upper + lower bracket",
  "groups-playoffs": "group stage + playoffs",
  "swiss-playoffs": "Swiss stage + playoffs",
};

const round1 = (value: number): number => Math.round(value * 10) / 10;
const formatAmount = (usd: number): string =>
  Math.round(usd).toLocaleString("en-US");
const formatUsd = (usd: number): string => `US$${formatAmount(usd)}`;
const formatPoints = (points: number): string => String(round1(points));

export function tierForScore(totalScore: number): Tier {
  if (totalScore >= TIER_SCORE_THRESHOLDS.S) return "S";
  if (totalScore >= TIER_SCORE_THRESHOLDS.A) return "A";
  if (totalScore >= TIER_SCORE_THRESHOLDS.B) return "B";
  if (totalScore >= TIER_SCORE_THRESHOLDS.C) return "C";
  return "Community";
}

export function tierBandLabel(tier: Tier): string {
  const nextTier = TIER_ORDER[TIER_ORDER.indexOf(tier) + 1];
  const floor = TIER_SCORE_THRESHOLDS[tier];
  if (!nextTier) return `${floor}–100`;
  return `${floor}–${round1(TIER_SCORE_THRESHOLDS[nextTier] - 0.1)}`;
}

function prizePoolCriterion(
  prizePoolUsd: number,
  game: GameConfig
): TierCriterionBreakdown {
  const maxScore = TIER_CRITERION_MAX_POINTS["prize-pool"];
  const benchmarks = game.prizeBenchmarksUsd;
  const prizePool = Math.max(0, prizePoolUsd);
  const ladder = PRIZE_LADDER.map(
    (benchmark) => `${benchmark} ${formatUsd(benchmarks[benchmark])}`
  ).join(" · ");

  if (prizePool <= 0) {
    return {
      id: "prize-pool",
      label: "Game-Normalized Prize Pool",
      score: 0,
      maxScore,
      detail: `No prize pool — ${game.shortName} ladder: ${ladder}.`,
    };
  }

  let lowerUsd = 0;
  let lowerPoints = 0;
  let lowerBenchmark: PrizeBenchmark | null = null;

  for (const benchmark of PRIZE_LADDER) {
    const upperUsd = benchmarks[benchmark];
    const upperPoints = PRIZE_BENCHMARK_POINTS[benchmark];
    if (prizePool > upperUsd) {
      lowerUsd = upperUsd;
      lowerPoints = upperPoints;
      lowerBenchmark = benchmark;
      continue;
    }

    const bandPoints = upperPoints - lowerPoints;
    if (lowerBenchmark === null) {
      const score = round1(upperPoints * (prizePool / upperUsd));
      return {
        id: "prize-pool",
        label: "Game-Normalized Prize Pool",
        score,
        maxScore,
        detail: `${formatUsd(prizePool)} is below the ${game.shortName} C benchmark (${formatUsd(upperUsd)}) — linear from US$0: ${upperPoints} × ${formatAmount(prizePool)} ÷ ${formatAmount(upperUsd)} = ${formatPoints(score)}.`,
      };
    }

    const ratio =
      Math.log(prizePool / lowerUsd) / Math.log(upperUsd / lowerUsd);
    const score = round1(lowerPoints + bandPoints * ratio);
    return {
      id: "prize-pool",
      label: "Game-Normalized Prize Pool",
      score,
      maxScore,
      detail: `${formatUsd(prizePool)} sits between the ${game.shortName} ${lowerBenchmark} (${formatUsd(lowerUsd)}) and ${benchmark} (${formatUsd(upperUsd)}) benchmarks — log interpolation: ${lowerPoints} + ${bandPoints} × ln(${formatAmount(prizePool)} ÷ ${formatAmount(lowerUsd)}) ÷ ln(${formatAmount(upperUsd)} ÷ ${formatAmount(lowerUsd)}) = ${formatPoints(score)}.`,
    };
  }

  return {
    id: "prize-pool",
    label: "Game-Normalized Prize Pool",
    score: maxScore,
    maxScore,
    detail: `${formatUsd(prizePool)} is at or above the ${game.shortName} S benchmark (${formatUsd(benchmarks.S)}) — capped at the full ${maxScore} points.`,
  };
}

function fieldStrengthCriterion(
  topRankedCount: number,
  participantCount: number
): TierCriterionBreakdown {
  const maxScore = TIER_CRITERION_MAX_POINTS["field-strength"];
  const counted = Math.min(topRankedCount, FIELD_STRENGTH_FULL_TOP_RANKED_COUNT);
  const score = round1(
    (counted / FIELD_STRENGTH_FULL_TOP_RANKED_COUNT) * maxScore
  );
  const inField = Math.min(topRankedCount, participantCount);
  const share =
    participantCount > 0 ? Math.round((inField / participantCount) * 100) : 0;

  return {
    id: "field-strength",
    label: "Top-Ranked Field Strength",
    score,
    maxScore,
    detail: `${topRankedCount} of the global top 32 confirmed in a ${participantCount}-player field (${share}% of the field) — ${maxScore} × ${counted} ÷ ${FIELD_STRENGTH_FULL_TOP_RANKED_COUNT} = ${formatPoints(score)}.`,
  };
}

function formatCriterion(
  format: TournamentFormat,
  qualificationModel: QualificationModel
): TierCriterionBreakdown {
  const maxScore = TIER_CRITERION_MAX_POINTS["format-openness"];
  const base = QUALIFICATION_MODEL_BASE_POINTS[qualificationModel];
  const depth = FORMAT_DEPTH_BONUS[format];
  const uncapped = base + depth;
  const score = Math.min(maxScore, uncapped);
  const capNote = uncapped > maxScore ? ` → capped at ${maxScore}` : "";

  return {
    id: "format-openness",
    label: "Format & Competitive Depth",
    score,
    maxScore,
    detail: `${QUALIFICATION_MODEL_LABEL[qualificationModel]} +${base} · ${FORMAT_DEPTH_LABEL[format]} +${depth} = ${uncapped}${capNote}.`,
  };
}

function bracketScaleCriterion(
  participantCount: number
): TierCriterionBreakdown {
  const maxScore = TIER_CRITERION_MAX_POINTS["event-scale"];
  const ratio = Math.min(
    1,
    Math.max(
      0,
      (participantCount - SCALE_MIN_PARTICIPANTS) /
        (SCALE_MAX_PARTICIPANTS - SCALE_MIN_PARTICIPANTS)
    )
  );
  const score = round1(ratio * maxScore);
  const detail =
    participantCount >= SCALE_MAX_PARTICIPANTS
      ? `${participantCount} participants — ${SCALE_MAX_PARTICIPANTS}+ ceiling reached, full ${maxScore} points.`
      : `${participantCount} participants — ${maxScore} × (${participantCount} − ${SCALE_MIN_PARTICIPANTS}) ÷ (${SCALE_MAX_PARTICIPANTS} − ${SCALE_MIN_PARTICIPANTS}) = ${formatPoints(score)}.`;

  return {
    id: "event-scale",
    label: "Bracket Scale",
    score,
    maxScore,
    detail,
  };
}

function productionCriterion(
  isLan: boolean,
  verifiedOrganizer: boolean
): TierCriterionBreakdown {
  const maxScore = TIER_CRITERION_MAX_POINTS["production-trust"];
  const lanPoints = isLan ? LAN_BONUS_POINTS : 0;
  const verifiedPoints = verifiedOrganizer
    ? VERIFIED_ORGANIZER_BONUS_POINTS
    : 0;
  const score = lanPoints + verifiedPoints;

  return {
    id: "production-trust",
    label: "Production & Verification",
    score,
    maxScore,
    detail: `${isLan ? `LAN +${LAN_BONUS_POINTS}` : "Online +0"} · ${verifiedOrganizer ? `Verified organizer +${VERIFIED_ORGANIZER_BONUS_POINTS}` : "Unverified organizer +0"} = ${score}.`,
  };
}

export function calculateTier(input: TierInput): TierEvaluation {
  const game = GAMES[input.game];
  const criteria: TierCriterionBreakdown[] = [
    prizePoolCriterion(input.prizePoolUsd, game),
    fieldStrengthCriterion(input.topRankedCount, input.participantCount),
    formatCriterion(input.format, input.qualificationModel),
    bracketScaleCriterion(input.participantCount),
    productionCriterion(input.isLan, input.verifiedOrganizer),
  ];
  const totalScore = round1(
    criteria.reduce((sum, criterion) => sum + criterion.score, 0)
  );
  const tier = tierForScore(totalScore);

  return {
    tier,
    totalScore,
    maxScore: 100,
    thresholds: TIER_SCORE_THRESHOLDS,
    criteria,
    rationale: `${formatPoints(totalScore)}/100 under OpenBracket formula v${TIER_FORMULA_VERSION} → ${tier}-Tier (band ${tierBandLabel(tier)}).`,
    formulaVersion: TIER_FORMULA_VERSION,
  };
}
