import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import { GET as inbox, PATCH as decide } from "../../corrections/route";
import { pageApi } from "@/lib/note-links";
import type { PageProposal } from "@/lib/page-note";
import { noteTopics } from "@/lib/aoe2/note-pages.server";

process.env.DATABASE_URL = "file::memory:";
const editor = "test-key";
function request(method: string, body?: object, query = "", auth = false) {
  return new Request("https://openbrackets.org" + pageApi + query, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(auth && { Authorization: "Bearer " + editor }) },
  });
}
const view = (page: string) => GET(request("GET", undefined, "?page=" + encodeURIComponent(page)));
const snapshot = async (page: string) => (await view(page)).json();
const updates = async () => (await (await GET(request("GET"))).json()).updates as PageProposal[];
const submit = (body: object) => POST(request("POST", body));
const send = async (proposal: PageProposal) => {
  const res = await submit(proposal);
  const receipt = await res.json();
  expect(res.status, JSON.stringify(receipt)).toBe(202);
  return receipt;
};
const approve = (id: string) =>
  decide(request("PATCH", { id, status: "resolved", publishNote: true }, "", true));
const receipt = async (id: string) => (await inbox(request("GET", undefined, "?receipt=" + id))).json();
const proposal = (page: string): PageProposal => ({
  page,
  version: 0,
  reason: "Private explanation for the review queue.",
  note: {
    text: "Observed change during the previous season of this tournament.",
    sources: ["https://example.org/news", "https://example.org/archive"],
    spoilers: true,
  },
  publishConsent: true,
});
beforeEach(() => vi.stubEnv("OPENBRACKET_EDITOR_KEY", editor));

describe("reference notes", () => {
  it("only accepts public reference pages from the current site", async () => {
    expect(Object.keys(noteTopics).length).toBeGreaterThan(1800);
    expect(new Set(Object.values(noteTopics).map(([category]) => category))).toEqual(
      new Set(["Map", "Civilization", "Tech tree", "Tournament", "Country", "Team"]),
    );
    for (const path of [
      "/maps/arabia?foo=1",
      "/studio",
      "/games/aoe2/players/28",
      "/games/aoe2/tournaments/unknown",
      "__proto__",
      "/tournaments/event",
    ]) {
      expect((await view(path)).status).toBe(404);
      expect((await submit(proposal(path))).status).toBe(404);
    }
  });
  it("keeps editorial reasons private and exposes published text only after explicit approval", async () => {
    const input = proposal("/games/aoe2/civilizations/britons");
    const a = await send(input);
    expect(await send(input)).toEqual(a);
    expect(await receipt(a.id)).toEqual(a);
    expect(await snapshot(input.page)).toEqual({
      version: 0,
      page: input.page,
      title: "Britons",
      category: "Civilization",
      note: null,
      publishedAt: null,
    });
    expect(await updates()).not.toContainEqual(expect.objectContaining({ page: input.page }));
    expect((await inbox(request("GET"))).status).toBe(403);
    const queue = await (await inbox(request("GET", undefined, "", true))).json();
    expect(queue.items).toContainEqual(
      expect.objectContaining({
        id: a.id,
        change: input.reason,
        pageReview: { page: input.page, version: 0, note: input.note },
      }),
    );
    expect((await decide(request("PATCH", { id: a.id, status: "resolved", publishNote: true }))).status).toBe(
      403,
    );
    expect((await decide(request("PATCH", { id: a.id, status: "resolved" }, "", true))).status).toBe(400);
    expect((await approve(a.id)).status).toBe(200);
    const published = await snapshot(input.page);
    expect(published).toMatchObject({ version: 1, note: input.note });
    expect(JSON.stringify(published)).not.toContain(input.reason);
    expect((await updates()).find((n) => n.page === input.page)).toEqual({
      page: input.page,
      title: "Britons",
      category: "Civilization",
      publishedAt: published.publishedAt,
      version: 1,
    });
    const result = { id: a.id, status: "resolved", page: input.page };
    expect(await receipt(a.id)).toEqual(result);
    expect(await send(input)).toEqual({ id: a.id, status: "resolved" });
    expect((await approve(a.id)).status).toBe(409);
  });
  it("rejects stale approvals, tampered submissions, no-ops and declined proposals", async () => {
    const input = proposal("/maps/arabia");
    expect((await submit({ ...input, note: null, evidence: "https://example.org/1" })).status).toBe(400);
    const other = {
      ...input,
      note: { ...input.note!, text: "Alternate statement about this map and its recent history." },
    };
    const a = await send(input),
      b = await send(other);
    const races = await Promise.all([approve(a.id), approve(b.id)]);
    expect(races.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = races[0].status === 200 ? input : other;
    const loser = races[0].status === 200 ? b : a;
    expect(await snapshot(input.page)).toMatchObject({ version: 1, note: winner.note });
    expect((await submit({ ...winner, version: 1 })).status).toBe(400);
    expect((await submit({ ...input, reason: "Different explanation." })).status).toBe(409);
    expect((await decide(request("PATCH", { id: loser.id, status: "declined" }, "", true))).status).toBe(200);
    expect((await approve(loser.id)).status).toBe(409);
    expect(await receipt(loser.id)).toEqual({ id: loser.id, status: "declined" });
  });
  it("requires sources for a removal, supersedes versions and keeps removed text off the feed", async () => {
    const input = proposal("/games/aoe2/tournaments/915");
    expect((await approve((await send(input)).id)).status).toBe(200);
    const next = { ...input, version: 1, note: { ...input.note!, spoilers: false } };
    expect((await approve((await send(next)).id)).status).toBe(200);
    expect(await snapshot(input.page)).toMatchObject({ version: 2, note: next.note });
    expect((await updates()).filter((n) => n.page === input.page)).toHaveLength(1);
    const removal = { ...input, version: 2, note: null };
    expect((await submit(removal)).ok).toBe(false);
    const { id } = await send({ ...removal, evidence: "https://example.org/retraction" });
    expect((await approve(id)).status).toBe(200);
    expect(await snapshot(input.page)).toMatchObject({ version: 3, note: null });
    expect((await updates()).some((n) => n.page === input.page)).toBe(false);
  });
  it("requires consent, plain text, specific versions and public sources", async () => {
    const input = proposal("/games/aoe2/tournaments/915");
    for (const patch of [
      { publishConsent: false },
      { version: -1 },
      { status: "resolved" },
      { version: null },
      ...[
        { text: "short" },
        { text: "<script>alert('This is invalid')</script>" },
        { text: "Send your applications to address@example.org immediately." },
        { sources: [] },
        { sources: ["http://example.org"] },
        { sources: ["https://example.org", "https://example.org"] },
        { sources: ["https://token@example.org"] },
        { sources: ["javascript:alert(1)"] },
      ].map((n) => ({ note: { ...input.note, ...n } })),
    ])
      expect((await submit({ ...input, ...patch })).ok).toBe(false);
  });
});
