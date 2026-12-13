import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "./[slug]/access/route";
import { PATCH as edit } from "./[slug]/route";
import {
  createTournament,
  getTournamentBySlug,
  listRevisions,
  TournamentConflict,
  updateTournament,
} from "@/db/repository";
import { issuePass, listPasses } from "@/db/scorekeepers";
import { editAccess, editHash } from "@/lib/studio/access";
import { editAccessApi, newEditKeyHeader } from "@/lib/studio/policy";
import { tournamentInputSchema, type TournamentRecord } from "@/lib/types";
import { knockout } from "@/lib/studio/bracket";

process.env.DATABASE_URL = "file::memory:";
const owner = "1a".repeat(32);
const next = "3f".repeat(32);
const editor = "site-review-credential";
const headers = (key: string): Record<string, string> =>
  key === editor ? { Authorization: "Bearer " + editor } : { "X-OpenBracket-Edit-Key": key };
let event: TournamentRecord;
const context = () => ({ params: Promise.resolve({ slug: event.slug }) });
const request = (key: string, replacement?: string, patch: Record<string, unknown> = {}) =>
  new Request("https://openbrackets.org" + editAccessApi(event.slug), {
    method: replacement === undefined ? "GET" : "PATCH",
    headers: new Headers({
      ...headers(key),
      "Content-Type": "application/json",
      ...(replacement && { [newEditKeyHeader]: replacement }),
    }),
    body:
      replacement === undefined
        ? undefined
        : JSON.stringify({ stamp: event.updatedAt, revokeScorekeepers: true, ...patch }),
  });
const check = (key: string) => GET(request(key), context());
const replace = (key: string, replacement = next, patch?: Record<string, unknown>) =>
  PATCH(request(key, replacement, patch), context());
async function create(protectedEvent = true, verified = false) {
  const participants = ["Ada", "Bo", "Cal", "Dee"].map((name) => ({ name, id: name, confirmed: true }));
  const value = tournamentInputSchema.parse({
    name: "Winter Cup",
    slug: "ownership-" + crypto.randomUUID(),
    game: "aoe2",
    summary: "Dueling on Arena.",
    qualificationModel: "open-qualifier",
    organizerSlug: "host",
    organizers: ["Host"],
    verifiedOrganizer: verified,
    startDate: "2091-02-02",
    endDate: "2091-03-03",
    participantCount: 4,
    participants,
    bracket: knockout(participants),
  });
  return createTournament(value, "Host", "create", protectedEvent ? editHash(owner) : undefined);
}
beforeEach(async () => {
  vi.stubEnv("OPENBRACKET_EDITOR_KEY", editor);
  event = await create();
});

describe("event key changes", () => {
  it("revokes existing keys and scorekeeper access without altering public details", async () => {
    const previous = await getTournamentBySlug(event.slug);
    const pass = await issuePass(event, "Score desk", 3);
    expect(pass).toBeTruthy();
    expect((await check(pass!.key)).status).toBe(403);
    expect((await replace(pass!.key)).status).toBe(403);
    expect(await (await check(owner)).json()).toEqual({
      access: "private",
      scorekeepers: 1,
      stamp: event.updatedAt,
    });
    const result = await replace(owner);
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    const receipt = await result.json();
    expect(receipt.stamp).not.toBe(event.updatedAt);
    expect(await getTournamentBySlug(event.slug)).toEqual({ ...previous, updatedAt: receipt.stamp });
    expect(await listPasses(event)).toEqual([]);
    expect((await check(owner)).status).toBe(403);
    expect((await replace(owner)).status).toBe(403);
    expect(await (await check(next)).json()).toEqual(receipt);
    expect(await editAccess(event)).toEqual({ type: "private", hash: editHash(next) });
    expect(
      (
        await edit(
          new Request("https://openbrackets.org", {
            method: "PATCH",
            headers: { "X-OpenBracket-Edit-Key": owner, "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Old access" }),
          }),
          context(),
        )
      ).status,
    ).toBe(403);
    await expect(
      updateTournament(event.slug, { name: "Earlier submit" }, "Old owner", "Update", event),
    ).rejects.toThrow(TournamentConflict);
    const revisions = await listRevisions(event.slug);
    expect(revisions).toHaveLength(2);
    for (const value of [next, owner, editHash(next), editHash(owner), pass!.key])
      expect(JSON.stringify({ receipt, revisions })).not.toContain(value);
  });
  it("requires a reviewer to assign the first owner even on an open event", async () => {
    for (const verified of [false, true]) {
      event = await create(false, verified);
      expect((await check(owner)).status).toBe(403);
      expect((await replace("")).status).toBe(403);
      expect((await replace(owner)).status).toBe(403);
      expect((await replace(editor)).status).toBe(200);
      expect((await check(next)).status).toBe(200);
      expect((await getTournamentBySlug(event.slug))?.verifiedOrganizer).toBe(verified);
    }
  });
  it("requires a fresh key, explicit confirmation and a current stamp", async () => {
    expect((await replace(owner, owner)).status).toBe(409);
    expect((await replace(owner, "")).status).toBe(400);
    expect((await replace(owner, "invalid")).status).toBe(400);
    expect((await replace(owner, next, { revokeScorekeepers: false })).status).toBe(400);
    expect((await replace(owner, next, { key: next })).status).toBe(400);
    expect((await replace(owner, next, { stamp: "2020-03-25T00:00:00Z" })).status).toBe(412);
    expect((await check(owner)).status).toBe(200);
    expect(await listRevisions(event.slug)).toHaveLength(1);
  });
  it("commits one rotation when two authorized sessions race and leaves unrelated events untouched", async () => {
    const other = await create();
    const competing = "b4".repeat(32);
    const responses = await Promise.all([replace(owner), replace(editor, competing)]);
    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await check(responses[0].ok ? next : competing)).status).toBe(200);
    expect(await listRevisions(event.slug)).toHaveLength(2);
    expect(await editAccess(other)).toEqual({ type: "private", hash: editHash(owner) });
    expect((await getTournamentBySlug(other.slug))?.updatedAt).toBe(other.updatedAt);
  });
});
