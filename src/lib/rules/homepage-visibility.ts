import { GAMES } from "@/lib/games";
import type {
  GameSlug,
  Tier,
  TournamentStatus,
  VisibilityEvaluation,
} from "@/lib/types";

export interface VisibilityInput {
  game: GameSlug;
  tier: Tier;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
}

export function evaluateHomepageVisibility(
  input: VisibilityInput,
  now: Date = new Date()
): VisibilityEvaluation {
  const game = GAMES[input.game];
  const windowDaysForTier = game.homepageWindowDays[input.tier];
  const startMs = Date.parse(input.startDate);
  const daysUntilStart = Number.isNaN(startMs)
    ? 0
    : Math.ceil((startMs - now.getTime()) / (1000 * 60 * 60 * 24));

  if (input.status === "live") {
    return {
      placement: "hero",
      visibleOnHomepage: true,
      daysUntilStart: 0,
      windowDaysForTier,
      reason: "Live events always appear in the homepage spotlight.",
      nextTransitionAt: input.endDate,
      ruleRef: "/rules#homepage-visibility",
    };
  }

  if (input.status === "upcoming" && daysUntilStart <= windowDaysForTier) {
    const placement = input.tier === "S" && daysUntilStart <= 45 ? "hero" : "upcoming-feed";
    return {
      placement,
      visibleOnHomepage: true,
      daysUntilStart,
      windowDaysForTier,
      reason: `${input.tier}-Tier ${game.shortName} events enter the homepage ${windowDaysForTier} days before start (${daysUntilStart}d away).`,
      nextTransitionAt: input.startDate,
      ruleRef: "/rules#homepage-visibility",
    };
  }

  return {
    placement: "calendar-only",
    visibleOnHomepage: false,
    daysUntilStart,
    windowDaysForTier,
    reason: `Published in the full calendar. Enters homepage ${windowDaysForTier} days before start for ${input.tier}-Tier events.`,
    nextTransitionAt: null,
    ruleRef: "/rules#homepage-visibility",
  };
}
