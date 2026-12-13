import { afterAll, describe, expect, it, vi } from "vitest";

process.env.DATABASE_URL = "file::memory:";

// `after()` only works inside a Next request scope; run the callback eagerly instead.
const afterMock = vi.hoisted(() => vi.fn((task: () => unknown) => task()));
vi.mock("next/server", () => ({ after: afterMock }));

import { SEED_PLAYERS } from "@/db/players-data";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import type { MapRecord } from "@/db/maps-repository";
import { MAP_CATALOG } from "@/lib/maps";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { GET as getOpenApi } from "./openapi.json/route";
import { GET as getMap } from "./maps/[slug]/route";
import { GET as listMaps } from "./maps/route";
import { GET as getPlayer } from "./players/[slug]/route";
import { GET as listPlayers } from "./players/route";
import { DELETE as deleteTournament, GET as getTournament, PATCH as patchTournament } from "./tournaments/[slug]/route";
import { GET as listTournaments, POST as createTournament } from "./tournaments/route";
import { DELETE as deleteWebhook } from "./webhooks/[id]/route";
import { GET as listWebhooks, POST as registerWebhook } from "./webhooks/route";

const ORIGIN = "https://openbrackets.org";
const TEST_SLUG = "api-test-open-cup-2027";
const REDACTED = "\u2022\u2022\u2022\u2022";

function seededTournament(slug: string): (typeof SEED_TOURNAMENTS)[number] {
  const seed = SEED_TOURNAMENTS.find((t) => t.slug === slug);
  if (!seed) throw new Error(`Missing seed tournament ${slug}`);
  return seed;
}

const KOE = seededTournament("king-of-europe-2027");
const GARRISON = seededTournament("the-garrison-2026");
const KOE_CUSTOM_MAP_NOTE = KOE.mapPool.find((map) => map.custom)?.note;

const VALID_TOURNAMENT = {
  slug: TEST_SLUG,
  name: "API Test Open Cup 2027",
  game: "aoe2",
  summary: "A minimal but valid tournament used by the API integration tests.",
  location: "Online",
  organizerSlug: "king-of-europe",
  organizers: ["API Test Organizers"],
  startDate: "2027-03-05",
  endDate: "2027-03-07",
  status: "upcoming",
  participantCount: 8,
  prizePoolUsd: 500,
  participants: [
    { id: "p1", name: "TheViper", seed: "1" },
    { id: "p2", name: "Liereyy", seed: "2" },
  ],
  schedule: [
    {
      id: "day-1",
      dayLabel: "Friday 5 March",
      startsAt: "2027-03-05T12:00:00Z",
      title: "Quarter-finals",
    },
  ],
  logoSvg:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#c3a56c"/></svg>',
};

const XSS_LOGOS: [string, string][] = [
  ["style element hiding the page", "<svg><style>body{display:none}</style></svg>"],
  ["javascript href via named entity", '<svg><a href="javascript&colon;alert(1)"></a></svg>'],
  ["script element", "<svg><script>alert(1)</script></svg>"],
  ["event handler on an allowed element", '<svg><rect onload="alert(1)"/></svg>'],
  ["external image reference", '<svg><image href="http://evil.example/x.png"/></svg>'],
  ["inline style attribute", '<svg><rect style="fill:url(http://evil.example)"/></svg>'],
  ["markup smuggled into text", "<svg>abc</svg><img src=x onerror=alert(1)>"],
];

function request(path: string, init: RequestInit = {}): Request {
  return new Request(`${ORIGIN}${path}`, init);
}

function jsonRequest(method: string, path: string, body: unknown): Request {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

async function expectApiError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  const payload = (await response.json()) as { error: string; message: string; details?: { path: string; message: string }[] };
  expect(payload.error).toBe(code);
  expect(payload.message.length).toBeGreaterThan(0);
  return payload;
}

function detailPaths(payload: { details?: { path: string }[] }): string[] {
  return (payload.details ?? []).map((detail) => detail.path);
}

async function createTestTournament(): Promise<Response> {
  const response = await createTournament(jsonRequest("POST", "/api/v1/tournaments", VALID_TOURNAMENT));
  expect(response.status).toBe(201);
  return response;
}

afterAll(async () => {
  await deleteTournament(request(`${ORIGIN}/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }));
});

describe("GET /api/v1/tournaments", () => {
  it("returns all 10 seeded tournaments with tier and visibility evaluation", async () => {
    const response = await listTournaments(request("/api/v1/tournaments"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cache-Control")).toContain("public");

    const payload = (await response.json()) as {
      count: number;
      tournaments: { slug: string; game: string; status: string; tierEvaluation: { tier: string }; visibility: { placement: string } }[];
    };
    expect(payload.count).toBe(10);
    expect(payload.tournaments).toHaveLength(10);
    const slugs = payload.tournaments.map((t) => t.slug);
    for (const seed of SEED_TOURNAMENTS) {
      expect(slugs).toContain(seed.slug);
    }
    for (const required of ["king-of-europe-2027", "pgl-major-singapore-2026", "dreamleague-season-30"]) {
      expect(slugs).toContain(required);
    }
    for (const tournament of payload.tournaments) {
      expect(["S", "A", "B", "C", "Community"]).toContain(tournament.tierEvaluation.tier);
      expect(["hero", "upcoming-feed", "calendar-only"]).toContain(tournament.visibility.placement);
    }
  });

  it("is sorted by start date descending", async () => {
    const payload = (await (await listTournaments(request("/api/v1/tournaments"))).json()) as {
      tournaments: { startDate: string }[];
    };
    const dates = payload.tournaments.map((t) => t.startDate);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("filters by ?game=cs2", async () => {
    const response = await listTournaments(request("/api/v1/tournaments?game=cs2"));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { count: number; tournaments: { slug: string; game: string }[] };
    expect(payload.tournaments.map((t) => t.slug).sort()).toEqual(["iem-krakow-2027", "pgl-major-singapore-2026"]);
    expect(payload.count).toBe(2);
    expect(payload.tournaments.every((t) => t.game === "cs2")).toBe(true);
  });

  it("filters by ?status=live and combines filters", async () => {
    const live = (await (await listTournaments(request("/api/v1/tournaments?status=live"))).json()) as {
      tournaments: { slug: string; status: string }[];
    };
    expect(live.tournaments.map((t) => t.slug).sort()).toEqual(["dreamleague-season-30", "pgl-major-singapore-2026"]);
    expect(live.tournaments.every((t) => t.status === "live")).toBe(true);

    const both = (await (await listTournaments(request("/api/v1/tournaments?game=cs2&status=live"))).json()) as {
      tournaments: { slug: string }[];
    };
    expect(both.tournaments.map((t) => t.slug)).toEqual(["pgl-major-singapore-2026"]);
  });

  it("rejects unknown filter values with 400", async () => {
    await expectApiError(await listTournaments(request("/api/v1/tournaments?game=fortnite")), 400, "validation_error");
    await expectApiError(await listTournaments(request("/api/v1/tournaments?status=paused")), 400, "validation_error");
  });
});

describe("GET /api/v1/tournaments/[slug]", () => {
  const slugCtx = context({ slug: "king-of-europe-2027" });

  it("returns tournament JSON with streams and revisions by default", async () => {
    const response = await getTournament(request("/api/v1/tournaments/king-of-europe-2027"), slugCtx);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Vary")).toBe("Accept");

    const payload = (await response.json()) as {
      slug: string;
      name: string;
      game: string;
      id: string;
      streams: unknown[];
      revisions: { actor: string; action: string; diff: unknown }[];
      tierEvaluation: { tier: string };
    };
    expect(payload.slug).toBe("king-of-europe-2027");
    expect(payload.name).toBe(KOE.name);
    expect(payload.game).toBe("aoe2");
    expect(payload.id).toBeTruthy();
    expect(Array.isArray(payload.streams)).toBe(true);
    expect(payload.revisions.length).toBeGreaterThan(0);
    expect(payload.revisions[0]).not.toHaveProperty("diffJson");
    expect(payload.revisions[0].diff).toEqual(expect.any(Object));
  });

  it("returns Markdown when Accept: text/markdown is sent", async () => {
    const response = await getTournament(
      request("/api/v1/tournaments/king-of-europe-2027", { headers: { Accept: "text/markdown" } }),
      slugCtx
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="king-of-europe-2027.md"');
    expect(response.headers.get("Vary")).toBe("Accept");

    const markdown = await response.text();
    expect(markdown).toContain(`# ${KOE.name}`);
    expect(markdown).toContain("## Tier evaluation");
    expect(markdown).toContain("## Homepage visibility");
    expect(markdown).toContain("## Edit history");
    expect(markdown).toContain(`${ORIGIN}/tournaments/king-of-europe-2027`);
  });

  it("returns Markdown when ?format=markdown is passed", async () => {
    const response = await getTournament(request("/api/v1/tournaments/king-of-europe-2027?format=markdown"), slugCtx);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toContain(`# ${KOE.name}`);
  });

  it("prefers JSON when Accept is not text/markdown", async () => {
    const response = await getTournament(
      request("/api/v1/tournaments/king-of-europe-2027", { headers: { Accept: "text/html,application/xhtml+xml" } }),
      slugCtx
    );
    expect(response.headers.get("Content-Type")).toContain("application/json");
  });

  it("returns 404 for unknown slugs", async () => {
    await expectApiError(
      await getTournament(request("/api/v1/tournaments/does-not-exist"), context({ slug: "does-not-exist" })),
      404,
      "not_found"
    );
    const markdown = await getTournament(
      request("/api/v1/tournaments/does-not-exist", { headers: { Accept: "text/markdown" } }),
      context({ slug: "does-not-exist" })
    );
    expect(markdown.status).toBe(404);
  });
});

describe("POST /api/v1/tournaments", () => {
  it.each(XSS_LOGOS)("rejects stored XSS in logoSvg (%s)", async (_label, logoSvg) => {
    const response = await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, logoSvg }));
    const payload = await expectApiError(response, 400, "validation_error");
    expect(detailPaths(payload)).toContain("logoSvg");

    const stored = await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }));
    expect(stored.status).toBe(404);
  });

  it("rejects an invalid start date", async () => {
    const payload = await expectApiError(
      await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, startDate: "not-a-date" })),
      400,
      "validation_error"
    );
    expect(detailPaths(payload)).toContain("startDate");
  });

  it("rejects impossible calendar dates", async () => {
    const payload = await expectApiError(
      await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, endDate: "2027-02-30" })),
      400,
      "validation_error"
    );
    expect(detailPaths(payload)).toContain("endDate");
  });

  it("rejects reversed dates (endDate before startDate)", async () => {
    const payload = await expectApiError(
      await createTournament(
        jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, startDate: "2027-03-07", endDate: "2027-03-05" })
      ),
      400,
      "validation_error"
    );
    expect(detailPaths(payload)).toContain("endDate");
    expect(payload.details?.find((d) => d.path === "endDate")?.message).toContain("endDate must be on or after startDate");
  });

  it.each([
    ["carriage return + line feed", "day-1\r\nX-Injected: 1"],
    ["bare line feed", "day-1\nSet-Cookie: pwned=1"],
    ["bare carriage return", "day-1\rHTTP/1.1 200"],
    ["slash", "day/1"],
  ])("rejects CRLF and unsafe characters in schedule[].id (%s)", async (_label, id) => {
    const schedule = [{ ...VALID_TOURNAMENT.schedule[0], id }];
    const payload = await expectApiError(
      await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, schedule })),
      400,
      "validation_error"
    );
    expect(detailPaths(payload)).toContain("schedule.0.id");
  });

  it("rejects malformed JSON and unknown fields", async () => {
    await expectApiError(
      await createTournament(request("/api/v1/tournaments", { method: "POST", body: "{not json" })),
      400,
      "invalid_json"
    );
    const payload = await expectApiError(
      await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, hacker: true })),
      400,
      "validation_error"
    );
    expect(payload.details?.map((detail) => detail.message)).toEqual([expect.stringContaining('"hacker"')]);
  });

  it("accepts a valid tournament with 201, Location, audit revision and webhook dispatch", async () => {
    afterMock.mockClear();
    const response = await createTestTournament();
    expect(response.headers.get("Location")).toBe(`/api/v1/tournaments/${TEST_SLUG}`);

    const payload = (await response.json()) as {
      slug: string;
      id: string;
      computedTier: string;
      startDate: string;
      schedule: { id: string }[];
      participants: { id: string; name: string; confirmed: boolean }[];
      tierEvaluation: { tier: string; totalScore: number };
      visibility: { placement: string };
    };
    expect(payload.slug).toBe(TEST_SLUG);
    expect(payload.id).toBeTruthy();
    expect(payload.startDate).toBe("2027-03-05");
    expect(payload.schedule).toEqual(VALID_TOURNAMENT.schedule);
    expect(payload.participants[0].confirmed).toBe(true);
    expect(payload.tierEvaluation.tier).toBe(payload.computedTier);
    expect(payload.tierEvaluation.totalScore).toBeGreaterThanOrEqual(0);
    expect(payload.visibility.placement).toBeTruthy();

    expect(afterMock).toHaveBeenCalledTimes(1);
    expect(typeof afterMock.mock.calls[0][0]).toBe("function");
    await afterMock.mock.results[0].value;

    const detail = (await (
      await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }))
    ).json()) as { revisions: { actor: string; action: string; summary: string }[] };
    expect(detail.revisions).toHaveLength(1);
    expect(detail.revisions[0]).toMatchObject({ actor: "Organizer", action: "create" });
    expect(detail.revisions[0].summary).toContain(VALID_TOURNAMENT.name);

    const list = (await (await listTournaments(request("/api/v1/tournaments"))).json()) as { count: number };
    expect(list.count).toBe(11);
  });

  it("returns 409 on a duplicate slug without creating a second revision", async () => {
    const response = await createTournament(
      jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, name: "Duplicate Attempt", actor: "Copycat" })
    );
    const payload = await expectApiError(response, 409, "conflict");
    expect(payload.message).toContain(TEST_SLUG);

    const detail = (await (
      await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }))
    ).json()) as { name: string; revisions: { actor: string }[] };
    expect(detail.name).toBe(VALID_TOURNAMENT.name);
    expect(detail.revisions).toHaveLength(1);
    expect(detail.revisions[0].actor).toBe("Organizer");
  });

  it("returns 409 for a seeded slug", async () => {
    await expectApiError(
      await createTournament(jsonRequest("POST", "/api/v1/tournaments", { ...VALID_TOURNAMENT, slug: "king-of-europe-2027" })),
      409,
      "conflict"
    );
  });
});

describe("PATCH /api/v1/tournaments/[slug]", () => {
  const ctx = () => context({ slug: TEST_SLUG });

  it("applies a partial update, records the actor, and fires tournament.updated", async () => {
    afterMock.mockClear();
    const response = await patchTournament(
      jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, {
        name: "API Test Open Cup 2027 — Renamed",
        prizePoolUsd: 5000,
        actor: "Patch Tester",
      }),
      ctx()
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { slug: string; name: string; prizePoolUsd: number; summary: string };
    expect(payload.slug).toBe(TEST_SLUG);
    expect(payload.name).toBe("API Test Open Cup 2027 — Renamed");
    expect(payload.prizePoolUsd).toBe(5000);
    expect(payload.summary).toBe(VALID_TOURNAMENT.summary);
    expect(afterMock).toHaveBeenCalledTimes(1);
    await afterMock.mock.results[0].value;

    const detail = (await (await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), ctx())).json()) as {
      name: string;
      prizePoolUsd: number;
      revisions: { actor: string; action: string; diff: { changedKeys?: string[] } }[];
    };
    expect(detail.name).toBe("API Test Open Cup 2027 — Renamed");
    expect(detail.prizePoolUsd).toBe(5000);
    expect(detail.revisions).toHaveLength(2);
    expect(detail.revisions[0]).toMatchObject({ actor: "Patch Tester", action: "update" });
    expect(detail.revisions[0].diff.changedKeys?.sort()).toEqual(["name", "prizePoolUsd"]);
  });

  it("delivers match.score_updated to registered webhooks when a bracket is sent", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const registered = (await (
        await registerWebhook(
          jsonRequest("POST", "/api/v1/webhooks", {
            url: "https://hooks.example.com/openbracket/score-feed",
            events: ["match.score_updated", "tournament.updated"],
          })
        )
      ).json()) as { webhook: { id: string }; managementKey:string };

      afterMock.mockClear();
      const response = await patchTournament(
        jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, {
          bracket: [
            {
              id: "qf",
              title: "Quarter-finals",
              matches: [
                {
                  id: "QF-1",
                  roundId: "qf",
                  order: 0,
                  status: "completed",
                  entrantA: { label: "TheViper", score: 2 },
                  entrantB: { label: "Liereyy", score: 0 },
                },
              ],
            },
          ],
        }),
        ctx()
      );
      expect(response.status).toBe(200);
      await afterMock.mock.results[0].value;

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://hooks.example.com/openbracket/score-feed");
      expect(init?.method).toBe("POST");
      expect(init?.redirect).toBe("manual");
      const headers = new Headers(init?.headers);
      expect(headers.get("X-OpenBracket-Event")).toBe("match.score_updated");
      expect(headers.get("X-OpenBracket-Timestamp")).toMatch(/^\d+$/);
      const delivery = JSON.parse(String(init?.body)) as { event: string; sentAt: string; data: { changedKeys: string[]; matches: { roundTitle: string }[] } };
      expect(delivery.event).toBe("match.score_updated");
      expect(Number.isNaN(Date.parse(delivery.sentAt))).toBe(false);
      expect(delivery.data.changedKeys).toEqual(["bracket"]);
      expect(delivery.data.matches[0].roundTitle).toBe("Quarter-finals");

      const revisions = (await (
        await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), ctx())
      ).json()) as { revisions: { action: string }[] };
      expect(revisions.revisions[0].action).toBe("score-update");

      const removed = await deleteWebhook(request(`/api/v1/webhooks/${registered.webhook.id}`,{headers:{"X-OpenBracket-Edit-Key":registered.managementKey}}), context({ id: registered.webhook.id }));
      expect(removed.status).toBe(200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("rejects slug changes, unknown fields, and unsafe values", async () => {
    await expectApiError(
      await patchTournament(jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, { slug: "renamed-cup" }), ctx()),
      400,
      "immutable_slug"
    );
    await expectApiError(
      await patchTournament(jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, { bogus: 1 }), ctx()),
      400,
      "validation_error"
    );
    const xss = await expectApiError(
      await patchTournament(
        jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, { logoSvg: "<svg><style>body{display:none}</style></svg>" }),
        ctx()
      ),
      400,
      "validation_error"
    );
    expect(detailPaths(xss)).toContain("logoSvg");
  });

  it("rejects reversed dates (endDate before startDate) like POST does", async () => {
    const response = await patchTournament(
      jsonRequest("PATCH", `/api/v1/tournaments/${TEST_SLUG}`, { endDate: "2026-01-01" }),
      ctx()
    );
    const payload = await expectApiError(response, 400, "validation_error");
    expect(detailPaths(payload)).toContain("endDate");

    const after = await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), ctx());
    expect(((await after.json()) as { startDate: string; endDate: string }).endDate).toBe(
      VALID_TOURNAMENT.endDate
    );
  });

  it("returns 404 for unknown slugs", async () => {
    await expectApiError(
      await patchTournament(
        jsonRequest("PATCH", "/api/v1/tournaments/does-not-exist", { name: "Nothing Here" }),
        context({ slug: "does-not-exist" })
      ),
      404,
      "not_found"
    );
  });
});

describe("DELETE /api/v1/tournaments/[slug]", () => {
  it("removes the tournament and returns 404 afterwards", async () => {
    const response = await deleteTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true, slug: TEST_SLUG });

    const after = await getTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }));
    expect(after.status).toBe(404);

    const again = await deleteTournament(request(`/api/v1/tournaments/${TEST_SLUG}`), context({ slug: TEST_SLUG }));
    await expectApiError(again, 404, "not_found");

    const list = (await (await listTournaments(request("/api/v1/tournaments"))).json()) as {
      count: number;
      tournaments: { slug: string }[];
    };
    expect(list.count).toBe(10);
    expect(list.tournaments.map((t) => t.slug)).not.toContain(TEST_SLUG);
  });
});

describe("GET /api/v1/players", () => {
  it("returns all 61 seeded profiles", async () => {
    const response = await listPlayers(request("/api/v1/players"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const payload = (await response.json()) as { count: number; players: { slug: string; game: string; name: string }[] };
    expect(payload.count).toBe(SEED_PLAYERS.length);
    expect(payload.count).toBe(61);
    expect(payload.players).toHaveLength(61);
    const slugs = payload.players.map((p) => p.slug);
    for (const seed of SEED_PLAYERS) expect(slugs).toContain(seed.slug);
    const names = payload.players.map((p) => p.name);
    // SQLite's default BINARY collation: byte order, so "SHIN" sorts before "Sebastian".
    const byCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    expect(names).toEqual([...names].sort(byCodePoint));
  });

  it("filters by game and rejects unknown games", async () => {
    const payload = (await (await listPlayers(request("/api/v1/players?game=cs2"))).json()) as {
      count: number;
      players: { game: string }[];
    };
    expect(payload.count).toBe(SEED_PLAYERS.filter((p) => p.game === "cs2").length);
    expect(payload.players.every((p) => p.game === "cs2")).toBe(true);

    await expectApiError(await listPlayers(request("/api/v1/players?game=chess")), 400, "validation_error");
  });
});

describe("GET /api/v1/players/[slug]", () => {
  const ctx = () => context({ slug: "theviper" });
  const PATH = "/api/v1/players/theviper";

  it("returns the profile JSON with tournament history", async () => {
    const response = await getPlayer(request(PATH), ctx());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Vary")).toBe("Accept");

    const payload = (await response.json()) as {
      player: { slug: string; name: string; game: string; bio: string };
      tournaments: {
        slug: string;
        name: string;
        tier: string;
        status: string;
        prizePoolUsd: number;
        confirmed: boolean;
        matches: { entrantA: { label: string }; entrantB: { label: string } }[];
      }[];
    };
    expect(payload.player.slug).toBe("theviper");
    expect(payload.player.name).toBe("TheViper");
    expect(payload.player.game).toBe("aoe2");
    expect(payload.player.bio.length).toBeGreaterThan(0);
    expect(payload.tournaments.length).toBeGreaterThan(0);
    const koe = payload.tournaments.find((t) => t.slug === "king-of-europe-2027");
    if (!koe) throw new Error("TheViper is not entered in King of Europe 2027");
    expect(koe.matches.length).toBeGreaterThan(0);
    expect(koe.matches.every((m) => [m.entrantA.label, m.entrantB.label].some((l) => /theviper/i.test(l)))).toBe(true);
    expect(["S", "A", "B", "C", "Community"]).toContain(koe.tier);
  });

  it("returns Markdown when Accept: text/markdown is sent", async () => {
    const response = await getPlayer(request(PATH, { headers: { Accept: "text/markdown" } }), ctx());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="theviper.md"');
    const markdown = await response.text();
    expect(markdown).toContain("# TheViper (AoE2)");
    expect(markdown).toContain("## OpenBracket Tournaments & Schedule");
    expect(markdown).toContain(`[${KOE.name}](${ORIGIN}/tournaments/king-of-europe-2027)`);
    expect(markdown).toContain(`${ORIGIN}/api/v1/players/theviper`);
  });

  it("returns Markdown when ?format=markdown is passed", async () => {
    const response = await getPlayer(request(`${PATH}?format=markdown`), ctx());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toContain("# TheViper (AoE2)");
  });

  it("returns 404 for unknown players", async () => {
    await expectApiError(
      await getPlayer(request("/api/v1/players/nobody-here"), context({ slug: "nobody-here" })),
      404,
      "not_found"
    );
  });
});

describe("GET /api/v1/maps", () => {
  it("lists every catalog and tournament map with public cache headers", async () => {
    const response = await listMaps(request("/api/v1/maps"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cache-Control")).toContain("public");

    const payload = (await response.json()) as { count: number; maps: MapRecord[] };
    expect(payload.count).toBe(payload.maps.length);
    expect(payload.count).toBeGreaterThanOrEqual(MAP_CATALOG.length);
    const slugs = payload.maps.map((map) => map.slug);
    for (const entry of MAP_CATALOG) {
      expect(slugs).toContain(entry.slug);
    }
    for (const map of payload.maps) {
      expect(map.tournaments).toHaveLength(map.tournamentCount);
      expect(map.tournaments.every((tournament) => tournament.game === map.game)).toBe(true);
      expect(map.modes.length).toBeGreaterThan(0);
      expect(map.description.length).toBeGreaterThan(0);
    }
    const arabia = payload.maps.find((map) => map.slug === "arabia");
    expect(arabia?.tournaments.map((tournament) => tournament.slug).sort()).toEqual([
      "t90-titans-league-6-platinum",
      GARRISON.slug,
    ]);
  });

  it("filters by ?game= and rejects unknown games with 400", async () => {
    const response = await listMaps(request("/api/v1/maps?game=valorant"));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { count: number; maps: MapRecord[] };
    expect(payload.count).toBeGreaterThan(0);
    expect(payload.count).toBe(payload.maps.length);
    expect(payload.maps.every((map) => map.game === "valorant")).toBe(true);
    expect(payload.maps.map((map) => map.slug)).not.toContain("arabia");

    await expectApiError(await listMaps(request("/api/v1/maps?game=chess")), 400, "validation_error");
  });

  it("searches names, categories, and modes with ?q=", async () => {
    const byMode = (await (await listMaps(request("/api/v1/maps?q=regicide"))).json()) as {
      maps: MapRecord[];
    };
    expect(byMode.maps.map((map) => map.slug)).toEqual(["fortress"]);

    const byName = (await (await listMaps(request("/api/v1/maps?q=vitkov"))).json()) as {
      maps: MapRecord[];
    };
    expect(byName.maps.map((map) => map.name)).toEqual(["Vítkov Ridge"]);

    const combined = (await (await listMaps(request("/api/v1/maps?game=cs2&q=dust"))).json()) as {
      maps: MapRecord[];
    };
    expect(combined.maps.map((map) => map.slug)).toEqual(["dust2"]);
  });
});

describe("GET /api/v1/maps/[slug]", () => {
  const ARABIA_PATH = "/api/v1/maps/arabia";

  it("returns map JSON with its tournament appearances and Vary: Accept", async () => {
    const response = await getMap(request(ARABIA_PATH), context({ slug: "arabia" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Vary")).toBe("Accept");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cache-Control")).toContain("public");

    const payload = (await response.json()) as { map: MapRecord };
    expect(payload.map.slug).toBe("arabia");
    expect(payload.map.name).toBe("Arabia");
    expect(payload.map.game).toBe("aoe2");
    expect(payload.map.custom).toBe(false);
    expect(payload.map.category).toBe("Open land");
    expect(payload.map.tournaments.length).toBe(payload.map.tournamentCount);
    expect(payload.map.tournaments.length).toBeGreaterThan(0);
    expect(payload.map.tournaments.map((tournament) => tournament.slug)).toContain(GARRISON.slug);
  });

  it("resolves diacritic slugs for custom tournament maps", async () => {
    const response = await getMap(request("/api/v1/maps/vitkov-ridge"), context({ slug: "vitkov-ridge" }));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { map: MapRecord };
    expect(payload.map.name).toBe("Vítkov Ridge");
    expect(payload.map.custom).toBe(true);
    expect(payload.map.notes).toEqual([KOE_CUSTOM_MAP_NOTE]);
    expect(payload.map.tournaments.map((tournament) => tournament.slug)).toEqual([KOE.slug]);
  });

  it("returns Markdown when Accept: text/markdown is sent", async () => {
    const response = await getMap(
      request(ARABIA_PATH, { headers: { Accept: "text/markdown" } }),
      context({ slug: "arabia" })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="arabia.md"');
    expect(response.headers.get("Vary")).toBe("Accept");

    const markdown = await response.text();
    expect(markdown).toContain("# Arabia (AoE2)");
    expect(markdown).toContain("## Summary");
    expect(markdown).toContain("## Tournaments Featuring This Map");
    expect(markdown).toContain(`[${GARRISON.name}](${ORIGIN}/tournaments/${GARRISON.slug}#maps-rules)`);
    expect(markdown).toContain(`${ORIGIN}/maps/arabia`);
    expect(markdown).toContain(`${ORIGIN}/api/v1/maps/arabia`);
    expect(markdown).not.toContain("## Tournament Notes");
  });

  it("returns Markdown when ?format=markdown is passed", async () => {
    const response = await getMap(
      request("/api/v1/maps/vitkov-ridge?format=markdown"),
      context({ slug: "vitkov-ridge" })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('inline; filename="vitkov-ridge.md"');

    const markdown = await response.text();
    expect(markdown).toContain("# Vítkov Ridge (AoE2)");
    expect(markdown).toContain("## Tournament Notes");
    expect(markdown).toContain(`- ${KOE_CUSTOM_MAP_NOTE}`);
    expect(markdown).toContain(`[${KOE.name}](${ORIGIN}/tournaments/${KOE.slug}#maps-rules)`);
  });

  it("prefers JSON when Accept is not text/markdown", async () => {
    const response = await getMap(
      request(ARABIA_PATH, { headers: { Accept: "text/html,application/xhtml+xml" } }),
      context({ slug: "arabia" })
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
  });

  it("returns 404 for unknown maps in both JSON and Markdown", async () => {
    await expectApiError(
      await getMap(request("/api/v1/maps/does-not-exist"), context({ slug: "does-not-exist" })),
      404,
      "not_found"
    );
    const markdown = await getMap(
      request("/api/v1/maps/does-not-exist", { headers: { Accept: "text/markdown" } }),
      context({ slug: "does-not-exist" })
    );
    expect(markdown.status).toBe(404);
  });
});

describe("/api/v1/webhooks", () => {
  let managementKey:string;
  const SECRET_URL = "https://hooks.example.com/openbracket/8f3a-secret-bearer-token";

  it("returns the full URL once on registration", async () => {
    const response = await registerWebhook(
      jsonRequest("POST", "/api/v1/webhooks", {
        url: SECRET_URL,
        events: ["tournament.created"],
        gameFilter: "aoe2",
      })
    );
    expect(response.status).toBe(201);
    const payload = (await response.json()) as {
      webhook: { id: string; url: string; events: string[]; gameFilter: string | null; active: boolean };
      managementKey:string;
      signatureHeader: string;
      signatureEnabled: boolean;
    };
    managementKey = payload.managementKey;
    expect(managementKey).toMatch(/^[a-f0-9]{64}$/);
    expect(payload.webhook.id).toBeTruthy();
    expect(payload.webhook.url).toBe(SECRET_URL);
    expect(payload.webhook.events).toEqual(["tournament.created"]);
    expect(payload.webhook.gameFilter).toBe("aoe2");
    expect(payload.webhook.active).toBe(true);
    expect(payload.signatureHeader).toBe("X-OpenBracket-Signature");
    expect(typeof payload.signatureEnabled).toBe("boolean");
  });

  it("lists subscriptions with the bearer URL redacted", async () => {
    const response = await listWebhooks();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { count: number; webhooks: { url: string; events: string[]; gameFilter: string | null }[] };
    expect(payload.count).toBe(1);
    expect(payload.webhooks).toHaveLength(1);
    const [webhook] = payload.webhooks;
    expect(webhook.url).toBe(`https://hooks.example.com/${REDACTED}`);
    expect(JSON.stringify(payload)).not.toContain(managementKey);
    expect(webhook.url).toContain(REDACTED);
    expect(webhook.url).not.toContain("secret-bearer-token");
    expect(webhook.url).not.toContain("8f3a");
    expect(JSON.stringify(payload)).not.toContain("secret-bearer-token");
    expect(webhook.events).toEqual(["tournament.created"]);
    expect(webhook.gameFilter).toBe("aoe2");
  });

  it("rejects insecure or malformed registrations", async () => {
    await expectApiError(
      await registerWebhook(jsonRequest("POST", "/api/v1/webhooks", { url: "http://hooks.example.com/insecure", events: ["tournament.created"] })),
      400,
      "invalid_webhook_url"
    );
    await expectApiError(
      await registerWebhook(jsonRequest("POST", "/api/v1/webhooks", { url: "https://user:pass@hooks.example.com/creds", events: ["tournament.created"] })),
      400,
      "invalid_webhook_url"
    );
    await expectApiError(
      await registerWebhook(jsonRequest("POST", "/api/v1/webhooks", { url: SECRET_URL, events: [] })),
      400,
      "validation_error"
    );
    await expectApiError(
      await registerWebhook(jsonRequest("POST", "/api/v1/webhooks", { url: SECRET_URL, events: ["tournament.deleted"] })),
      400,
      "validation_error"
    );
  });

  it("DELETE /api/v1/webhooks/[id] removes it (200) and returns 404 on the second delete", async () => {
    const listed = (await (await listWebhooks()).json()) as { webhooks: { id: string }[] };
    expect(listed.webhooks).toHaveLength(1);
    const { id } = listed.webhooks[0];
    const ctx = () => context({ id });

    const path = `/api/v1/webhooks/${id}`;
    expect((await deleteWebhook(request(path),ctx())).status).toBe(403);
    expect((await deleteWebhook(request(path,{headers:{"X-OpenBracket-Edit-Key":"ab".repeat(32)}}),ctx())).status).toBe(403);
    const response = await deleteWebhook(request(path,{headers:{"X-OpenBracket-Edit-Key":managementKey}}), ctx());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true, id });

    const second = await deleteWebhook(request(`/api/v1/webhooks/${id}`), ctx());
    await expectApiError(second, 404, "not_found");

    const after = (await (await listWebhooks()).json()) as { count: number };
    expect(after.count).toBe(0);
  });
});

describe("GET /api/v1/openapi.json", () => {
  interface OpenApiDocument {
    openapi: string;
    info: { title: string; version: string };
    servers: { url: string }[];
    paths: Record<string, Record<string, Operation>>;
    components: { schemas: Record<string, { properties?: Record<string, unknown>; required?: string[] }> };
    webhooks: Record<string, unknown>;
  }

  interface Operation {
    responses: Record<string, unknown>;
    parameters?: unknown[];
    requestBody?: { content: Record<string, { schema: { $ref: string } }> };
  }

  function collectRefs(node: unknown, refs: Set<string>): void {
    if (Array.isArray(node)) {
      for (const item of node) collectRefs(item, refs);
      return;
    }
    if (node && typeof node === "object") {
      for (const [key, value] of Object.entries(node)) {
        if (key === "$ref" && typeof value === "string") refs.add(value);
        else collectRefs(value, refs);
      }
    }
  }

  it("returns a valid OpenAPI 3.1 document served from the request origin", async () => {
    const response = await getOpenApi(request("/api/v1/openapi.json"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/json");
    const spec = (await response.json()) as OpenApiDocument;
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info.title).toContain("OpenBracket");
    expect(spec.info.version).toBeTruthy();
    expect(spec.servers[0].url).toBe(ORIGIN);
    expect(spec.components.schemas.Error).toBeDefined();
    expect(Object.keys(spec.webhooks).sort()).toEqual(["match.score_updated", "tournament.created", "tournament.updated"]);
  });

  it("documents /api/v1/players and /api/v1/players/{slug} with Markdown negotiation", async () => {
    const spec = (await (await getOpenApi(request("/api/v1/openapi.json"))).json()) as OpenApiDocument;
    const list = spec.paths["/api/v1/players"];
    expect(list.get).toBeDefined();
    expect(list.post).toBeDefined();
    expect(list.get.responses[200]).toBeDefined();
    expect(list.get.responses[400]).toBeDefined();

    const detail = spec.paths["/api/v1/players/{slug}"];
    expect(detail.get).toBeDefined();
    expect(detail.get.responses[200]).toBeDefined();
    expect(detail.get.responses[404]).toBeDefined();
    expect(detail.get.parameters).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "Accept", in: "header" }), expect.objectContaining({ name: "format", in: "query" })])
    );

    const webhook = spec.paths["/api/v1/webhooks/{id}"];
    expect(webhook.delete).toBeDefined();
    expect(webhook.delete.responses[200]).toBeDefined();
    expect(webhook.delete.responses[404]).toBeDefined();
  });

  it("documents the tournament endpoints and LiquipediaImportRequest", async () => {
    const spec = (await (await getOpenApi(request("/api/v1/openapi.json"))).json()) as OpenApiDocument & {
      paths: Record<string, Record<string, unknown>>;
    };
    expect(Object.keys(spec.paths["/api/v1/tournaments"]).sort()).toEqual(["get", "post"]);
    expect(Object.keys(spec.paths["/api/v1/tournaments/{slug}"]).sort()).toEqual(["delete", "get", "parameters", "patch"]);

    const importRequest = spec.components.schemas.LiquipediaImportRequest;
    expect(importRequest).toBeDefined();
    expect(Object.keys(importRequest.properties ?? {}).sort()).toEqual(["gameFallback", "url", "wikitext"]);
    const importPath = spec.paths["/api/v1/import/liquipedia"];
    expect(importPath.post?.requestBody?.content["application/json"].schema.$ref).toBe(
      "#/components/schemas/LiquipediaImportRequest"
    );
  });

  it("resolves every $ref to a declared component schema", async () => {
    const spec = (await (await getOpenApi(request("/api/v1/openapi.json"))).json()) as OpenApiDocument;
    const refs = new Set<string>();
    collectRefs(spec, refs);
    expect(refs.size).toBeGreaterThan(10);
    for (const ref of refs) {
      const name = /^#\/components\/schemas\/([A-Za-z0-9_.-]+)$/.exec(ref)?.[1];
      expect(name, `unexpected ref ${ref}`).toBeDefined();
      expect(spec.components.schemas, `unresolved ref ${ref}`).toHaveProperty(name ?? "");
    }
  });

  it("gives every operation a responses object", async () => {
    const spec = (await (await getOpenApi(request("/api/v1/openapi.json"))).json()) as OpenApiDocument;
    const methods = ["get", "post", "patch", "delete", "put"];
    let operations = 0;
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        if (!methods.includes(method)) continue;
        operations += 1;
        expect(operation.responses, `${method.toUpperCase()} ${path}`).toBeDefined();
        expect(Object.keys(operation.responses).length, `${method.toUpperCase()} ${path}`).toBeGreaterThan(0);
      }
    }
    expect(operations).toBeGreaterThan(10);
  });
});

describe("GET /llms.txt", () => {
  it("lists the API endpoints and the real tournament directory", async () => {
    const response = await getLlmsTxt(request("/llms.txt"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/plain");
    const text = await response.text();

    expect(text).toContain("# OpenBracket");
    expect(text).toContain("## REST endpoints");
    expect(text).toContain(`${ORIGIN}/api/v1/players`);
    expect(text).toContain("/api/v1/players/{slug}");
    expect(text).toContain("/api/v1/tournaments/{slug}");
    expect(text).toContain("/api/v1/webhooks/{id}");
    // Non-link mutation lines are written with a mustache-style placeholder ({{slug}}).
    expect(text).toMatch(/DELETE https:\/\/openbrackets\.org\/api\/v1\/tournaments\/\{+slug\}+: remove a tournament\./);
    expect(text).toMatch(/PATCH https:\/\/openbrackets\.org\/api\/v1\/tournaments\/\{+slug\}+: partial update\./);
    expect(text).toContain("DELETE https://openbrackets.org/api/v1/webhooks/{id}");
    expect(text).toContain("text/markdown");

    expect(text).toContain("## Tournament directory");
    for (const seed of SEED_TOURNAMENTS) {
      expect(text).toContain(`[${seed.name}](${ORIGIN}/tournaments/${seed.slug})`);
    }
    for (const required of ["king-of-europe-2027", "pgl-major-singapore-2026", "dreamleague-season-30"]) {
      expect(text).toContain(`/tournaments/${required}`);
    }
    expect(text).not.toContain(TEST_SLUG);
  });
});
