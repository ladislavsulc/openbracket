import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST, PATCH, DELETE } from "./[slug]/registrations/route";
import { POST as publish } from "./route";
import { PATCH as edit } from "./[slug]/route";
import { getDb } from "@/db";
import { registrations as r } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  createTournament,
  getTournamentBySlug,
  updateTournament,
  deleteTournament,
  TournamentConflict,
  listRevisions,
} from "@/db/repository";
import { editHash } from "@/lib/studio/access";
import { tournamentInputSchema, type TournamentRecord, type TournamentInput } from "@/lib/types";
import { type Application, entryHeader, signupPath } from "@/lib/registration";
import { check, exportDraft, forNextEdition, inputOf, readDraft } from "@/lib/studio/draft";
import { diff } from "@/lib/studio/changes";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
process.env.DATABASE_URL = "file::memory:";

let t: TournamentRecord;
const owner = { "X-OpenBracket-Edit-Key": "43".repeat(32) };
const reviewer = { Authorization: "Bearer editorial-test" };
const key = (n = 1) => ({ [entryHeader]: n.toString(16).padStart(64, "0") });
const context = () => ({ params: Promise.resolve({ slug: t.slug }) });
const request = (method: string, body?: unknown, auth: Record<string, string> = {}, query = "") =>
  new Request("https://openbrackets.org" + signupPath(t.slug) + query, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...auth },
  });
const single = (name: string, profile?: number): Application => ({
  game: "aoe2",
  players: [{ name, profile, country: "CZ" }],
});
const post = (application: Application, n = 1, stamp = t.updatedAt) =>
  POST(request("POST", { application, stamp, consent: true }, key(n)), context());
const register = async (name: string, n: number) => {
  const result = await post(single(name), n);
  expect(result.status).toBe(202);
  return (await result.json()).id as string;
};
const read = (auth: Record<string, string>) => GET(request("GET", undefined, auth), context());
const accept = (ids: string[], auth: Record<string, string> = owner, stamp = t.updatedAt) =>
  PATCH(request("PATCH", { ids, status: "accepted", publish: true, stamp }, auth), context());
const decline = (ids: string[]) =>
  PATCH(request("PATCH", { ids, status: "declined", stamp: t.updatedAt }, owner), context());
const remove = (n: number) => DELETE(request("DELETE", undefined, key(n)), context());
const rows = async () => (await getDb()).select().from(r).where(eq(r.tournamentId, t.id));
const make = (extra: Partial<TournamentInput> = {}): TournamentInput =>
  tournamentInputSchema.parse({
    name: "Winter Cup",
    slug: "register-" + crypto.randomUUID(),
    game: "aoe2",
    summary: "Open doubles event.",
    qualificationModel: "open-qualifier",
    organizerSlug: "host",
    organizers: ["Host"],
    startDate: "2091-02-02",
    endDate: "2091-03-03",
    participantCount: 4,
    registration: { mode: "openbracket", deadline: "2091-02-01T10:00:00Z", instructions: "Bring a teammate." },
    ...extra,
  });
async function create(extra: Partial<TournamentInput> = {}) {
  return createTournament(make(extra), "Host", "create", editHash(owner["X-OpenBracket-Edit-Key"]));
}

beforeEach(async () => {
  vi.stubEnv("OPENBRACKET_EDITOR_KEY", "editorial-test");
  t = await create();
  after.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("organizer-controlled registration", () => {
  it("only publishes valid registration settings with a reviewer, and keeps unfinished drafts recoverable", async () => {
    expect((await publish(request("POST", make()))).status).toBe(400);
    expect((await publish(request("POST", make(), owner))).status).toBe(201);
    const invalid = {
      ...inputOf(t),
      registration: { mode: "external" as const, deadline: "", url: "http://" },
    };
    expect(readDraft(exportDraft(invalid)).registration).toEqual(invalid.registration);
    expect(check(invalid).errors).toContainEqual(expect.objectContaining({ field: "registration", step: 1 }));
    for (const url of [
      "https://user:pw@example.com",
      "https:malformed",
      "http://example.org",
      "javascript:bad",
    ])
      expect(
        tournamentInputSchema.safeParse({
          ...inputOf(t),
          registration: { ...t.registration, mode: "external", url },
        }).success,
      ).toBe(false);
    expect(
      (await edit(request("PATCH", { qualificationModel: "invitational" }, owner), context())).status,
    ).toBe(400);
    expect(
      (await edit(request("PATCH", { endDate: "2090-02-03", startDate: "2090-02-01" }, owner), context()))
        .status,
    ).toBe(400);
    expect(forNextEdition(t).registration).toBeUndefined();
    const external = { ...t.registration, mode: "external", url: "https://example.org/register" };
    expect((await edit(request("PATCH", { registration: external }, owner), context())).ok).toBe(true);
    t = (await getTournamentBySlug(t.slug))!;
    expect(t.registration).toEqual(external);
    expect(t.links).toEqual({});
    expect((await post(single("Lex"))).status).toBe(409);
    expect((await edit(request("PATCH", { registration: null }, owner), context())).ok).toBe(true);
    const cleared = (await getTournamentBySlug(t.slug))!;
    expect(cleared.registration).toBeUndefined();
    expect(diff(inputOf(t), inputOf(cleared))).toEqual({ registration: null });
  });

  it("keeps entrants private, scopes receipt keys and handles repeat requests", async () => {
    const before = await getTournamentBySlug(t.slug);
    const id = await register("Alicia", 1);
    expect((await post(single("Alicia"), 1)).status).toBe(200);
    expect((await post(single("alicia"), 2)).status).toBe(409);
    expect((await read({})).status).toBe(403);
    expect((await read(key(9))).status).toBe(404);
    const receipt = await read(key(1));
    expect(receipt.headers.get("cache-control")).toBe("no-store");
    expect(await receipt.json()).toEqual({
      id,
      status: "pending",
      createdAt: expect.any(String),
      decidedAt: null,
    });
    expect(await getTournamentBySlug(t.slug)).toEqual(before);
    const inbox = await (await read(owner)).json();
    expect(JSON.stringify(inbox)).not.toContain(key(1)[entryHeader]);
    expect(inbox.items[0].application).toEqual(single("Alicia"));
    expect(inbox.items[0].keyHash).toBeUndefined();
    expect(await (await read(reviewer)).json()).toEqual(inbox);
    expect((await rows())[0].keyHash).not.toBe(key(1)[entryHeader]);
    expect((await accept([id], key(1))).status).toBe(403);
    expect((await accept([id], {})).status).toBe(403);
    expect((await remove(9)).status).toBe(409);
    await deleteTournament(t.slug, "Host", t);
    expect(await rows()).toEqual([]);
    t = await create({ slug: t.slug });
    expect((await read(key(1))).status).toBe(404);
    expect((await accept([id])).status).toBe(412);
  });

  it("withdraws and declines without retaining personal fields or partially editing a batch", async () => {
    const one = await register("One", 1);
    const two = await register("Two", 2);
    const three = await register("Three", 3);
    expect((await remove(2)).status).toBe(200);
    expect((await decline([one, two])).status).toBe(412);
    expect((await accept([one, two])).status).toBe(412);
    await expect(
      updateTournament(
        t.slug,
        { participants: [{ id: "1", name: "One", confirmed: true }] },
        "Organizer",
        "Accept entries",
        t,
        { registrations: [one, two] },
      ),
    ).rejects.toBeInstanceOf(TournamentConflict);
    expect((await decline([one, three])).status).toBe(200);
    expect((await (await read(key(2))).json()).status).toBe("withdrawn");
    expect((await (await read(key(1))).json()).status).toBe("declined");
    expect((await (await read(key(3))).json()).status).toBe("declined");
    expect((await rows()).every((row) => !row.payload && !row.fingerprint)).toBe(true);
    expect((await getTournamentBySlug(t.slug))!.participants).toEqual([]);
    expect((await listRevisions(t.slug)).length).toBe(1);
    expect(after).not.toHaveBeenCalled();
    expect((await post(single("Two"), 4)).status).toBe(202);
  });

  it("keeps the submitted order when entries share a timestamp and UUID order is reversed", async () => {
    const db = await getDb();
    const ids = ["ffffffff-ffff-4fff-8fff-ffffffffffff", "00000000-0000-4000-8000-000000000000"];
    for (const [index, name] of ["First", "Second"].entries()) {
      const id = await register(name, index + 1);
      await db.update(r).set({ id: ids[index], createdAt: "2026-03-11T13:00:00.001Z" }).where(eq(r.id, id));
    }
    const queue = await (await read(owner)).json();
    expect(queue.items.map((row: { id: string }) => row.id)).toEqual(ids);
    expect((await accept([ids[1], ids[0]])).status).toBe(200);
    expect((await getTournamentBySlug(t.slug))!.participants.map((p) => p.name)).toEqual(["First", "Second"]);
  });

  it("rechecks capacity and identities when publishing and keeps the bracket intact", async () => {
    t = await create({
      participantCount: 2,
      bracket: [
        {
          id: "R1",
          title: "Final",
          bestOf: 5,
          matches: [
            {
              id: "f",
              roundId: "R1",
              order: 0,
              status: "pending",
              entrantA: { label: "TBD" },
              entrantB: { label: "TBD" },
              bestOf: 5,
            },
          ],
        },
      ],
    });
    const one = await register("Yo", 1);
    const two = await register("Wayne", 2);
    const three = await register("Phil", 3);
    expect((await accept([one, two, three])).status).toBe(409);
    expect((await accept([one, one])).status).toBe(400);
    expect((await accept([one, two], owner, "2020-04-04T00:00:00Z")).status).toBe(412);
    expect((await accept([one, two])).status).toBe(200);
    expect((await remove(1)).status).toBe(409);
    const latest = (await getTournamentBySlug(t.slug))!;
    expect(latest.bracket).toEqual(t.bracket);
    expect(latest.participants.map((p) => p.name)).toEqual(["Yo", "Wayne"]);
    expect((await listRevisions(t.slug)).length).toBe(2);
    expect(after).toHaveBeenCalledTimes(1);
    expect((await accept([three])).status).toBe(412);
    t = latest;
    expect((await accept([three])).status).toBe(409);
    expect((await post(single("Fourth"), 4)).status).toBe(409);
    expect((await (await read(key(1))).json()).status).toBe("accepted");
    expect((await rows()).filter((x) => x.payload)).toHaveLength(1);
  });

  it("requires consent, a current version and an open tournament with no contact fields", async () => {
    for (const name of ["name@test.com", "https://example.org", "111 222 333", "  "])
      expect((await post(single(name))).status).toBe(400);
    expect((await post(single("First"), 1, "2022-01-01T10:00:00Z")).status).toBe(412);
    expect(
      (await POST(request("POST", { application: single("First"), stamp: t.updatedAt }, key()), context()))
        .status,
    ).toBe(400);
    expect((await post({ game: "sc2", players: [{ name: "Player" }] })).status).toBe(409);
    expect((await post({ ...single("First"), team: "Team" })).status).toBe(409);
    for (const data of [
      { status: "cancelled" as const },
      { status: "completed" as const },
      { registration: undefined },
      { registration: { mode: "openbracket" as const, deadline: "2000-01-01T10:00:00Z" } },
    ]) {
      t = await create(data);
      expect((await post(single("First"))).status).toBe(409);
    }
    t = await create({ participants: [{ name: "Yo", id: "1", confirmed: true }] });
    expect((await post(single("Mr_Yo"))).status).toBe(409);
  });

  it("reviews team rosters, refuses duplicate accounts and preserves profile IDs", async () => {
    t = await create({ teamSize: 2 });
    const team: Application = {
      game: "aoe2",
      team: "Team One",
      players: [
        { name: "Alex", profile: 123 },
        { name: "Peter", profile: 345 },
      ],
    };
    expect((await post(single("Alex"))).status).toBe(409);
    expect((await post({ ...team, players: [team.players[0], { name: "Alias", profile: 123 }] })).status).toBe(
      409,
    );
    const item = await (await post(team)).json();
    expect((await accept([item.id], reviewer)).ok).toBe(true);
    t = (await getTournamentBySlug(t.slug))!;
    expect(t.participants[0].members?.[0]).toMatchObject({
      name: "Alex",
      role: "captain",
      profileUrl: "/games/aoe2/ladder?mode=rm_team&profile=123",
    });
    expect(
      (await post({ ...team, team: "New", players: [{ name: "Bob", profile: 123 }, { name: "Lisa" }] }, 2))
        .status,
    ).toBe(409);
  });
});
