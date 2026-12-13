import { GAME_LIST, GAMES } from "../games";
import type {
  GameSlug,
  Tier,
  TournamentStatus,
  VisibilityEvaluation,
  VisibilityPlacement,
} from "@/lib/types";

export const VISIBILITY_RULE_REF = "/rules#homepage-visibility";
export const VISIBILITY_RULES_VERSION = "2026.1";

/** Completed events stay on the homepage as recent results for this many days. */
export const RECENT_RESULTS_WINDOW_DAYS = 7;

/** How many days before start an upcoming tier is promoted to the hero. */
export const HERO_LEAD_DAYS: Partial<Record<Tier, number>> = { S: 45, A: 7 };

export interface VisibilityInput {
  game: GameSlug;
  tier: Tier;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
}

export interface VisibilityRuleSummary {
  id: string;
  status: TournamentStatus;
  title: string;
  condition: string;
  placement: VisibilityPlacement;
  visibleOnHomepage: boolean;
  nextTransition: string;
  explanation: string;
}

export interface VisibilityRulesSummary {
  version: string;
  ruleRef: string;
  title: string;
  summary: string;
  recentResultsWindowDays: number;
  heroLeadDays: Partial<Record<Tier, number>>;
  rules: readonly VisibilityRuleSummary[];
  tierWindows: readonly {
    game: GameSlug;
    gameName: string;
    windows: Record<Tier, number>;
  }[];
}

export const VISIBILITY_RULES_SUMMARY: VisibilityRulesSummary = {
  version: VISIBILITY_RULES_VERSION,
  ruleRef: VISIBILITY_RULE_REF,
  title: "Homepage Visibility Engine",
  summary:
    "A tournament's homepage placement is computed from four inputs — status, tier, start date, and end date — against the lead-time windows published per game. There are no pins, no manual overrides, and no exceptions.",
  recentResultsWindowDays: RECENT_RESULTS_WINDOW_DAYS,
  heroLeadDays: HERO_LEAD_DAYS,
  rules: [
    {
      id: "live",
      status: "live",
      title: "Live events lead the homepage",
      condition: "status is live",
      placement: "hero",
      visibleOnHomepage: true,
      nextTransition: `endDate — the event then shows as a recent result for ${RECENT_RESULTS_WINDOW_DAYS} days.`,
      explanation:
        "A live tournament is the most relevant thing on the site whatever its tier or prize pool, so it always takes the hero spotlight.",
    },
    {
      id: "cancelled",
      status: "cancelled",
      title: "Cancelled events never surface",
      condition: "status is cancelled",
      placement: "calendar-only",
      visibleOnHomepage: false,
      nextTransition: "none.",
      explanation:
        "Cancelled events stay in the calendar with the cancellation visible so nobody arrives at a dead link, but they are never promoted to the homepage.",
    },
    {
      id: "completed-recent",
      status: "completed",
      title: "Fresh results stay on the homepage",
      condition: `status is completed and the event ended fewer than ${RECENT_RESULTS_WINDOW_DAYS} days ago`,
      placement: "upcoming-feed",
      visibleOnHomepage: true,
      nextTransition: `endDate + ${RECENT_RESULTS_WINDOW_DAYS} days — leaves the homepage.`,
      explanation:
        "Results are news. A finished event remains in the homepage feed for one week so fans can find brackets, VODs, and final standings.",
    },
    {
      id: "completed-archive",
      status: "completed",
      title: "Older results live in the calendar and archive",
      condition: `status is completed and the event ended ${RECENT_RESULTS_WINDOW_DAYS} or more days ago`,
      placement: "calendar-only",
      visibleOnHomepage: false,
      nextTransition: "none.",
      explanation:
        "After a week the homepage moves on; the event remains fully browsable in the calendar and on its tournament page.",
    },
    {
      id: "upcoming-in-window",
      status: "upcoming",
      title: "Upcoming events enter the homepage inside their tier window",
      condition: "status is upcoming and daysUntilStart ≤ homepageWindowDays[tier]",
      placement: "upcoming-feed",
      visibleOnHomepage: true,
      nextTransition:
        "S-Tier becomes the hero 45 days before start and A-Tier 7 days before start; otherwise startDate, when it goes live.",
      explanation:
        "Higher tiers get a longer runway: S 90 days, A 45, B 21, C 14, Community 7. Inside the window an event is listed in the upcoming feed, and S/A events are promoted to the hero once they are within their hero lead time.",
    },
    {
      id: "upcoming-outside-window",
      status: "upcoming",
      title: "Distant events wait in the calendar",
      condition:
        "status is upcoming and daysUntilStart > homepageWindowDays[tier]",
      placement: "calendar-only",
      visibleOnHomepage: false,
      nextTransition:
        "startDate − homepageWindowDays[tier] days — enters the homepage automatically.",
      explanation:
        "The homepage is for what is imminent. A confirmed event outside its window is published in the calendar together with its exact homepage entry date, so organizers know exactly when promotion begins.",
    },
  ],
  tierWindows: GAME_LIST.map((game) => ({
    game: game.slug,
    gameName: game.shortName,
    windows: game.homepageWindowDays,
  })),
};

const DAY_MS = 86_400_000;

/** Calendar day number (UTC) for a date-only string or a Date. */
export function utcCalendarDay(value: Date | string): number {
  const ms = typeof value === "string" ? Date.parse(value) : value.getTime();
  return Math.floor(ms / DAY_MS);
}

/** Adds whole days to a date-only ISO string and returns a date-only ISO string. */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  return new Date((utcCalendarDay(isoDate) + days) * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function describeDayOffset(days: number): string {
  if (days > 0) return `in ${days} ${days === 1 ? "day" : "days"}`;
  if (days === 0) return "today";
  return `${Math.abs(days)} ${days === -1 ? "day" : "days"} ago`;
}

export function evaluateHomepageVisibility(
  input: VisibilityInput,
  now: Date = process.env.OPENBRACKET_RENDER_DAY
    ? new Date(process.env.OPENBRACKET_RENDER_DAY)
    : new Date()
): VisibilityEvaluation {
  const game = GAMES[input.game];
  const windowDaysForTier = game.homepageWindowDays[input.tier];
  const today = utcCalendarDay(now);
  const daysUntilStart = utcCalendarDay(input.startDate) - today;
  const daysSinceEnd = today - utcCalendarDay(input.endDate);
  const heroLeadDays = HERO_LEAD_DAYS[input.tier] ?? null;
  const startDescription =
    daysUntilStart >= 0
      ? `Starts ${describeDayOffset(daysUntilStart)}`
      : `Start date passed ${describeDayOffset(daysUntilStart)}`;

  if (input.status === "live") {
    return {
      placement: "hero",
      visibleOnHomepage: true,
      daysUntilStart,
      windowDaysForTier,
      reason: `Live now — every live event leads the homepage hero regardless of tier, game, or prize pool. It leaves the hero when it ends on ${input.endDate}, then shows as a recent result for ${RECENT_RESULTS_WINDOW_DAYS} days.`,
      nextTransitionAt: input.endDate,
      ruleRef: VISIBILITY_RULE_REF,
    };
  }

  if (input.status === "cancelled") {
    return {
      placement: "calendar-only",
      visibleOnHomepage: false,
      daysUntilStart,
      windowDaysForTier,
      reason:
        "Cancelled — cancelled events never appear on the homepage. They stay in the calendar with the cancellation visible.",
      nextTransitionAt: null,
      ruleRef: VISIBILITY_RULE_REF,
    };
  }

  if (input.status === "completed") {
    if (daysSinceEnd < RECENT_RESULTS_WINDOW_DAYS) {
      const nextTransitionAt = addDaysToIsoDate(
        input.endDate,
        RECENT_RESULTS_WINDOW_DAYS
      );
      return {
        placement: "upcoming-feed",
        visibleOnHomepage: true,
        daysUntilStart,
        windowDaysForTier,
        reason: `Ended ${describeDayOffset(-daysSinceEnd)} — completed events stay in the homepage feed as recent results for ${RECENT_RESULTS_WINDOW_DAYS} days after their end date (${input.endDate}), until ${nextTransitionAt}.`,
        nextTransitionAt,
        ruleRef: VISIBILITY_RULE_REF,
      };
    }
    return {
      placement: "calendar-only",
      visibleOnHomepage: false,
      daysUntilStart,
      windowDaysForTier,
      reason: `Ended ${describeDayOffset(-daysSinceEnd)} — beyond the ${RECENT_RESULTS_WINDOW_DAYS}-day recent-results window, so this event lives in the calendar and on its archive page only.`,
      nextTransitionAt: null,
      ruleRef: VISIBILITY_RULE_REF,
    };
  }

  if (daysUntilStart <= windowDaysForTier) {
    const isHero = heroLeadDays !== null && daysUntilStart <= heroLeadDays;
    const placement: VisibilityPlacement = isHero ? "hero" : "upcoming-feed";
    const nextTransitionAt =
      isHero || heroLeadDays === null
        ? input.startDate
        : addDaysToIsoDate(input.startDate, -heroLeadDays);
    const heroNote = isHero
      ? ` It is inside the ${input.tier}-Tier hero lead time (${heroLeadDays} days before start), so it leads the homepage until it goes live on ${input.startDate}.`
      : heroLeadDays !== null
        ? ` It moves into the hero on ${nextTransitionAt} (${heroLeadDays} days before start).`
        : ` It stays in the upcoming feed until it goes live on ${input.startDate}.`;

    return {
      placement,
      visibleOnHomepage: true,
      daysUntilStart,
      windowDaysForTier,
      reason: `${startDescription} — inside the ${input.tier}-Tier homepage window (${windowDaysForTier} days before start), so it is listed on the homepage.${heroNote}`,
      nextTransitionAt,
      ruleRef: VISIBILITY_RULE_REF,
    };
  }

  const nextTransitionAt = addDaysToIsoDate(
    input.startDate,
    -windowDaysForTier
  );
  return {
    placement: "calendar-only",
    visibleOnHomepage: false,
    daysUntilStart,
    windowDaysForTier,
    reason: `${startDescription} — outside the ${input.tier}-Tier homepage window (${windowDaysForTier} days before start), so it is calendar-only for now. It enters the homepage automatically on ${nextTransitionAt}.`,
    nextTransitionAt,
    ruleRef: VISIBILITY_RULE_REF,
  };
}
