import { describe, expect, it } from "vitest";
import { expectedStatus, planHostedSync } from "./sync-hosted";
import type { ScoreSheet } from "../../src/lib/aoe2/series";
import type { TournamentRecord } from "../../src/lib/types";

function makeTournament(overrides: Partial<TournamentRecord> = {}): TournamentRecord {
  return {
    id: "8ef93e2f-bcc7-4529-9ab2-866cae882737",
    slug: "nacho-s-fast-speed",
    name: "Nacho's Fast Speed",
    shortName: "Nacho's Fast Speed",
    game: "aoe2",
    gameVersion: "DE",
    summary: "Test event",
    location: "Online",
    isLan: false,
    organizerSlug: "nacho-aoe",
    organizers: ["Nacho_AoE"],
    casters: [],
    admins: [],
    startDate: "2026-11-30",
    endDate: "2026-12-20",
    status: "live",
    format: "single-elimination",
    qualificationModel: "invitational",
    participantCount: 2,
    topRankedCount: 0,
    prizePoolUsd: 10000,
    crowdfundingEnabled: false,
    participants: [
      { id: "p1", name: "Hera", seed: "1", confirmed: true, profileUrl: "/games/aoe2/players/28" },
      { id: "p2", name: "DauT", seed: "16", confirmed: true, profileUrl: "/games/aoe2/players/1" },
    ],
    bracket: [
      {
        id: "round-1",
        title: "Round of 16",
        bestOf: 7,
        matches: [
          {
            id: "R2M1",
            roundId: "round-1",
            order: 0,
            bestOf: 7,
            status: "pending",
            entrantA: { label: "Hera", score: null },
            entrantB: { label: "DauT", score: null },
          },
        ],
      },
    ],
    schedule: [],
    mapPool: [],
    prizeDistribution: [],
    specialRules: [],
    links: {},
    verifiedOrganizer: false,
    computedTier: "B",
    tierScore: 54,
    createdAt: "2026-12-09T01:01:31.437Z",
    updatedAt: "2026-12-09T01:06:48.639Z",
    ...overrides,
  };
}

describe("hosted tournament sync", () => {
  it("transitions upcoming and live statuses based on UTC dates without reverting completed events", () => {
    expect(expectedStatus("upcoming", "2026-12-10", "2026-12-20", "2026-12-09")).toBe("upcoming");
    expect(expectedStatus("upcoming", "2026-12-10", "2026-12-20", "2026-12-10")).toBe("live");
    expect(expectedStatus("live", "2026-12-10", "2026-12-20", "2026-12-20")).toBe("live");
    expect(expectedStatus("live", "2026-12-10", "2026-12-20", "2026-12-21")).toBe("completed");
    expect(expectedStatus("upcoming", "2026-12-10", "2026-12-20", "2026-12-21")).toBe("completed");
    expect(expectedStatus("completed", "2026-12-10", "2026-12-20", "2026-12-15")).toBe("completed");
    expect(expectedStatus("cancelled", "2026-12-10", "2026-12-20", "2026-12-15")).toBe("cancelled");
  });

  it("plans verified AoE2 score imports and status updates for linked hosted tournaments", () => {
    const tournament = makeTournament();
    const sheet: ScoreSheet = {
      id: 920,
      checked: "2026-12-18T19:14:13.488Z",
      games: 7,
      prize: null,
      podium: [],
      rows: [["2026-12-14", "Round of 16", 7, 28, 1, 4, 3, 28, 2200, 1950, 5, -5, null]],
    };
    const plans = planHostedSync([tournament], new Map([[920, sheet]]), "2026-12-18");
    expect(plans).toHaveLength(1);
    expect(plans[0].slug).toBe("nacho-s-fast-speed");
    expect(plans[0].importedCount).toBe(1);
    expect(plans[0].patch.status).toBeUndefined();
    const match = plans[0].patch.bracket?.[0].matches[0];
    expect(match?.status).toBe("completed");
    expect(match?.entrantA.score).toBe(4);
    expect(match?.entrantB.score).toBe(3);
    expect(match?.entrantA.winner).toBe(true);
    expect(match?.playedOn).toBe("2026-12-14");
  });

  it("plans status-only completion for expired tournaments even without AoE2 score sheets", () => {
    const cs2 = makeTournament({
      id: "cs2-major",
      slug: "pgl-major-singapore-2026",
      name: "PGL Major Singapore 2026",
      game: "cs2",
      startDate: "2026-11-24",
      endDate: "2026-12-13",
      status: "live",
    });
    const plans = planHostedSync([cs2], new Map(), "2026-12-18");
    expect(plans).toHaveLength(1);
    expect(plans[0].patch).toEqual({ status: "completed" });
    expect(plans[0].summary).toContain("live → completed");
  });
});
