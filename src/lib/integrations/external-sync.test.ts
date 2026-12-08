import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { listWebhooks } from "@/db/repository";
import type { WebhookRecord } from "@/lib/types";
import {
  MATCHERINO_API_URL,
  MAX_JSON_BODY_BYTES,
  WEBHOOK_DELIVERY_HEADER,
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_EVENTS,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
  buildStreamLinks,
  checkWebhookUrl,
  dispatchWebhooks,
  fetchMatcherinoSummary,
  isPrivateHostname,
  isWebhookEvent,
  normalizeMatcherinoResponse,
  parseJsonBody,
  redactWebhookUrl,
  selectWebhooksForEvent,
  signWebhookPayload,
} from "./external-sync";

vi.mock("@/db/repository", () => ({ listWebhooks: vi.fn() }));

const SECRET = "whsec_test";

type FetchMock = Mock<typeof fetch>;

function mockFetch(impl: typeof fetch): FetchMock {
  return vi.fn(impl);
}

function makeWebhook(
  overrides: Partial<WebhookRecord> = {}
): WebhookRecord {
  return {
    id: "hook-1",
    url: "https://hooks.example.com/openbracket",
    events: ["tournament.created"],
    gameFilter: null,
    active: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const MATCHERINO_ENVELOPE = {
  status: 200,
  body: {
    id: 227509,
    title: "King of Europe",
    status: "ready",
    balance: 10000,
    updatedAt: "2026-12-05T20:22:37.441395Z",
    meta: { goal: 1500000, zone: "Europe/Brussels" },
    transactions: [
      { action: "donate", amount: 10000 },
      { action: "refund", amount: 500 },
    ],
  },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(listWebhooks).mockReset();
});

describe("buildStreamLinks", () => {
  it("normalizes full URLs into ordered badges", () => {
    expect(
      buildStreamLinks({
        website: "https://www.kingofeurope.site/",
        matcherinoId: "227509",
        matcherinoUrl: "https://matcherino.com/tournaments/227509/overview",
        twitch: "https://twitch.tv/twestaoe",
        youtube: "https://youtube.com/@TWestYT",
        discord: "https://discord.gg/openbracket",
      })
    ).toEqual([
      {
        kind: "twitch",
        label: "twestaoe",
        badge: "LIVE",
        url: "https://twitch.tv/twestaoe",
        handle: "twestaoe",
      },
      {
        kind: "youtube",
        label: "@TWestYT",
        badge: "VOD",
        url: "https://youtube.com/@TWestYT",
        handle: "@TWestYT",
      },
      {
        kind: "matcherino",
        label: "Matcherino #227509",
        badge: "FUND",
        url: "https://matcherino.com/tournaments/227509/overview",
        handle: "227509",
      },
      {
        kind: "discord",
        label: "Discord",
        badge: "CHAT",
        url: "https://discord.gg/openbracket",
      },
      {
        kind: "website",
        label: "kingofeurope.site",
        badge: "WEB",
        url: "https://www.kingofeurope.site/",
      },
    ]);
  });

  it("derives URLs from bare handles and ids", () => {
    expect(
      buildStreamLinks({
        twitch: "twestaoe",
        youtube: "@TWestYT",
        matcherinoId: "227509",
        discord: "openbracket",
        website: "kingofeurope.site/rules",
      })
    ).toEqual([
      expect.objectContaining({ kind: "twitch", url: "https://twitch.tv/twestaoe" }),
      expect.objectContaining({ kind: "youtube", url: "https://youtube.com/@TWestYT" }),
      expect.objectContaining({
        kind: "matcherino",
        url: "https://matcherino.com/tournaments/227509/overview",
      }),
      expect.objectContaining({ kind: "discord", url: "https://discord.gg/openbracket" }),
      expect.objectContaining({ kind: "website", url: "https://kingofeurope.site/rules" }),
    ]);
  });

  it("prefers an explicit Matcherino URL and keeps non-discord hosts out", () => {
    const links = buildStreamLinks({
      matcherinoId: "227509",
      matcherinoUrl: "matcherino.com/tournaments/227509/overview",
      discord: "https://discord.com/users/348078053043208192",
      youtube: "https://www.youtube.com/@redbullgaming/videos",
      twitch: "https://m.twitch.tv/redbull",
    });
    expect(links.map((link) => link.url)).toEqual([
      "https://twitch.tv/redbull",
      "https://youtube.com/@redbullgaming",
      "https://matcherino.com/tournaments/227509/overview",
      "https://discord.com/users/348078053043208192",
    ]);
    expect(links.find((link) => link.kind === "youtube")).toMatchObject({
      label: "@redbullgaming",
      handle: "@redbullgaming",
    });
  });

  it("drops unsafe or off-platform values and returns nothing for empty links", () => {
    expect(buildStreamLinks({})).toEqual([]);
    expect(
      buildStreamLinks({
        website: "javascript:alert(1)",
        twitch: "https://evil.example/twitch.tv/twestaoe",
        youtube: "https://vimeo.com/somevideo",
        discord: "https://evil.example/discord.gg/invite",
      })
    ).toEqual([]);
  });
});

describe("Matcherino summaries", () => {
  it("normalizes the public API envelope from cents to USD", () => {
    const summary = normalizeMatcherinoResponse(
      MATCHERINO_ENVELOPE,
      "227509",
      "2026-12-08T00:00:00.000Z"
    );
    expect(summary).toEqual({
      matcherinoId: "227509",
      ok: true,
      title: "King of Europe",
      status: "ready",
      balanceUsd: 100,
      goalUsd: 15000,
      contributionCount: 1,
      progressPercent: 0.7,
      updatedAt: "2026-12-05T20:22:37.441395Z",
      fetchedAt: "2026-12-08T00:00:00.000Z",
      error: null,
    });
  });

  it("falls back to donorCount and surfaces API errors", () => {
    expect(
      normalizeMatcherinoResponse(
        { status: 200, body: { balance: 5000, donorCount: 3, meta: { goal: 0 } } },
        "1"
      )
    ).toMatchObject({ ok: true, balanceUsd: 50, contributionCount: 3, progressPercent: null });
    expect(
      normalizeMatcherinoResponse(
        { status: 404, error: { message: "event not found" }, body: null },
        "999"
      )
    ).toMatchObject({ ok: false, error: "event not found", balanceUsd: null });
    expect(normalizeMatcherinoResponse("nope", "999")).toMatchObject({
      ok: false,
      error: "Matcherino returned no bounty data.",
    });
  });

  it("fetches the bounty endpoint with a timeout signal", async () => {
    const fetchImpl = mockFetch(async () => Response.json(MATCHERINO_ENVELOPE));
    const summary = await fetchMatcherinoSummary("227509", { fetchImpl });
    expect(summary).toMatchObject({ ok: true, balanceUsd: 100, contributionCount: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${MATCHERINO_API_URL}?id=227509`);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);
  });

  it("degrades without throwing on HTTP, network, and timeout failures", async () => {
    const httpFail = mockFetch(async () => new Response("boom", { status: 503 }));
    expect(await fetchMatcherinoSummary("227509", { fetchImpl: httpFail })).toMatchObject({
      ok: false,
      error: "Matcherino responded with HTTP 503.",
    });

    const networkFail = mockFetch(async () => {
      throw new Error("getaddrinfo ENOTFOUND api.matcherino.com");
    });
    expect(await fetchMatcherinoSummary("227509", { fetchImpl: networkFail })).toMatchObject({
      ok: false,
      error: "getaddrinfo ENOTFOUND api.matcherino.com",
    });

    const timeoutFail = mockFetch(async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    expect(await fetchMatcherinoSummary("227509", { fetchImpl: timeoutFail })).toMatchObject({
      ok: false,
      error: "The operation was aborted due to timeout",
    });

    const invalidId = mockFetch(async () => new Response(null, { status: 200 }));
    expect(await fetchMatcherinoSummary("not-an-id", { fetchImpl: invalidId })).toMatchObject({
      ok: false,
      error: "Invalid Matcherino bounty id.",
    });
    expect(invalidId).not.toHaveBeenCalled();
  });
});

describe("Webhook filtering and signing", () => {
  it("only selects active subscriptions matching the event and game filter", () => {
    const hooks = [
      makeWebhook({ id: "all" }),
      makeWebhook({ id: "aoe2", gameFilter: "aoe2" }),
      makeWebhook({ id: "sc2", gameFilter: "sc2" }),
      makeWebhook({ id: "inactive", active: false }),
      makeWebhook({ id: "other-event", events: ["tournament.updated"] }),
    ];
    expect(selectWebhooksForEvent(hooks, "tournament.created", "aoe2").map((h) => h.id)).toEqual([
      "all",
      "aoe2",
    ]);
    expect(selectWebhooksForEvent(hooks, "tournament.created").map((h) => h.id)).toEqual(["all"]);
    expect(selectWebhooksForEvent(hooks, "match.score_updated", "aoe2")).toEqual([]);
  });

  it("signs with HMAC-SHA256 over timestamp and raw body", () => {
    const rawBody = '{"event":"tournament.created"}';
    expect(signWebhookPayload(SECRET, 1700000000000, rawBody)).toBe(
      "sha256=c39daae114dc3d0436312191fa2d42af4c49b921c789134717232e82fdd22d9e"
    );
    const signature = signWebhookPayload(SECRET, 1700000000001, rawBody);
    expect(
      crypto.createHmac("sha256", SECRET).update(`1700000000001.${rawBody}`).digest("hex")
    ).toBe(signature.slice("sha256=".length));
    expect(signature).not.toBe(signWebhookPayload("other-secret", 1700000000001, rawBody));
  });

  it("knows the public event names", () => {
    expect(WEBHOOK_EVENTS).toEqual([
      "tournament.created",
      "tournament.updated",
      "match.score_updated",
    ]);
    expect(isWebhookEvent("tournament.created")).toBe(true);
    expect(isWebhookEvent("tournament.deleted")).toBe(false);
  });
});

describe("SSRF-safe webhook URLs", () => {
  it("rejects non-HTTPS, malformed, and credentialed URLs", () => {
    expect(checkWebhookUrl("http://hooks.example.com/x", { allowPrivate: false })).toEqual({
      ok: false,
      reason: "Webhook URLs must use https.",
    });
    expect(checkWebhookUrl("ftp://hooks.example.com/x").ok).toBe(false);
    expect(checkWebhookUrl("not a url").ok).toBe(false);
    expect(checkWebhookUrl("https://user:pass@hooks.example.com/x").ok).toBe(false);
  });

  it("rejects private, loopback, and link-local targets in any encoding", () => {
    const blocked = [
      "https://localhost:3000/hooks",
      "https://db.internal/hooks",
      "https://printer.local/hooks",
      "https://127.0.0.1/hooks",
      "https://2130706433/hooks",
      "https://0x7f000001/hooks",
      "https://10.0.0.5/hooks",
      "https://192.168.1.1/hooks",
      "https://172.16.0.1/hooks",
      "https://172.31.255.255/hooks",
      "https://169.254.169.254/latest/meta-data",
      "https://100.64.0.1/hooks",
      "https://0.0.0.0/hooks",
      "https://[::1]/hooks",
      "https://[::ffff:127.0.0.1]/hooks",
      "https://[fd00::1]/hooks",
      "https://[fe80::1]/hooks",
      "https://192.88.99.1/hooks",
      "https://127.0.0.1.nip.io/hooks",
      "https://10.0.0.1.sslip.io/hooks",
      "https://evil.localhost.localtest.me/hooks",
      "https://nip.io/hooks",
      "https://[2002:7f00:1::]/hooks",
      "https://[2002:c0a8:0101::]/hooks",
      "https://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/hooks",
      "https://[64:ff9b::7f00:1]/hooks",
      "https://[64:ff9b:1::a00:1]/hooks",
      "https://[100::1]/hooks",
      "https://[::127.0.0.1]/hooks",
      "https://[fc00::1]/hooks",
      "https://[::ffff:10.0.0.1]/hooks",
    ];
    for (const url of blocked) {
      expect(checkWebhookUrl(url, { allowPrivate: false }), url).toEqual({
        ok: false,
        reason: "Private, loopback, and link-local webhook targets are not allowed.",
      });
    }
    for (const hostname of ["localhost", "LOCALHOST.", "127.0.0.1", "[::1]", "10.1.2.3", "172.20.0.1", "192.168.0.1", "169.254.1.1", "100.100.1.1", "192.0.2.1", "198.18.0.1", "224.0.0.1", "metadata.google.internal", "192.88.99.5", "127.0.0.1.nip.io", "localtest.me", "x.sslip.io", "[2002::1]", "[2001::1]", "[64:ff9b::1]", "[100::1]", "[::ffff:192.168.1.1]", "[fe80::1]", "[fec0::1]"]) {
      expect(isPrivateHostname(hostname), hostname).toBe(true);
    }
  });

  it("allows public HTTPS targets", () => {
    for (const url of [
      "https://hooks.example.com/x",
      "https://8.8.8.8/hook",
      "https://172.32.0.1/hook",
      "https://100.128.0.1/hook",
      "https://[2606:4700::1111]/hook",
      "https://[2001:4860:4860::8888]/hook",
      "https://192.88.98.1/hook",
      "https://[::ffff:8.8.8.8]/hook",
    ]) {
      expect(checkWebhookUrl(url, { allowPrivate: false }), url).toEqual({ ok: true });
    }
    for (const hostname of ["hooks.example.com", "8.8.8.8", "172.32.0.1", "100.128.0.1", "[2606:4700::1111]", "localhost.example.com", "192.88.98.1", "nip.io.example.com", "[2001:4860:4860::8888]", "[::ffff:8.8.8.8]", "[2620:fe::fe]", "[2001:4860::1]"]) {
      expect(isPrivateHostname(hostname), hostname).toBe(false);
    }
  });

  it("redacts webhook URLs to origin plus the first path segment", () => {
    expect(redactWebhookUrl("https://hooks.example.com/openbracket/whsec_abc123?token=x")).toBe("https://hooks.example.com/openbracket/\u2022\u2022\u2022\u2022");
    expect(redactWebhookUrl("https://hooks.example.com:8443/openbracket")).toBe("https://hooks.example.com:8443/openbracket/\u2022\u2022\u2022\u2022");
    expect(redactWebhookUrl("https://hooks.example.com/openbracket/")).toBe("https://hooks.example.com/openbracket/\u2022\u2022\u2022\u2022");
    expect(redactWebhookUrl("https://hooks.example.com/?secret=1")).toBe("https://hooks.example.com/\u2022\u2022\u2022\u2022");
    expect(redactWebhookUrl("not a url")).toBe("\u2022\u2022\u2022\u2022");
    expect(redactWebhookUrl("https://hooks.example.com/openbracket/whsec_abc123")).not.toContain("whsec_abc123");
  });

  it("rejects JSON bodies over 1 MB before parsing", async () => {
    const oversized = JSON.stringify({ wikitext: "x".repeat(MAX_JSON_BODY_BYTES) });
    expect(Buffer.byteLength(oversized)).toBeGreaterThan(MAX_JSON_BODY_BYTES);
    const declared = await parseJsonBody(
      new Request("https://openbrackets.org/api/v1/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": String(MAX_JSON_BODY_BYTES + 1) },
        body: "{}",
      })
    );
    expect(declared.ok).toBe(false);
    expect(declared.ok ? null : declared.response.status).toBe(413);

    const streamed = await parseJsonBody(
      new Request("https://openbrackets.org/api/v1/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversized,
      })
    );
    expect(streamed.ok).toBe(false);
    expect(streamed.ok ? null : await streamed.response.json()).toEqual({
      error: "payload_too_large",
      message: "Request body must be 1 MB or smaller.",
    });

    const multibyte = await parseJsonBody(
      new Request("https://openbrackets.org/api/v1/tournaments", {
        method: "POST",
        body: JSON.stringify({ text: "\u0160".repeat(MAX_JSON_BODY_BYTES / 2) }),
      })
    );
    expect(multibyte.ok).toBe(false);

    const fits = await parseJsonBody(
      new Request("https://openbrackets.org/api/v1/tournaments", {
        method: "POST",
        headers: { "Content-Length": String(MAX_JSON_BODY_BYTES) },
        body: JSON.stringify({ ok: true }),
      })
    );
    expect(fits).toEqual({ ok: true, data: { ok: true } });

    const broken = await parseJsonBody(new Request("https://x.example", { method: "POST", body: "{" }));
    expect(broken.ok).toBe(false);
    expect(broken.ok ? null : broken.response.status).toBe(400);
  });

  it("enforces the production rule unless explicitly allowed", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(checkWebhookUrl("https://localhost:3000/hooks").ok).toBe(false);
    vi.stubEnv("OPENBRACKET_WEBHOOK_ALLOW_PRIVATE", "1");
    expect(checkWebhookUrl("https://localhost:3000/hooks")).toEqual({ ok: true });
    vi.stubEnv("NODE_ENV", "test");
    expect(checkWebhookUrl("https://localhost:3000/hooks")).toEqual({ ok: true });
  });
});

describe("dispatchWebhooks", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("POSTs signed deliveries only to matching active subscriptions", async () => {
    vi.stubEnv("OPENBRACKET_WEBHOOK_SECRET", SECRET);
    vi.mocked(listWebhooks).mockResolvedValue([
      makeWebhook({ id: "all", url: "https://hooks.example.com/all" }),
      makeWebhook({ id: "aoe2", url: "https://hooks.example.com/aoe2", gameFilter: "aoe2" }),
      makeWebhook({ id: "sc2", url: "https://hooks.example.com/sc2", gameFilter: "sc2" }),
      makeWebhook({ id: "inactive", url: "https://hooks.example.com/inactive", active: false }),
    ]);
    const fetchMock = mockFetch(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await dispatchWebhooks(
      "tournament.created",
      { slug: "king-of-europe-2027" },
      "aoe2"
    );

    expect(result).toEqual({ matched: 2, delivered: 2, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://hooks.example.com/all",
      "https://hooks.example.com/aoe2",
    ]);

    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("manual");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(headers[WEBHOOK_EVENT_HEADER]).toBe("tournament.created");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers[WEBHOOK_DELIVERY_HEADER]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
    expect(headers[WEBHOOK_SIGNATURE_HEADER]).toBe(
      signWebhookPayload(SECRET, Number(headers[WEBHOOK_TIMESTAMP_HEADER]), String(init?.body))
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      event: "tournament.created",
      sentAt: expect.any(String),
      data: { slug: "king-of-europe-2027" },
    });
  });

  it("omits the signature when no secret is configured", async () => {
    vi.stubEnv("OPENBRACKET_WEBHOOK_SECRET", "");
    vi.mocked(listWebhooks).mockResolvedValue([
      makeWebhook({ events: ["tournament.updated"] }),
    ]);
    const fetchMock = mockFetch(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await dispatchWebhooks("tournament.updated", { slug: "x" });

    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers[WEBHOOK_SIGNATURE_HEADER]).toBeUndefined();
    expect(headers[WEBHOOK_EVENT_HEADER]).toBe("tournament.updated");
  });

  it("never throws and reports failures for rejected, unsafe, or unreachable targets", async () => {
    vi.mocked(listWebhooks).mockResolvedValue([
      makeWebhook({
        id: "unsafe",
        url: "http://localhost:3000/hooks",
        events: ["match.score_updated"],
      }),
      makeWebhook({
        id: "down",
        url: "https://hooks.example.com/down",
        events: ["match.score_updated"],
      }),
    ]);
    vi.stubEnv("NODE_ENV", "production");
    const fetchMock = mockFetch(async () => {
      throw new Error("ECONNREFUSED");
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await dispatchWebhooks("match.score_updated", { slug: "x" });
    expect(result).toEqual({ matched: 2, delivered: 0, failed: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://hooks.example.com/down");

    vi.mocked(listWebhooks).mockRejectedValue(new Error("database is locked"));
    await expect(dispatchWebhooks("tournament.created", {})).resolves.toEqual({
      matched: 0,
      delivered: 0,
      failed: 0,
    });
  });
});
