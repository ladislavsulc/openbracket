import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import { POST as direct } from "../../players/route";
import { GET as inbox, PATCH as decide } from "../../corrections/route";
import { GET as readIndex } from "../../aoe2/local/route";
import { publishedProfile } from "@/db/profile-proposals";
import { nameAddress, profileChanges, type ProfileProposal } from "@/lib/profile-contribution";
import { contribution, profileBase, profileTarget, restoreFields } from "@/lib/studio/profile-draft";

process.env.DATABASE_URL = "file::memory:";
const editor = "test-key";
const request = (method: string, body?: object, credential = "", query = "") =>
  new Request("https://openbrackets.org" + profileChanges + query, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(credential && { Authorization: "Bearer " + credential }),
    },
    body: JSON.stringify(body),
  });
const receipt = async (id: string) => (await inbox(request("GET", undefined, "", "?receipt=" + id))).json();
const approve = (id: string) =>
  decide(request("PATCH", { id, status: "resolved", publishProfile: true }, editor));
let proposal: ProfileProposal;
beforeEach(() => {
  vi.stubEnv("OPENBRACKET_EDITOR_KEY", editor);
  proposal = {
    name: "Newcomer",
    slug: "aoe-profile-" + crypto.randomUUID(),
    team: "Northern Club",
    bio: "French player in the open division.",
    stamp: null,
    country: "France",
    website: "",
    evidence: "https://example.org/results",
    achievements: ["Regional cup"],
  };
});
const submit = async (entry: ProfileProposal) => {
  const result = await POST(request("POST", entry));
  expect(result.status).toEqual(202);
  return result.json() as Promise<{ id: string; status: string }>;
};

describe("player contributions", () => {
  it("reserves each named event appearance only for its approved player and releases it on removal", async () => {
    const key = "kings-gauntlet|Grubby";
    const lineupIds = [key];
    const other = { ...proposal, slug: "other-" + crypto.randomUUID() };
    expect((await POST(request("POST", { ...proposal, lineupIds: [key, key] }))).status).toBe(400);
    expect((await POST(request("POST", { ...proposal, lineupIds: ["kings-gauntlet|Hera"] }))).status).toBe(400);
    const first = await submit({ ...proposal, lineupIds });
    const second = await submit({ ...other, lineupIds });
    expect((await approve(first.id)).status).toBe(200);
    expect((await approve(second.id)).status).toBe(409);
    expect(await publishedProfile(other.slug)).toBeNull();
    const saved = await publishedProfile(proposal.slug);
    expect(saved?.links.lineupIds).toEqual(lineupIds);
    const local = await (await readIndex()).json();
    expect(local.profiles.find((p: { slug: string }) => p.slug === proposal.slug).lineupIds).toEqual(lineupIds);
    const duplicate = await direct(request("POST", { ...saved, slug: other.slug }, editor));
    expect(duplicate.status).toBe(409);
    const remove = await submit({ ...proposal, stamp: saved!.updatedAt, lineupIds: [] });
    expect((await approve(remove.id)).status).toBe(200);
    expect((await publishedProfile(proposal.slug))?.links.lineupIds).toBeUndefined();
    expect((await approve(second.id)).status).toBe(200);
  });

  it("keeps a reviewed DE profile separate from an unrelated handle", async () => {
    expect((await POST(request("POST", { ...proposal, rankedId: 199325 }))).status).toBe(409);
  });

  it("holds the profile until explicit editorial approval and publishes exactly one reviewed snapshot", async () => {
    const saved = await submit(proposal);
    expect(await submit(proposal)).toEqual(saved);
    expect(await publishedProfile(proposal.slug)).toBeNull();
    expect((await inbox(request("GET", undefined, "wrong"))).status).toBe(403);
    expect(await receipt(saved.id)).toEqual(saved);
    const review = await (await inbox(request("GET", undefined, editor))).json();
    expect(review.items.filter((item: { id: string }) => item.id === saved.id)).toEqual([
      expect.objectContaining({
        profile: {
          previous: null,
          next: expect.objectContaining({ country: "FR", countryName: "France", bio: proposal.bio }),
        },
      }),
    ]);
    expect((await decide(request("PATCH", { id: saved.id, status: "resolved" }, editor))).status).toEqual(400);
    expect(
      (await decide(request("PATCH", { id: saved.id, status: "resolved", publishProfile: true }))).status,
    ).toEqual(403);
    expect((await approve(saved.id)).status).toEqual(200);
    expect((await approve(saved.id)).status).toEqual(409);
    expect(await receipt(saved.id)).toEqual({ id: saved.id, status: "resolved", profile: proposal.slug });
    const { profile } = await (await GET(request("GET", undefined, "", "?slug=" + proposal.slug))).json();
    expect(profile).toMatchObject({ name: proposal.name, links: { sourceUrl: proposal.evidence } });
    expect((await submit(proposal)).status).toBe("resolved");
    expect((await direct(request("POST", profile))).status).toBe(403);
    const { profiles } = await (await readIndex()).json();
    expect(profiles).toContainEqual({
      slug: proposal.slug,
      name: proposal.name,
      team: proposal.team,
      country: "FR",
      reviewed: true,
    });
  });

  it("requires the archive identity, rejects unverified URLs, and preserves unrelated profile fields", async () => {
    const initial = (await publishedProfile("hera"))!;
    const original = { ...proposal, slug: "hera", name: "Hera", country: "CA", stamp: initial.updatedAt };
    expect((await POST(request("POST", original))).status).toBe(409);
    expect((await POST(request("POST", { ...original, eloId: 29 }))).status).toBe(400);
    expect(
      (await POST(request("POST", { ...original, eloId: 28, evidence: "http://example.org" }))).status,
    ).toBe(400);
    expect(
      (await POST(request("POST", { ...original, eloId: 28, website: "javascript:void(0)" }))).status,
    ).toBe(400);
    expect((await POST(request("POST", { ...original, eloId: 28, fullName: "Unknown" }))).status).toBe(400);
    expect(
      (await POST(request("POST", { ...proposal, slug: "aoe2-elo-9999999", eloId: 9999999 }))).status,
    ).toBe(404);
    const revised = await submit({ ...original, eloId: 28, team: "" });
    expect((await approve(revised.id)).status).toBe(200);
    const edited = (await publishedProfile("hera"))!;
    expect(edited.avatarUrl).toBe(initial.avatarUrl);
    expect(edited.links.twitch).toEqual(initial.links.twitch);
    expect(edited.fullName).toBe(initial.fullName);
    expect(edited.createdAt).toBe(initial.createdAt);
    expect(edited.team).toBeUndefined();
    expect(edited.updatedAt > initial.updatedAt).toBe(true);
    expect(
      (await POST(request("POST", { ...original, eloId: 28, bio: "Another version of the description." })))
        .status,
    ).toBe(409);
  });

  it("prevents concurrent approval from overwriting an editor or assigning a DE ID twice", async () => {
    const a = await submit({ ...proposal, rankedId: 9823339 });
    const b = await submit({ ...proposal, name: "Another person" });
    const c = await submit({ ...proposal, rankedId: 9823339, slug: proposal.slug + "-2" });
    expect((await approve(a.id)).status).toBe(200);
    expect((await approve(b.id)).status).toBe(409);
    expect((await approve(c.id)).status).toBe(409);
    expect(await receipt(b.id)).toEqual(b);
    expect(await receipt(c.id)).toEqual(c);
    expect((await publishedProfile(proposal.slug))?.name).toBe(proposal.name);
    expect(await publishedProfile(proposal.slug + "-2")).toBeNull();
  });

  it("keeps a decline final and limits a receipt to status", async () => {
    const item = await submit(proposal);
    expect((await decide(request("PATCH", { id: item.id, status: "declined" }, editor))).status).toBe(200);
    expect(await receipt(item.id)).toEqual({ id: item.id, status: "declined" });
    expect((await approve(item.id)).status).toBe(409);
    expect(await publishedProfile(proposal.slug)).toBeNull();
    expect((await inbox(request("GET", undefined, "", "?receipt=not-valid"))).status).toEqual(404);
  });

  it("restores local fields over unrelated updates and flags conflicting biography changes", () => {
    expect(nameAddress("Mr Yo")).toBe("mr-yo");
    expect(profileTarget("?elo=28").slug).toBe("hera");
    expect(profileTarget("?slug=aoe2-elo-124").elo).toBe(124);
    expect(() => profileTarget("?elo=28&slug=liereyy")).toThrow();
    const base = profileBase(profileTarget("?name=Calm&profile=788712"), null);
    const draft = { ...base.original, bio: "Local text", highlights: "\nFirst\n  \nSecond" };
    const snapshot = JSON.stringify({ original: base.original, entry: draft });
    const newBase = { ...base, original: { ...base.original, team: "New club", bio: "Published text" } };
    const restored = restoreFields(snapshot, newBase)!;
    expect(restored.conflicts).toEqual(["bio"]);
    expect(contribution(newBase, restored.entry)).toMatchObject({
      team: "New club",
      bio: "Local text",
      rankedId: 788712,
      achievements: ["First", "Second"],
    });
  });
});
