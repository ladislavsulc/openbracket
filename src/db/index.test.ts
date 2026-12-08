import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";

const dataDir = mkdtempSync(path.join(tmpdir(), "openbracket-seed-"));
process.env.DATABASE_URL = `file:${path.join(dataDir, "seed.db")}`;

// A fresh module registry re-runs getDb() against the same database file,
// which is what a process restart does in production.
async function boot() {
  vi.resetModules();
  const index = await import("./index");
  await index.ensureDbReady();
  return {
    index,
    repository: await import("./repository"),
  };
}

afterAll(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

describe("once-ever tournament seeding", () => {
  it("seeds a fresh database with deterministic revision ids", async () => {
    const { repository } = await boot();
    const tournaments = await repository.listTournaments();
    expect(tournaments).toHaveLength(SEED_TOURNAMENTS.length);
    expect((await repository.listOrganizers()).length).toBeGreaterThan(0);
    const revisions = await repository.listRevisions(undefined, 500);
    expect(revisions.filter((r) => r.id.startsWith("seed-")).map((r) => r.id).sort()).toEqual(
      SEED_TOURNAMENTS.map((t) => `seed-${t.slug}`).sort()
    );
    expect(revisions.filter((r) => r.tournamentSlug === "king-of-europe-2027")).toHaveLength(1);
  });

  it("does not duplicate seed revisions when the same process boots again", async () => {
    const { index, repository } = await boot();
    const before = (await repository.listRevisions(undefined, 500)).length;
    await index.ensureDbReady();
    await index.getDb();
    expect((await repository.listRevisions(undefined, 500)).length).toBe(before);
    expect(await repository.listTournaments()).toHaveLength(SEED_TOURNAMENTS.length);
  });

  it("never resurrects tournaments that were all deleted", async () => {
    const { repository } = await boot();
    for (const tournament of await repository.listTournaments()) {
      expect(await repository.deleteTournament(tournament.slug)).toBe(true);
    }
    expect(await repository.listTournaments()).toEqual([]);

    const restarted = await boot();
    expect(await restarted.repository.listTournaments()).toEqual([]);
    const revisions = await restarted.repository.listRevisions(undefined, 500);
    expect(revisions.filter((r) => r.action === "delete")).toHaveLength(SEED_TOURNAMENTS.length);
  });

  it("does not re-seed existing data that predates the marker", async () => {
    const { index, repository } = await boot();
    const db = await index.getDb();
    const { siteMeta } = await import("./schema");
    const { eq } = await import("drizzle-orm");
    await db.delete(siteMeta).where(eq(siteMeta.key, "tournaments_seeded"));
    const before = (await repository.listRevisions(undefined, 500)).length;

    const restarted = await boot();
    expect((await restarted.repository.listTournaments())).toHaveLength(SEED_TOURNAMENTS.length);
    expect((await restarted.repository.listRevisions(undefined, 500)).length).toBe(before);
    const meta = await (await restarted.index.getDb()).select().from(siteMeta);
    expect(meta.some((row) => row.key === "tournaments_seeded")).toBe(true);
  });
});
