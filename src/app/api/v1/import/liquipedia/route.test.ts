import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

process.env.DATABASE_URL = "file::memory:";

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

  it("enriches missing entrant flags from OpenBracket same-game players and Liquipedia player pages", async () => {
    const tournamentWikitext = [
      "{{Infobox league|name=Nacho's Fast Speed|game=aoe2|prizepool=2000|sdate=2026-12-03|edate=2026-12-10}}",
      "Fast-speed Age of Empires II invitational.",
      "{{ParticipantTable",
      "|p1=Hera|p1seed=1",
      "|p2=Barles|p2seed=14",
      "|p3=Kingstone|p3seed=21",
      "|p4=Dark|p4seed=18",
      "}}",
      "{{Bracket|Bracket/4",
      "|R1M1={{Match|bestof=5|opponent1={{SoloOpponent|Hera}}|opponent2={{SoloOpponent|Barles}}}}",
      "|R1M2={{Match|bestof=5|opponent1={{SoloOpponent|Kingstone}}|opponent2={{SoloOpponent|Dark}}}}",
      "}}",
    ].join("\n");

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("titles=Nacho")) {
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                "1": {
                  title: "Nacho's Fast Speed",
                  revisions: [{ slots: { main: { "*": tournamentWikitext } } }],
                },
              },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          query: {
            redirects: [{ from: "Kingstone", to: "KingstoNe" }],
            pages: {
              "10": {
                title: "Barles",
                revisions: [{ slots: { main: { "*": "{{Infobox player|id=Barles|country=Poland}}" } } }],
              },
              "11": {
                title: "KingstoNe",
                revisions: [{ slots: { main: { "*": "{{Infobox player|id=KingstoNe|country=Mexico}}" } } }],
              },
              "12": {
                title: "Dark",
                revisions: [{ slots: { main: { "*": "{{Infobox player|id=Dark|country=Russia}}" } } }],
              },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await post({
      url: "https://liquipedia.net/ageofempires/Nacho's_Fast_Speed",
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      draft: {
        participants: Array<{ name: string; country?: string }>;
        bracket: Array<{
          matches: Array<{
            entrantA: { label: string; country?: string };
            entrantB: { label: string; country?: string };
          }>;
        }>;
      };
    };

    const byName = new Map(payload.draft.participants.map((p) => [p.name, p.country]));
    // Hera resolved from OpenBracket AoE2 directory; Barles, Kingstone (via redirect),
    // and AoE2 Dark (NOT SC2 Dark/KR!) resolved from Liquipedia player pages.
    expect(byName.get("Hera")).toBe("CA");
    expect(byName.get("Barles")).toBe("PL");
    expect(byName.get("Kingstone")).toBe("MX");
    expect(byName.get("Dark")).toBe("RU");

    const matches = payload.draft.bracket[0]?.matches ?? [];
    expect(matches[0]?.entrantA.country).toBe("CA");
    expect(matches[0]?.entrantB.country).toBe("PL");
    expect(matches[1]?.entrantA.country).toBe("MX");
    expect(matches[1]?.entrantB.country).toBe("RU");
  });
});
