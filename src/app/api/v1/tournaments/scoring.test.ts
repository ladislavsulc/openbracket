import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as access from "./[slug]/scorekeepers/route";
import * as scores from "./[slug]/scores/route";
import { PATCH } from "./[slug]/route";
import { GET as history } from "./[slug]/versions/route";
import {
  createTournament,
  deleteTournament,
  getTournamentBySlug,
  listRevisions,
  updateTournament,
  TournamentConflict,
} from "@/db/repository";
import { getDb } from "@/db";
import { scorekeepers, tournamentVersions } from "@/db/schema";
import { editHash } from "@/lib/studio/access";
import { scoreHeader, scoreApi, scoreAccessApi, recordResult, type ScorePass } from "@/lib/studio/scoring";
import { tournamentInputSchema, type TournamentRecord } from "@/lib/types";
import { knockout } from "@/lib/studio/bracket";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
process.env.DATABASE_URL = "file::memory:";
type Headers = Record<string, string>;
const owner = { "X-OpenBracket-Edit-Key": "33".repeat(32) };
const key = (value: string) => ({ [scoreHeader]: value });
let t: TournamentRecord;
const context = () => ({ params: Promise.resolve({ slug: t.slug }) });
const request = (method: string, headers: Headers, body?: unknown, admin = false) =>
  new Request("https://openbrackets.org" + (admin ? scoreAccessApi : scoreApi)(t.slug), {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const assign = (body: object, headers: Headers = owner) =>
  access.POST(
    request(
      "POST",
      headers,
      { hours: 4, label: "Stage one", stamp: t.updatedAt, matchId: "R1-1", ...body },
      true,
    ),
    context(),
  );
const issue = async (body: object = {}) => {
  const response = await assign(body);
  expect(response.status).toBe(201);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return (await response.json()) as { pass: ScorePass; key: string };
};
const update = (auth: Headers, body: object = {}) =>
  scores.POST(
    request("POST", auth, { stamp: t.updatedAt, matchId: "R1-1", status: "live", a: 1, b: 0, ...body }),
    context(),
  );
const read = (auth: Headers) => scores.GET(request("GET", auth), context());
const remove = (auth: Headers, id: string) => access.DELETE(request("DELETE", auth, { id }, true), context());
const list = (auth: Headers = owner) => access.GET(request("GET", auth, undefined, true), context());
const rows = async () => (await getDb()).select().from(scorekeepers).where(eq(scorekeepers.tournamentId, t.id));
async function prepare(protect = true) {
  const participants = ["Ada", "Bo", "Cal", "Dee"].map((name) => ({ name, id: name, confirmed: true }));
  const value = tournamentInputSchema.parse({
    name: "Winter Cup",
    slug: "score-" + crypto.randomUUID(),
    game: "aoe2",
    summary: "Dueling on Arena.",
    qualificationModel: "open-qualifier",
    organizerSlug: "host",
    organizers: ["Host"],
    startDate: "2091-02-02",
    endDate: "2091-03-03",
    participantCount: 4,
    participants,
    bracket: knockout(participants),
  });
  return createTournament(
    value,
    "Host",
    "create",
    protect ? editHash(owner["X-OpenBracket-Edit-Key"]) : undefined,
  );
}
beforeEach(async () => {
  t = await prepare();
  after.mockClear();
});

describe("expiring tournament score access", () => {
  it("keeps volunteer keys out of history and storage and refuses all other editor actions", async () => {
    expect((await assign({}, {})).status).toBe(403);
    const { pass, key: secret } = await issue();
    const auth = key(secret);
    expect(pass.matchLabel).toBe("Ada vs Dee");
    expect(secret).toMatch(/^[a-f0-9]{64}$/);
    expect((await rows())[0].keyHash).toBe(editHash(secret));
    expect((await list()).headers.get("cache-control")).toBe("no-store");
    expect(await (await list()).text()).not.toContain(secret);
    expect(await (await list()).text()).not.toContain(editHash(secret));
    expect((await list(auth)).status).toBe(403);
    expect((await assign({}, auth)).status).toBe(403);
    expect((await remove(auth, pass.id)).status).toBe(403);
    expect((await history(request("GET", auth), context())).status).toBe(403);
    expect(
      (await PATCH(request("PATCH", { "X-OpenBracket-Edit-Key": secret }, { name: "No" }), context())).status,
    ).toBe(403);
    expect((await read(auth)).status).toBe(200);
    expect((await read({})).status).toBe(403);
    expect((await update(auth, { matchId: "R1-2" })).status).toBe(403);
    expect((await update(auth, { actor: "Editor" })).status).toBe(400);
    expect((await update(auth, { ruling: { type: "forfeit", winner: "A" } })).status).toBe(400);
    expect((await update(auth, { entrantA: { label: "Other" } })).status).toBe(400);
    expect((await update(auth, { status: "completed" })).status).toBe(409);
    expect((await update(auth, { a: 2 })).status).toBe(409);
    expect((await update(auth)).status).toBe(200);
    const revisions = await listRevisions(t.slug);
    expect(revisions[0].actor).toBe("Scorekeeper · Stage one");
    expect(JSON.stringify(revisions)).not.toContain(secret);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("saves live games and advances the winner once, with a stale-write check and a locked finish", async () => {
    const auth = key((await issue()).key);
    const first = { map: "Arena", winner: "A", civsA: ["Britons"] };
    expect((await update(auth, { games: [{ map: "Arena", winner: "B" }] })).status).toBe(409);
    const before = t;
    t = (await (await update(auth, { games: [first] })).json()).tournament;
    expect(t.bracket[0].matches[0].status).toBe("live");
    expect((await update(auth, { games: [first] })).status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
    expect((await update(auth, { a: 2, status: "completed", stamp: before.updatedAt })).status).toBe(412);
    expect((await update(auth, { a: 2, status: "completed" })).status).toBe(409);
    const response = await update(auth, {
      a: 2,
      status: "completed",
      games: [first, { map: "Arabia", winner: "A" }],
    });
    expect(response.status).toBe(200);
    t = (await response.json()).tournament;
    expect(t.bracket[1].matches[0].entrantA.label).toBe("Ada");
    expect(t.bracket[0].matches[1]).toEqual(before.bracket[0].matches[1]);
    expect(t.status).toBe(before.status);
    expect(t.participants).toEqual(before.participants);
    expect((await update(auth)).status).toBe(409);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it("revocation between authentication and the batch prevents both a score and a public revision", async () => {
    const { pass, key: secret } = await issue();
    const { bracket } = recordResult(t, t.bracket[0].matches[0], {
      matchId: "R1-1",
      status: "live",
      a: 1,
      b: 0,
    });
    expect(bracket).toBeDefined();
    expect((await remove(owner, pass.id)).status).toBe(200);
    await expect(
      updateTournament(t.slug, { bracket }, "Stage", "Live", t, { scorekeeper: pass.id }),
    ).rejects.toBeInstanceOf(TournamentConflict);
    expect(await listRevisions(t.slug)).toHaveLength(1);
    expect(
      await (await getDb()).select().from(tournamentVersions).where(eq(tournamentVersions.tournamentId, t.id)),
    ).toHaveLength(0);
    expect((await update(key(secret))).status).toBe(403);
    expect((await getTournamentBySlug(t.slug))?.updatedAt).toBe(t.updatedAt);
    expect(after).not.toHaveBeenCalled();
  });

  it("fails closed after expiry, redrawing a match or replacing the tournament", async () => {
    const db = await getDb();
    const first = await issue();
    await db
      .update(scorekeepers)
      .set({ expiresAt: "2001-01-01T00:00:00.000Z" })
      .where(eq(scorekeepers.id, first.pass.id));
    expect((await read(key(first.key))).status).toBe(403);
    const second = await issue();
    const bracket = structuredClone(t.bracket);
    bracket[0].matches[0].entrantA.label = "Different";
    t = (await updateTournament(t.slug, { bracket }, "Host", "Redraw", t))!;
    expect((await update(key(second.key))).status).toBe(403);
    expect(await rows()).toHaveLength(1);
    await deleteTournament(t.slug, "Host", t);
    expect(await rows()).toHaveLength(0);
  });

  it("supports multi-match access, while protecting unplayed slots and organizer-only decisions", async () => {
    expect((await assign({ hours: 73 })).status).toBe(400);
    expect((await assign({ matchId: "R2-1" })).status).toBe(409);
    expect((await assign({ stamp: "2023-01-01T00:00:00Z" })).status).toBe(412);
    const auth = key((await issue({ matchId: undefined })).key);
    expect((await update(auth, { matchId: "R2-1" })).status).toBe(409);
    expect((await update(auth, { matchId: "R1-2", a: 2, b: 1, status: "completed" })).status).toBe(200);
    t = (await getTournamentBySlug(t.slug))!;
    expect((await update(owner, { matchId: "R1-1", a: 0, b: 2, status: "completed" })).status).toBe(200);
    t = (await getTournamentBySlug(t.slug))!;
    expect((await update(auth, { matchId: "R2-1" })).status).toBe(200);
    t = (await updateTournament(t.slug, { status: "cancelled" }))!;
    expect((await update(auth, { matchId: "R2-1" })).status).toBe(409);
    expect((await assign({})).status).toBe(409);
  });

  it("never extends an open legacy event to scorekeeper management without a reviewer", async () => {
    t = await prepare(false);
    expect((await list()).status).toBe(403);
    expect((await update(owner)).status).toBe(403);
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", "test-editor");
    try {
      expect((await assign({}, { Authorization: "Bearer test-editor" })).status).toBe(201);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
