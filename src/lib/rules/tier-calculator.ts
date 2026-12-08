import { GAMES } from "@/lib/games";
import type { Tier, TierEvaluation, TournamentInput } from "@/lib/types";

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

export function calculateTier(input: TierInput): TierEvaluation {
  const game = GAMES[input.game];
  const prizeScore =
    input.prizePoolUsd >= game.prizeBenchmarksUsd.S
      ? 45
      : input.prizePoolUsd >= game.prizeBenchmarksUsd.A
        ? 35
        : input.prizePoolUsd >= game.prizeBenchmarksUsd.B
          ? 24
          : input.prizePoolUsd >= game.prizeBenchmarksUsd.C
            ? 14
            : 5;
  const fieldScore = Math.min(25, Math.round((input.topRankedCount / 12) * 25));
  const formatScore = input.qualificationModel === "open-qualifier" ? 15 : 10;
  const scaleScore = Math.min(10, Math.round((input.participantCount / 16) * 8));
  const trustScore = (input.isLan ? 3 : 0) + (input.verifiedOrganizer ? 2 : 0);
  const totalScore = Math.min(
    100,
    prizeScore + fieldScore + formatScore + scaleScore + trustScore
  );
  const tier: Tier =
    totalScore >= TIER_SCORE_THRESHOLDS.S
      ? "S"
      : totalScore >= TIER_SCORE_THRESHOLDS.A
        ? "A"
        : totalScore >= TIER_SCORE_THRESHOLDS.B
          ? "B"
          : totalScore >= TIER_SCORE_THRESHOLDS.C
            ? "C"
            : "Community";

  return {
    tier,
    totalScore,
    maxScore: 100,
    thresholds: TIER_SCORE_THRESHOLDS,
    criteria: [
      {
        id: "prize-pool",
        label: "Game-Normalized Prize Pool",
        score: prizeScore,
        maxScore: 45,
        detail: `US$${input.prizePoolUsd.toLocaleString("en-US")} evaluated against ${game.shortName} benchmarks.`,
      },
      {
        id: "field-strength",
        label: "Top-Ranked Field Strength",
        score: fieldScore,
        maxScore: 25,
        detail: `${input.topRankedCount} top-ranked entrants in the field.`,
      },
      {
        id: "format-openness",
        label: "Format & Openness",
        score: formatScore,
        maxScore: 15,
        detail: `${input.format} (${input.qualificationModel}).`,
      },
      {
        id: "event-scale",
        label: "Bracket Scale",
        score: scaleScore,
        maxScore: 10,
        detail: `${input.participantCount} participants.`,
      },
      {
        id: "production-trust",
        label: "LAN & Verified Organizer",
        score: trustScore,
        maxScore: 5,
        detail: `${input.isLan ? "LAN" : "Online"} · ${input.verifiedOrganizer ? "Verified organizer" : "Community organizer"}.`,
      },
    ],
    rationale: `Scored ${totalScore}/100 under OpenBracket formula v${TIER_FORMULA_VERSION} → ${tier}-Tier.`,
    formulaVersion: TIER_FORMULA_VERSION,
  };
}
