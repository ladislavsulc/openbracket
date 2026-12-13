import { pageData, pageScript, templatePath, viewFor } from "../../edge/render-data";
import { GET as organizers } from "../app/api/v1/organizers/route";
import { GET as maps } from "../app/api/v1/maps/route";
import { GET as mapRecord } from "../app/api/v1/maps/[slug]/route";
import { GET as players } from "../app/api/v1/players/route";
import { GET as playerRecord } from "../app/api/v1/players/[slug]/route";
import type { D1Database } from "@cloudflare/workers-types";
import type { Client } from "@libsql/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "./index";
import { createTournament, listTournaments } from "./repository";
import { tournamentInputSchema } from "../lib/types";
import { GET as detail } from "../app/api/v1/tournaments/[slug]/route";
import { GET as list } from "../app/api/v1/tournaments/route";
import { GET as local } from "../app/api/v1/aoe2/local/route";
import { readPublicData } from "../../edge/public-data";

process.env.DATABASE_URL = "file::memory:";
let db: D1Database;

beforeAll(async () => {
  const { $client } = (await getDb()) as unknown as { $client: Client };
  function prepare(sql: string) {
    let args: string[] = [];
    return {
      bind(...values: string[]) {
        args = values;
        return this;
      },
      async first(key: string) {
        return (await $client.execute({ sql, args })).rows[0]?.[key] ?? null;
      },
      async all() {
        return { results: (await $client.execute({ sql, args })).rows };
      },
    };
  }
  db = {
    prepare,
    batch: (queries: ReturnType<typeof prepare>[]) => Promise.all(queries.map((q) => q.all())),
  } as unknown as D1Database;
  const [event] = await listTournaments({ game: "aoe2" });
  const input = tournamentInputSchema.parse({ ...event, slug: "editor-private", verifiedOrganizer: false });
  await createTournament(input, "Test", "create", "12".repeat(32));
  await createTournament({
    ...input,
    slug: "duos-parity",
    teamSize: 2,
    bracket: [],
    participants: [{ id: "pair", name: "Team", confirmed: true, members: [{ name: "Duo entrant" }] }],
  });
});

afterEach(() => vi.unstubAllEnvs());

const req = (path: string) => new Request("https://openbrackets.org/api/v1/" + path);
async function compare(request: Request, original: Response) {
  const actual = await readPublicData(request, db);
  expect(actual?.status).toBe(original.status);
  for (const header of ["etag", "cache-control", "vary", "content-type", "access-control-allow-origin"])
    expect(actual?.headers.get(header)).toEqual(original.headers.get(header));
  expect(await actual?.json()).toEqual(await original.json());
}

describe("Cloudflare read paths match the app", () => {
  it("only sends summary information to the organizer workspace", async () => {
    const request = req("organizers");
    await compare(request, await organizers());
    const data = await (await organizers()).json();
    expect(data.organizers.length).toBeGreaterThan(0);
    expect(
      data.tournaments.every(
        (t: Record<string, unknown>) =>
          typeof t.entrants === "number" &&
          typeof t.rounds === "number" &&
          !("participants" in t) &&
          !("bracket" in t) &&
          !("id" in t),
      ),
    ).toBe(true);
  });
  it.each(["", "?game=aoe2", "?status=upcoming&tier=A", "?q=hera", "?game=aoe2&game=sc2", "?game=&tier="])(
    "directory %s",
    async (query) => {
      const request = req("tournaments" + query);
      await compare(request, await list(request));
    },
  );

  it.each(["", "?game=aoe2", "?q=hera", "?region=Europe", "?game=sc2"])("directories %s", async (query) => {
    for (const [type, handler] of [
      ["maps", maps],
      ["players", players],
    ] as const) {
      const request = req(type + query);
      await compare(request, await handler(request));
    }
  });

  it.each(["players/hera", "players/yo", "players/missing", "maps/arabia", "maps/missing"])(
    "profile %s",
    async (path) => {
      const [kind, slug] = path.split("/");
      const request = req(path);
      const handler = kind === "players" ? playerRecord : mapRecord;
      await compare(request, await handler(request, { params: Promise.resolve({ slug }) }));
    },
  );

  it("checks a live event’s ETag without a response body from D1", async () => {
    const [event] = await listTournaments();
    const request = new Request(req("tournaments/" + event.slug + "?editing=1"), { method: "HEAD" });
    const version = await readPublicData(request, db);
    expect(version?.headers.get("etag")).toBe(JSON.stringify(event.updatedAt));
    expect(version?.headers.get("cache-control")).toBe("no-store");
  });

  it("builds safe public page payloads from the current revision", async () => {
    const origin = "https://openbrackets.org";
    const view = (path: string) => pageData(new URL(path, origin), db, "2026-12-12", { "915": 14 });
    expect((await view("/tournaments/the-garrison-2026"))?.props).toMatchObject({
      coverage: { id: 915, recorded: 14 },
      tournament: { slug: "the-garrison-2026" },
    });
    const home = await view("/");
    expect(home?.props).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({
          tournament: expect.objectContaining({ slug: "the-garrison-2026", hasBracket: true }),
        }),
      ]),
    });
    expect(pageScript(home!)).not.toContain('"bracket":');
    const privateEvent = await view("/tournaments/editor-private");
    expect(privateEvent?.props).toMatchObject({ tournament: { slug: "editor-private" } });
    expect(pageScript(privateEvent!)).not.toContain("12".repeat(32));
    expect((await view("/embed/editor-private?theme=light"))?.props).toMatchObject({
      query: { theme: "light" },
    });
    expect((await view("/maps/arabia"))?.props).toMatchObject({ map: { name: "Arabia" } });
    expect((await view("/players/hera"))?.props).toMatchObject({ player: { name: "Hera" } });
    expect((await view("/players/yo"))?.canonical).toBe("/players/mr-yo");
    expect(await view("/players/unknown-person")).toBeNull();
    expect(viewFor("/studio/review")).toBeNull();
    expect(viewFor("/games/aoe2/players/28")).toBeNull();
    expect(viewFor("/games/anything")).toBeNull();
    expect(templatePath(new URL("/maps/arabia", origin))).toBe("/maps/ob-template");
    const hostile = "</script><h2>Unexpected tag</h2>";
    const script = pageScript({ ...privateEvent!, title: hostile });
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(script).not.toContain("<h2>");
    expect(JSON.parse(script.slice(script.indexOf(">") + 1, -9)).title).toBe(hostile);
  });

  it("uses the same organizer links and scores", async () => {
    await compare(req("aoe2/local"), await local());
  });

  it.each([false, true])(
    "matches private, verified, public and missing records, reviewer configured %s",
    async (configured) => {
      vi.stubEnv("OPENBRACKET_EDITOR_KEY", configured ? "local-test" : "");
      const slugs = [...(await listTournaments()).map((t) => t.slug), "does-not-exist"];
      for (const slug of slugs) {
        for (const query of ["", "?editing=1"]) {
          const request = req("tournaments/" + slug + query);
          await compare(request, await detail(request, { params: Promise.resolve({ slug }) }));
        }
      }
    },
  );

  it("leaves mutations, Markdown and invalid filters to the full route handlers", async () => {
    for (const path of [
      "tournaments?status=fake",
      "tournaments?game=aoe3",
      "tournaments?q=%20",
      "tournaments/example?format=markdown",
      "tournaments/example/ical",
      "corrections",
    ])
      expect(await readPublicData(req(path), db)).toBeUndefined();
    for (const method of ["POST", "PATCH", "DELETE", "OPTIONS"])
      expect(await readPublicData(new Request(req("tournaments/example"), { method }), db)).toBeUndefined();
  });
});
