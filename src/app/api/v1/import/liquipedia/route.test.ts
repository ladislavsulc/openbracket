import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const WIKITEXT = `{{Infobox league|name=Spring Cup 2027|game=aoe2|prizepool=500|startdate=2027-03-05|enddate=2027-03-07}}`;

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("https://openbrackets.org/api/v1/import/liquipedia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/v1/import/liquipedia", () => {
  it("returns 400 invalid_liquipedia_url for malformed percent-encoding instead of 500", async () => {
    const response = await post({ url: "https://liquipedia.net/ageofempires/100%_Cup" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_liquipedia_url",
      message:
        "Enter a valid liquipedia.net tournament URL for ageofempires, starcraft2, counterstrike, dota2, or valorant.",
    });
  });

  it("fetches upstream with a 10s timeout and reports timeouts as 504", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await post({ url: "https://liquipedia.net/ageofempires/Spring_Cup/2027" });
    expect(response.status).toBe(504);
    expect(await response.json()).toMatchObject({ error: "upstream_timeout" });
    const [, init] = fetchMock.mock.calls[0];
    expect(String(fetchMock.mock.calls[0][0])).toContain("liquipedia.net/ageofempires/api.php");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("maps upstream failures to apiError codes and passes wikitext through", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>cooldown</html>", { status: 200, headers: { "content-type": "text/html" } }))
    );
    const rateLimited = await post({ url: "https://liquipedia.net/ageofempires/Spring_Cup/2027" });
    expect(rateLimited.status).toBe(503);
    expect(await rateLimited.json()).toMatchObject({ error: "upstream_unavailable" });

    const ok = await post({ wikitext: WIKITEXT, gameFallback: "aoe2" });
    expect(ok.status).toBe(200);
    const payload = (await ok.json()) as { draft: { slug: string }; sourceUrl: string | undefined };
    expect(payload.draft.slug).toBe("spring-cup-2027");
    expect(payload.sourceUrl).toBeUndefined();
  });
});
