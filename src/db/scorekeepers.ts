import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, lte, sql } from "drizzle-orm";
import { editHash, validKey } from "@/lib/studio/access";
import { fixtureList, matchLabel, maxScorekeepers, scopeFor, type ScorePass } from "@/lib/studio/scoring";
import type { TournamentRecord, BracketMatch } from "@/lib/types";
import { getDb } from "./index";
import { scorekeepers as s } from "./schema";

const publicFields = {
  id: s.id,
  label: s.label,
  createdAt: s.createdAt,
  expiresAt: s.expiresAt,
  matchLabel: s.matchLabel,
  matchId: s.matchId,
};
const active = (t: TournamentRecord) =>
  and(eq(s.tournamentId, t.id), gt(s.expiresAt, new Date().toISOString()));

export async function listPasses(t: TournamentRecord): Promise<ScorePass[]> {
  const db = await getDb();
  return db.select(publicFields).from(s).where(active(t)).orderBy(desc(s.createdAt));
}

export async function findPass(t: TournamentRecord, key: string) {
  if (!validKey(key)) return null;
  const db = await getDb();
  const [result] = await db
    .select({ ...publicFields, matchScope: s.matchScope })
    .from(s)
    .where(and(active(t), eq(s.keyHash, editHash(key))))
    .limit(1);
  if (!result) return null;
  const { matchScope, ...pass } = result;
  if (pass.matchId) {
    const current = fixtureList(t).find((r) => r.match.id === pass.matchId);
    if (!current || scopeFor(t, current.match) !== matchScope) return null;
  }
  return pass;
}

export async function issuePass(t: TournamentRecord, label: string, hours: number, m?: BracketMatch) {
  const db = await getDb();
  const key = randomBytes(32).toString("hex");
  const now = new Date().toISOString();
  const expiry = new Date(Date.now() + hours * 3600000).toISOString();
  const scope = m ? scopeFor(t, m) : null;
  // Limit active access inside the insert itself. A concurrent edit must not
  // transfer this assignment to a new pairing or a new tournament.
  const [, created] = await db.batch([
    db.delete(s).where(and(eq(s.tournamentId, t.id), lte(s.expiresAt, now))),
    db
      .insert(s)
      .select(
        sql`SELECT
      ${crypto.randomUUID()}, ${t.id}, ${editHash(key)}, ${label}, ${m?.id ?? null}, ${m ? matchLabel(m) : null},
      ${scope}, ${now}, ${expiry}
      FROM tournaments WHERE id=${t.id} AND updated_at=${t.updatedAt}
      AND (SELECT COUNT(*) FROM scorekeepers WHERE tournament_id=${t.id}) < ${maxScorekeepers}
      `,
      )
      .returning(publicFields),
  ]);
  return created.length ? { pass: created[0], key } : null;
}

export async function revokePass(t: TournamentRecord, id: string) {
  const db = await getDb();
  const rows = await db
    .delete(s)
    .where(and(eq(s.tournamentId, t.id), eq(s.id, id)))
    .returning({ id: s.id });
  return rows.length > 0;
}
