import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as history } from "./[slug]/versions/route";
import { GET, PATCH, DELETE } from "./[slug]/route";
import { POST } from "./route";
import {
  getTournamentBySlug,
  listRevisions,
  updateTournament,
  deleteTournament,
  TournamentConflict,
} from "@/db/repository";
import { getDb } from "@/db";
import { siteMeta, tournamentVersions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ownerKey } from "@/lib/studio/access";

const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after }));
process.env.DATABASE_URL = "file::memory:";

let slug: string;
const secret = "31".repeat(32);
const headers = { "X-OpenBracket-Edit-Key": secret };
const context = () => ({ params: Promise.resolve({ slug }) });
function req(method: string, body?: unknown, extra: Record<string, string> = {}, query = "") {
  return new Request("https://openbrackets.org/api/v1/tournaments/" + slug + query, {
    method,
    headers: extra,
    body: JSON.stringify(body),
  });
}
function data() {
  return {
    slug,
    name: "Challenger Cup",
    organizerSlug: "open",
    organizers: ["Open"],
    summary: "Challengers on Arabia.",
    game: "aoe2",
    startDate: "2027-01-02",
    endDate: "2027-01-03",
  };
}

beforeEach(() => {
  slug = "test-studio-" + crypto.randomUUID();
  after.mockClear();
});

describe("Studio publishing", () => {
  it("keeps the key private in storage, responses and revisions and removes it when deleted", async () => {
    const created = await POST(req("POST", data(), headers));
    expect(created.status).toBe(201);
    const record = await created.json();
    const [stored] = await (
      await getDb()
    )
      .select()
      .from(siteMeta)
      .where(eq(siteMeta.key, ownerKey(record.id)));
    expect(stored.value).toHaveLength(64);
    expect(stored.value).not.toContain(secret);
    const editable = await GET(req("GET", undefined, {}, "?editing=1"), context());
    expect(editable.headers.get("cache-control")).toBe("no-store");
    expect(await editable.json()).toEqual({
      access: "private",
      tournament: expect.objectContaining({ name: record.name }),
    });
    for (const extra of [{} as Record<string, string>, { "X-OpenBracket-Edit-Key": "aa".repeat(32) }]) {
      expect((await PATCH(req("PATCH", { name: "Blocked" }, extra), context())).status).toBe(403);
      expect((await DELETE(req("DELETE", undefined, extra), context())).status).toBe(403);
    }
    const patch = await PATCH(req("PATCH", { name: "New cup", editSummary: "New title" }, headers), context());
    expect(patch.status).toBe(200);
    const read = await GET(req("GET"), context());
    const body = await read.text();
    expect(body).toContain("New title");
    expect(body).not.toContain(secret);
    expect(body).not.toContain(stored.value);
    expect((await DELETE(req("DELETE", undefined, headers), context())).status).toBe(200);
    expect(
      await (
        await getDb()
      )
        .select()
        .from(siteMeta)
        .where(eq(siteMeta.key, ownerKey(record.id))),
    ).toEqual([]);
  });

  it("recognizes private retries after a lost response without writing again or claiming an existing page", async () => {
    const created = await POST(req("POST", data(), headers));
    const retry = await POST(req("POST", data(), headers));
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual(await created.json());
    const changed = await POST(req("POST", { ...data(), name: "Changed after publishing" }, headers));
    expect(changed.status).toBe(409);
    expect((await changed.json()).error).toBe("already_published");
    for (const extra of [{}, { "X-OpenBracket-Edit-Key": "aa".repeat(32) }]) {
      const wrong = await POST(req("POST", data(), extra as Record<string, string>));
      expect(wrong.status).toBe(409);
      expect((await wrong.json()).error).toBe("conflict");
    }
    expect(await listRevisions(slug)).toHaveLength(1);
    expect(after).toHaveBeenCalledTimes(1);
    expect((await getTournamentBySlug(slug))?.name).toBe(data().name);
    slug += "-open";
    expect((await POST(req("POST", data()))).status).toBe(201);
    expect((await POST(req("POST", data(), headers))).status).toBe(409);
  });

  it("preserves the first writer, rejects stale saves and avoids no-op revisions or webhooks", async () => {
    const created = await POST(req("POST", data(), headers));
    const version = created.headers.get("etag")!;
    expect(version).toBeTruthy();
    const edit = { ...headers, "If-Match": version };
    const saved = await PATCH(req("PATCH", { summary: "First update." }, edit), context());
    expect(saved.status).toBe(200);
    expect(saved.headers.get("etag")).not.toBe(version);
    expect((await PATCH(req("PATCH", { summary: "Stale edit." }, edit), context())).status).toBe(412);
    expect((await DELETE(req("DELETE", undefined, edit), context())).status).toBe(412);
    const again = await PATCH(req("PATCH", { summary: "First update.", bracket: [] }, headers), context());
    expect(again.headers.get("etag")).toBe(saved.headers.get("etag"));
    expect((await getTournamentBySlug(slug))?.summary).toBe("First update.");
    expect(await listRevisions(slug)).toHaveLength(2);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it("checks the expected row version inside the transaction, even for simultaneous writes", async () => {
    await POST(req("POST", data(), headers));
    const base = (await getTournamentBySlug(slug))!;
    const edits = await Promise.allSettled(
      ["First", "Second"].map((name) => updateTournament(slug, { name }, name, name, base)),
    );
    expect(edits.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(edits.find((x) => x.status === "rejected")?.reason).toBeInstanceOf(TournamentConflict);
    await expect(deleteTournament(slug, "Late", base)).rejects.toBeInstanceOf(TournamentConflict);
    const revisions = await listRevisions(slug);
    expect(revisions).toHaveLength(2);
    expect(revisions[0].actor).toBe((await getTournamentBySlug(slug))?.name);
  });

  it("refuses self-verification and malformed keys", async () => {
    expect((await POST(req("POST", { ...data(), verifiedOrganizer: true }, headers))).status).toBe(403);
    expect((await POST(req("POST", data(), { "X-OpenBracket-Edit-Key": "invalid" }))).status).toBe(400);
    expect((await POST(req("POST", data(), headers))).status).toBe(201);
    expect((await PATCH(req("PATCH", { verifiedOrganizer: true }, headers), context())).status).toBe(403);
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", "test-reviewer");
    try {
      expect(
        (
          await PATCH(
            req("PATCH", { verifiedOrganizer: true }, { Authorization: "Bearer test-reviewer" }),
            context(),
          )
        ).status,
      ).toBe(200);
      expect((await PATCH(req("PATCH", { organizers: ["Someone else"] }, headers), context())).status).toBe(
        403,
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
describe("team announcements and lineups", () => {
  const members = [
    { name: "Yo", profileUrl: "/games/aoe2/players/19", role: "captain" },
    { name: "Rookie", profileUrl: "/games/aoe2/ladder?mode=rm_team&profile=19", role: "player" },
  ];
  const teams = [
    { name: "Black Forest", id: "a", members },
    { name: "Islands", id: "b" },
  ];

  it("creates a 2v2 with no entrants, adds lineups and cleans up both markers on delete", async () => {
    const created = await POST(req("POST", { ...data(), teamSize: 2 }, headers));
    expect(created.status).toBe(201);
    const start = (await getTournamentBySlug(slug))!;
    expect(start).toMatchObject({ teamSize: 2, participants: [] });
    const updated = await PATCH(req("PATCH", { participants: teams }, headers), context());
    expect(updated.status).toBe(200);
    expect(await getTournamentBySlug(slug)).toMatchObject({ teamSize: 2, participants: teams });
    expect((await PATCH(req("PATCH", { teamSize: null }, headers), context())).status).toBe(400);
    expect((await PATCH(req("PATCH", { teamSize: 4 }, headers), context())).status).toBe(200);
    const current = (await getTournamentBySlug(slug))!;
    expect(current.teamSize).toBe(4);
    await expect(updateTournament(slug, { teamSize: 3 }, "Test", "Stale", start)).rejects.toThrow(
      TournamentConflict,
    );
    await expect(updateTournament(slug, { teamSize: null }, "Test", "Stale", start)).rejects.toThrow(
      TournamentConflict,
    );
    expect((await getTournamentBySlug(slug))!.teamSize).toBe(4);
    expect(await listRevisions(slug)).toHaveLength(3);
    await deleteTournament(slug, "Test", current);
    const markers = await (await getDb()).select().from(siteMeta);
    expect(markers.some((row) => row.key.endsWith(current.id))).toBe(false);
  });

  it("validates the combined fields on both writes and allows an explicit switch back to singles", async () => {
    expect((await POST(req("POST", { ...data(), participants: teams }))).status).toBe(400);
    const duplicate = [...teams, { name: "Forest", id: "c", members: [{ name: "Mr_Yo" }] }];
    expect((await POST(req("POST", { ...data(), teamSize: 2, participants: duplicate }))).status).toBe(400);
    expect((await POST(req("POST", data()))).status).toBe(201);
    expect((await PATCH(req("PATCH", { teamSize: 2, participants: teams }), context())).status).toBe(200);
    expect((await PATCH(req("PATCH", { participants: duplicate }), context())).status).toBe(400);
    expect((await getTournamentBySlug(slug))!.teamSize).toBe(2);
    expect((await PATCH(req("PATCH", { teamSize: null, participants: [] }), context())).status).toBe(200);
    expect((await getTournamentBySlug(slug))!.teamSize).toBeUndefined();
  });
});

describe("Tournament version recovery", () => {
  const read = (key = headers as Record<string, string>, id?: string) =>
    history(req("GET", undefined, key, "/versions" + (id ? "?id=" + id : "")), context());

  it("saves the previous record once, scoped to this event and inaccessible to anonymous readers", async () => {
    await POST(req("POST", { ...data(), teamSize: 2 }, headers));
    const { tournament: created } = await (
      await GET(req("GET", undefined, {}, "?editing=1"), context())
    ).json();
    expect((await read({})).status).toBe(403);
    expect((await read({ "X-OpenBracket-Edit-Key": "ab".repeat(32) })).status).toBe(403);
    expect(await (await read()).json()).toEqual({ versions: [] });
    const result = await PATCH(
      req("PATCH", { name: "Final title", editSummary: "Changed title", teamSize: 3 }, headers),
      context(),
    );
    expect(result.status).toBe(200);
    await PATCH(req("PATCH", { name: "Final title" }, headers), context());
    await expect(updateTournament(slug, { name: "Late edit" }, "Other", "Late", created)).rejects.toThrow(
      TournamentConflict,
    );
    const list = await read();
    expect(list.headers.get("cache-control")).toBe("no-store");
    const { versions } = await list.json();
    expect(versions).toEqual([
      {
        id: expect.any(String),
        savedAt: created.updatedAt,
        changedAt: expect.any(String),
        actor: "Organizer",
        summary: "Changed title",
      },
    ]);
    const id = versions[0].id;
    const saved = await read(headers, id);
    expect(saved.headers.get("cache-control")).toBe("no-store");
    expect(await saved.json()).toEqual({ tournament: created });
    expect((await read({}, id)).status).toBe(403);
    const first = slug;
    slug += "-second";
    await POST(req("POST", data(), headers));
    expect((await read(headers, id)).status).toBe(404);
    slug = first;
    expect((await DELETE(req("DELETE", undefined, headers), context())).status).toBe(200);
    expect(
      await (
        await getDb()
      )
        .select()
        .from(tournamentVersions)
        .where(eq(tournamentVersions.tournamentId, created.id)),
    ).toEqual([]);
  });

  it("retains twenty snapshots per event and requires reviewer credentials for legacy open events", async () => {
    await POST(req("POST", data()));
    for (let i = 1; i <= 23; i++) await updateTournament(slug, { name: "Edition " + i });
    expect((await read()).status).toBe(403);
    const reviewer = crypto.randomUUID();
    vi.stubEnv("OPENBRACKET_EDITOR_KEY", reviewer);
    try {
      const auth = { Authorization: "Bearer " + reviewer };
      const { versions } = await (await read(auth)).json();
      expect(versions).toHaveLength(20);
      expect((await (await read(auth, versions[0].id)).json()).tournament.name).toBe("Edition 22");
      expect((await (await read(auth, versions.at(-1).id)).json()).tournament.name).toBe("Edition 3");
      expect(await listRevisions(slug)).toHaveLength(24);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
