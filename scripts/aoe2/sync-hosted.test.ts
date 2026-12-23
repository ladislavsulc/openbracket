import { afterEach, describe, expect, it, vi } from "vitest";
import { expectedStatus, planHostedSync, syncHosted } from "./sync-hosted";
import { GET as access } from "../../src/app/api/v1/tournaments/[slug]/access/route";
import { GET as detail, PATCH } from "../../src/app/api/v1/tournaments/[slug]/route";
import { createTournament, getTournamentBySlug, listRevisions } from "../../src/db/repository";
import type { ScoreSheet } from "../../src/lib/aoe2/series";
import type { TournamentRecord } from "../../src/lib/types";

vi.mock("next/server", () => ({ after: vi.fn() }));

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

describe("hosted sync authentication", () => {
  const origin = "https://openbrackets.org";
  const options = { today: "2026-12-23", dryRun: false, editorKey: "test-reviewer" };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses reviewer access and optimistic concurrency against the protected API", async () => {
    vi.stubEnv("DATABASE_URL", "file::memory:");
    vi.stubEnv("OPENBRACKET_RENDER_DB", "1");
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", options.editorKey);
    const event = await createTournament(makeTournament({ verifiedOrganizer: true }));
    const context = { params: Promise.resolve({ slug: event.slug }) };
    const requests: Request[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const request = new Request(url, init);
      requests.push(request);
      if (url.endsWith("/tournaments")) return Response.json({ tournaments: [event] });
      if (url.endsWith("/access")) return access(request, context);
      if (request.method === "PATCH") return PATCH(request, context);
      return detail(request, context);
    });

    await expect(syncHosted(origin, new Map(), { ...options, editorKey: "wrong" })).rejects.toThrow(/403/);
    expect(requests.map((req) => req.method)).toEqual(["GET", "GET"]);
    requests.length = 0;
    await syncHosted(origin, new Map(), options);
    expect(requests.every((req) => req.redirect === "error" && !req.url.includes(options.editorKey))).toBe(true);
    expect(requests.map((req) => req.headers.has("authorization"))).toEqual([false, true, false, true]);
    expect(requests.at(-1)?.headers.get("if-match")).toBe(JSON.stringify(event.updatedAt));
    expect((await getTournamentBySlug(event.slug))?.status).toBe("completed");
    expect((await listRevisions(event.slug))[0].actor).toBe("OpenBracket AoE2 Sync");

    requests.length = 0;
    await syncHosted(origin, new Map(), options);
    expect(requests.map((req) => req.method)).toEqual(["GET", "GET", "GET"]);
    expect(requests[1].url).toMatch(/\/access$/);
  });

  it("requires a key before syncing and never sends it in a dry run", async () => {
    const event = makeTournament();
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      expect(init.method ?? "GET").toBe("GET");
      expect(new Headers(init.headers).has("authorization")).toBe(false);
      return Response.json(url.endsWith("/tournaments") ? { tournaments: [event] } : { tournament: event });
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(syncHosted(origin, new Map(), { ...options, editorKey: " " })).rejects.toThrow(/EDITOR_KEY/);
    await expect(syncHosted("http://openbrackets.org", new Map(), options)).rejects.toThrow(/HTTPS/);
    expect(fetcher).not.toHaveBeenCalled();
    await syncHosted(origin, new Map(), { ...options, dryRun: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it.each([401, 403, 412])("only skips concurrent edits on PATCH (HTTP %i)", async (status) => {
    const event = makeTournament();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (init.method === "PATCH") return new Response("private response", { status });
      if (url.endsWith("/access")) return Response.json({ stamp: event.updatedAt });
      return Response.json(url.endsWith("/tournaments") ? { tournaments: [event] } : { tournament: event });
    });
    const run = syncHosted(origin, new Map(), options);
    if (status === 412) {
      await run;
      expect(log).toHaveBeenCalledWith(expect.stringContaining("0 updated · 1 skipped"));
    } else {
      await expect(run).rejects.toThrow(/OPENBRACKET_EDITOR_KEY/);
      expect(log).not.toHaveBeenCalled();
    }
  });
});
