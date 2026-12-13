import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST, PATCH } from "./[slug]/suggestions/route";
import { GET as inbox, PATCH as resolve } from "../corrections/route";
import {
  createTournament,
  getTournamentBySlug,
  updateTournament,
  deleteTournament,
  TournamentConflict,
  listRevisions,
} from "@/db/repository";
import { editHash } from "@/lib/studio/access";
import { tournamentInputSchema, type TournamentRecord } from "@/lib/types";
import { getDb } from "@/db";
import { eq } from "drizzle-orm";
import { tournamentVersions } from "@/db/schema";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
process.env.DATABASE_URL = "file::memory:";

let current: TournamentRecord;
const owner = { "X-OpenBracket-Edit-Key": "43".repeat(32) };
const reviewer = { Authorization: "Bearer editorial-test" };
const evidence = "https://example.org/public-results";
const ctx = (slug = current.slug) => ({ params: Promise.resolve({ slug }) });
const request = (method: string, body?: unknown, extra: Record<string, string> = {}, query = "") =>
  new Request("https://openbrackets.org/api/v1/tournaments/" + current.slug + "/suggestions" + query, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...extra },
  });
const suggestion = () => ({
  changes: { location: "Prague" },
  actor: "EditorFan",
  summary: "Venue confirmed",
  evidence,
  stamp: current.updatedAt,
});
const propose = async (data = suggestion()) => {
  const result = await POST(request("POST", data), ctx());
  expect(result.status).toBe(202);
  return (await result.json()).id as string;
};
const decision = (id: string) => ({ id, stamp: current.updatedAt, status: "resolved", publish: true });
const receipt = async (id: string) => (await inbox(request("GET", undefined, {}, "?receipt=" + id))).json();
async function create(protect = true, verified = false, slug = "review-" + crypto.randomUUID()) {
  return createTournament(
    tournamentInputSchema.parse({
      name: "Winter Cup",
      slug,
      organizerSlug: "host",
      organizers: ["Host"],
      summary: "Open doubles event.",
      game: "aoe2",
      verifiedOrganizer: verified,
      startDate: "2027-01-03",
      endDate: "2027-01-05",
    }),
    "Host",
    "create",
    protect ? editHash(owner["X-OpenBracket-Edit-Key"]) : undefined,
  );
}

beforeEach(async () => {
  vi.stubEnv("OPENBRACKET_EDITOR_KEY", "editorial-test");
  current = await create();
  after.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("reviewing proposed tournament edits", () => {
  it("only exposes status via a receipt, scopes private data, and deduplicates retries", async () => {
    const id = await propose();
    expect(await propose()).toBe(id);
    expect(await receipt(id)).toEqual({ id, status: "pending" });
    expect((await GET(request("GET"), ctx())).status).toBe(403);
    const list = await (await GET(request("GET", undefined, owner), ctx())).json();
    expect(list.items).toHaveLength(1);
    expect(list.items[0].changes).toBeUndefined();
    expect(list.items[0].evidence).toBe(evidence);
    const compare = await (await GET(request("GET", undefined, reviewer, "?id=" + id), ctx())).json();
    expect(compare.item.changes).toEqual({ location: "Prague" });
    expect(compare.current.location).toBe("Online");
    expect(compare.stamp).toBe(current.updatedAt);
    const other = await create();
    expect((await GET(request("GET", undefined, owner, "?id=" + id), ctx(other.slug))).status).toBe(409);
    expect((await PATCH(request("PATCH", { id, status: "declined" }, owner), ctx(other.slug))).status).toBe(
      409,
    );
    expect((await PATCH(request("PATCH", decision(id)), ctx())).status).toBe(403);
    expect(after).not.toHaveBeenCalled();
    const items = (await (await inbox(request("GET", undefined, reviewer))).json()).items;
    expect(items.find((i: { id: string }) => i.id === id)?.tournament).toBe(current.slug);
    expect((await resolve(request("PATCH", { id, status: "resolved" }, reviewer))).status).toBe(400);
  });

  it("publishes the exact diff, one public revision, one private snapshot and one notification", async () => {
    const id = await propose();
    expect(
      (await PATCH(request("PATCH", { id, status: "resolved", stamp: current.updatedAt }, owner), ctx()))
        .status,
    ).toBe(400);
    expect(
      (await PATCH(request("PATCH", { ...decision(id), changes: { location: "Nowhere" } }, reviewer), ctx()))
        .status,
    ).toBe(400);
    const result = await PATCH(request("PATCH", decision(id), owner), ctx());
    expect(result.status).toBe(200);
    expect(await receipt(id)).toEqual({ id, status: "resolved", tournament: current.slug });
    const updated = await getTournamentBySlug(current.slug);
    expect(updated?.location).toBe("Prague");
    expect(updated?.name).toBe(current.name);
    expect((await PATCH(request("PATCH", decision(id), owner), ctx())).status).toBe(409);
    const history = await listRevisions(current.slug);
    expect(history).toHaveLength(2);
    expect(history.some((r) => r.actor === "EditorFan" && r.summary === "Venue confirmed")).toBe(true);
    expect(JSON.stringify(history)).not.toContain(evidence);
    const db = await getDb();
    const versions = await db
      .select()
      .from(tournamentVersions)
      .where(eq(tournamentVersions.tournamentId, current.id));
    expect(versions).toHaveLength(1);
    expect(JSON.parse(versions[0].body).location).toBe("Online");
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("refuses a stale submission or approval and supports a later decline", async () => {
    const id = await propose();
    await updateTournament(current.slug, { location: "Brno" }, "Host", "New venue", current);
    expect((await POST(request("POST", suggestion()), ctx())).status).toBe(412);
    expect((await PATCH(request("PATCH", decision(id), owner), ctx())).status).toBe(412);
    expect((await getTournamentBySlug(current.slug))?.location).toBe("Brno");
    expect((await PATCH(request("PATCH", { id, status: "declined" }, owner), ctx())).status).toBe(200);
    expect(await receipt(id)).toEqual({ id, status: "declined" });
    expect(after).not.toHaveBeenCalled();
  });

  it("never applies a losing review, including the supplemental team-size row", async () => {
    const id = await propose();
    expect((await PATCH(request("PATCH", { id, status: "declined" }, reviewer), ctx())).status).toBe(200);
    await expect(
      updateTournament(current.slug, { teamSize: 3 }, "Fan", "Superseded", current, id),
    ).rejects.toThrow(TournamentConflict);
    expect(await listRevisions(current.slug)).toHaveLength(1);
    expect((await getTournamentBySlug(current.slug))?.teamSize).toBeUndefined();
    const db = await getDb();
    expect(
      await db.select().from(tournamentVersions).where(eq(tournamentVersions.tournamentId, current.id)),
    ).toHaveLength(0);
  });

  it("closes private edits on deletion and never hands them to the new owner of a slug", async () => {
    const id = await propose();
    await deleteTournament(current.slug, "Host", current);
    expect((await receipt(id)).status).toBe("declined");
    current = await create(true, false, current.slug);
    expect((await GET(request("GET", undefined, owner, "?id=" + id), ctx())).status).toBe(409);
    expect((await PATCH(request("PATCH", decision(id), owner), ctx())).status).toBe(409);
  });

  it("blocks metadata, invalid evidence, invalid dates, empty edits and verified host changes", async () => {
    current = await create(false, true);
    for (const changes of [
      { slug: "anything" },
      { verifiedOrganizer: false },
      { actor: "stealth" },
      { updatedAt: current.updatedAt },
      { endDate: "2027-01-02" },
      { location: "Online" },
      { participantCount: 0 },
      { teamSize: 10 },
      {},
    ]) {
      expect((await POST(request("POST", { ...suggestion(), changes }), ctx())).status).toBe(400);
    }
    expect(
      (await POST(request("POST", { ...suggestion(), changes: { organizers: ["Fake"] } }), ctx())).status,
    ).toBe(403);
    expect(
      (await POST(request("POST", { ...suggestion(), evidence: "javascript:void(0)" }), ctx())).status,
    ).toBe(400);
    const id = await propose();
    expect((await PATCH(request("PATCH", decision(id), reviewer), ctx())).status).toBe(200);
    expect((await getTournamentBySlug(current.slug))?.verifiedOrganizer).toBe(true);
    current = await create(false, false);
    expect((await GET(request("GET", undefined, owner), ctx())).status).toBe(403);
  });
});
