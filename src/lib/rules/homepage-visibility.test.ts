import { describe, expect, it } from "vitest";
import { GAME_LIST, GAMES } from "@/lib/games";
import {
  HERO_LEAD_DAYS,
  RECENT_RESULTS_WINDOW_DAYS,
  VISIBILITY_RULE_REF,
  VISIBILITY_RULES_SUMMARY,
  VISIBILITY_RULES_VERSION,
  addDaysToIsoDate,
  evaluateHomepageVisibility,
  utcCalendarDay,
  type VisibilityInput,
} from "@/lib/rules/homepage-visibility";
import type { GameSlug, Tier, TournamentStatus } from "@/lib/types";

const NOW = new Date("2026-12-08T12:00:00Z");
const TODAY = "2026-12-08";
const GAME_SLUGS: readonly GameSlug[] = [
  "aoe2",
  "sc2",
  "cs2",
  "dota2",
  "valorant",
];
const TIERS: readonly Tier[] = ["S", "A", "B", "C", "Community"];

const input = (overrides: Partial<VisibilityInput> = {}): VisibilityInput => ({
  game: "aoe2",
  tier: "A",
  startDate: addDaysToIsoDate(TODAY, 10),
  endDate: addDaysToIsoDate(TODAY, 12),
  status: "upcoming",
  ...overrides,
});

const fromToday = (days: number): string => addDaysToIsoDate(TODAY, days);

describe("published constants", () => {
  it("pins the rules version and the recent-results window", () => {
    expect(VISIBILITY_RULES_VERSION).toBe("2026.1");
    expect(VISIBILITY_RULE_REF).toBe("/rules#homepage-visibility");
    expect(RECENT_RESULTS_WINDOW_DAYS).toBe(7);
    expect(HERO_LEAD_DAYS).toEqual({ S: 45, A: 7 });
  });

  it("describes every rule in plain English for the public rules page", () => {
    expect(VISIBILITY_RULES_SUMMARY.ruleRef).toBe(VISIBILITY_RULE_REF);
    expect(VISIBILITY_RULES_SUMMARY.recentResultsWindowDays).toBe(7);
    const statuses = new Set<TournamentStatus>(
      VISIBILITY_RULES_SUMMARY.rules.map((rule) => rule.status)
    );
    expect(statuses).toEqual(new Set(["live", "completed", "upcoming", "cancelled"]));
    for (const rule of VISIBILITY_RULES_SUMMARY.rules) {
      expect(rule.title.length).toBeGreaterThan(5);
      expect(rule.explanation.length).toBeGreaterThan(20);
      expect(["hero", "upcoming-feed", "calendar-only"]).toContain(rule.placement);
    }
    expect(VISIBILITY_RULES_SUMMARY.tierWindows).toHaveLength(GAME_LIST.length);
    for (const entry of VISIBILITY_RULES_SUMMARY.tierWindows) {
      expect(entry.windows).toEqual(GAMES[entry.game].homepageWindowDays);
    }
  });

  it("exposes calendar helpers", () => {
    expect(utcCalendarDay("2026-12-08")).toBe(utcCalendarDay(new Date("2026-12-08T23:59:59Z")));
    expect(addDaysToIsoDate("2027-01-08", -90)).toBe("2026-10-10");
    expect(addDaysToIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToIsoDate("2027-01-08", 0)).toBe("2027-01-08");
  });
});

describe("live", () => {
  it("always takes the hero and stays visible regardless of tier, game, or dates", () => {
    for (const game of GAME_SLUGS) {
      for (const tier of TIERS) {
        const result = evaluateHomepageVisibility(
          input({
            game,
            tier,
            status: "live",
            startDate: "2026-12-06",
            endDate: "2026-12-09",
          }),
          NOW
        );
        expect(result.placement).toBe("hero");
        expect(result.visibleOnHomepage).toBe(true);
        expect(result.ruleRef).toBe(VISIBILITY_RULE_REF);
        expect(result.nextTransitionAt).toBe("2026-12-09");
        expect(result.daysUntilStart).toBe(-2);
      }
    }
  });
});

describe("cancelled", () => {
  it("is always calendar-only and never visible", () => {
    for (const status of ["cancelled"] as const) {
      const result = evaluateHomepageVisibility(input({ status }), NOW);
      expect(result.placement).toBe("calendar-only");
      expect(result.visibleOnHomepage).toBe(false);
      expect(result.nextTransitionAt).toBeNull();
    }
  });
});

describe("completed", () => {
  it("stays in the feed as a recent result when it ended fewer than 7 days ago", () => {
    const result = evaluateHomepageVisibility(
      input({ status: "completed", startDate: fromToday(-8), endDate: fromToday(-6) }),
      NOW
    );
    expect(result.placement).toBe("upcoming-feed");
    expect(result.visibleOnHomepage).toBe(true);
    expect(result.nextTransitionAt).toBe(fromToday(1));
    expect(result.reason).toContain("7 days");
  });

  it("is still visible on the day it ended", () => {
    const result = evaluateHomepageVisibility(
      input({ status: "completed", endDate: TODAY }),
      NOW
    );
    expect(result.visibleOnHomepage).toBe(true);
    expect(result.nextTransitionAt).toBe(fromToday(7));
    expect(result.reason).toContain("Ended today");
  });

  it("drops to calendar-only exactly 7 days after the end date", () => {
    const result = evaluateHomepageVisibility(
      input({ status: "completed", endDate: fromToday(-7) }),
      NOW
    );
    expect(result.placement).toBe("calendar-only");
    expect(result.visibleOnHomepage).toBe(false);
    expect(result.nextTransitionAt).toBeNull();
    expect(result.reason).toContain("7-day recent-results window");
  });
});

describe("upcoming inside the tier window", () => {
  it("promotes S-Tier events to the hero exactly 45 days out", () => {
    const hero = evaluateHomepageVisibility(input({ tier: "S", startDate: fromToday(45) }), NOW);
    expect(hero.placement).toBe("hero");
    expect(hero.visibleOnHomepage).toBe(true);
    expect(hero.windowDaysForTier).toBe(90);
    expect(hero.daysUntilStart).toBe(45);
    expect(hero.nextTransitionAt).toBe(fromToday(45));

    const feed = evaluateHomepageVisibility(input({ tier: "S", startDate: fromToday(46) }), NOW);
    expect(feed.placement).toBe("upcoming-feed");
    expect(feed.nextTransitionAt).toBe(fromToday(1));
    expect(feed.reason).toContain("moves into the hero");
  });

  it("promotes A-Tier events to the hero exactly 7 days out", () => {
    const hero = evaluateHomepageVisibility(input({ tier: "A", startDate: fromToday(7) }), NOW);
    expect(hero.placement).toBe("hero");
    expect(hero.nextTransitionAt).toBe(fromToday(7));

    const feed = evaluateHomepageVisibility(input({ tier: "A", startDate: fromToday(8) }), NOW);
    expect(feed.placement).toBe("upcoming-feed");
    expect(feed.nextTransitionAt).toBe(fromToday(1));
  });

  it("never promotes B, C, or Community events to the hero", () => {
    for (const tier of ["B", "C", "Community"] as const) {
      const result = evaluateHomepageVisibility(input({ tier, startDate: fromToday(1) }), NOW);
      expect(result.placement).toBe("upcoming-feed");
      expect(result.visibleOnHomepage).toBe(true);
      expect(result.nextTransitionAt).toBe(fromToday(1));
    }
  });

  it("uses each game's published window for the tier", () => {
    for (const game of GAME_SLUGS) {
      for (const tier of TIERS) {
        const windowDays = GAMES[game].homepageWindowDays[tier];
        const inside = evaluateHomepageVisibility(
          input({ game, tier, startDate: fromToday(windowDays) }),
          NOW
        );
        expect(inside.visibleOnHomepage).toBe(true);
        expect(inside.windowDaysForTier).toBe(windowDays);
        const outside = evaluateHomepageVisibility(
          input({ game, tier, startDate: fromToday(windowDays + 1) }),
          NOW
        );
        expect(outside.visibleOnHomepage).toBe(false);
      }
    }
  });

  it("keeps a stale upcoming event whose start date has passed visible", () => {
    const result = evaluateHomepageVisibility(
      input({ tier: "A", startDate: fromToday(-2) }),
      NOW
    );
    expect(result.visibleOnHomepage).toBe(true);
    expect(result.daysUntilStart).toBe(-2);
  });
});

describe("upcoming outside the tier window", () => {
  it("is calendar-only and computes the exact homepage entry date", () => {
    const result = evaluateHomepageVisibility(
      input({ tier: "S", startDate: "2027-03-20" }),
      NOW
    );
    expect(result.placement).toBe("calendar-only");
    expect(result.visibleOnHomepage).toBe(false);
    expect(result.daysUntilStart).toBe(102);
    expect(result.nextTransitionAt).toBe("2026-12-20");
    expect(result.reason).toContain("enters the homepage automatically on 2026-12-20");
  });

  it.each([
    ["S", 91, "2026-12-09"],
    ["A", 46, "2026-12-09"],
    ["B", 22, "2026-12-09"],
    ["C", 15, "2026-12-09"],
    ["Community", 8, "2026-12-09"],
  ] as const)("%s-Tier one day outside the window enters on %s", (tier, days, expected) => {
    const result = evaluateHomepageVisibility(
      input({ tier, startDate: fromToday(days) }),
      NOW
    );
    expect(result.visibleOnHomepage).toBe(false);
    expect(result.nextTransitionAt).toBe(expected);
  });

  it("enters the homepage exactly one day later than a same-tier event that is already inside", () => {
    const inside = evaluateHomepageVisibility(input({ tier: "B", startDate: fromToday(21) }), NOW);
    const outside = evaluateHomepageVisibility(input({ tier: "B", startDate: fromToday(22) }), NOW);
    expect(inside.visibleOnHomepage).toBe(true);
    expect(outside.visibleOnHomepage).toBe(false);
    expect(outside.nextTransitionAt).toBe(fromToday(1));
  });
});

describe("determinism and calendar math", () => {
  it("is independent of the time of day", () => {
    const times = [
      new Date("2026-12-08T00:00:00Z"),
      new Date("2026-12-08T09:30:00Z"),
      new Date("2026-12-08T23:59:59Z"),
    ];
    for (const now of times) {
      const upcoming = evaluateHomepageVisibility(
        input({ tier: "S", startDate: "2027-01-08" }),
        now
      );
      expect(upcoming.daysUntilStart).toBe(31);
      expect(upcoming.placement).toBe("hero");
      expect(upcoming.nextTransitionAt).toBe("2027-01-08");

      const fresh = evaluateHomepageVisibility(
        input({ status: "completed", endDate: "2026-12-02" }),
        now
      );
      expect(fresh.visibleOnHomepage).toBe(true);
      const stale = evaluateHomepageVisibility(
        input({ status: "completed", endDate: "2026-12-01" }),
        now
      );
      expect(stale.visibleOnHomepage).toBe(false);
    }
  });

  it("handles month and year boundaries", () => {
    const result = evaluateHomepageVisibility(
      input({ tier: "A", startDate: "2027-01-05" }),
      new Date("2026-12-31T12:00:00Z")
    );
    expect(result.daysUntilStart).toBe(5);
    expect(result.placement).toBe("hero");
    expect(result.nextTransitionAt).toBe("2027-01-05");
  });

  it("returns the same output for the same inputs and always cites the rule", () => {
    const sample = input({ tier: "S", startDate: fromToday(60) });
    expect(evaluateHomepageVisibility(sample, NOW)).toEqual(
      evaluateHomepageVisibility(sample, NOW)
    );
    for (const status of ["upcoming", "live", "completed", "cancelled"] as const) {
      expect(evaluateHomepageVisibility(input({ status }), NOW).ruleRef).toBe(VISIBILITY_RULE_REF);
    }
  });

  it("works with the default clock", () => {
    const result = evaluateHomepageVisibility(input({ startDate: "2999-01-01" }));
    expect(result.visibleOnHomepage).toBe(false);
    expect(result.nextTransitionAt).toBe(addDaysToIsoDate("2999-01-01", -45));
  });
});
