import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./index";
import { registrations as r } from "./schema";
import { playerKey } from "@/lib/aoe2/identity";
import type { Application, Entry, EntryReceipt } from "@/lib/registration";
import { editHash } from "@/lib/studio/access";
import type { TournamentRecord } from "@/lib/types";

const digest = (id: string, key: string) => editHash("entry:" + id + ":" + key);
const pending = (id: string) => and(eq(r.tournamentId, id), eq(r.status, "pending"));
const receipt = { id: r.id, status: r.status, createdAt: r.createdAt, decidedAt: r.decidedAt };
// SQLite assigns rowid on insert. Keep sign-up order for requests that
// arrive in the same millisecond, including when approving in bulk.
const queueOrder = [asc(r.createdAt), asc(sql`rowid`)] as const;
const entryFields = { id: r.id, createdAt: r.createdAt, payload: r.payload };

export async function getReceipt(eventId: string, key: string): Promise<EntryReceipt | undefined> {
  const db = await getDb();
  const [record] = await db
    .select(receipt)
    .from(r)
    .where(eq(r.keyHash, digest(eventId, key)))
    .limit(1);
  return record as EntryReceipt | undefined;
}

export async function fileEntry(t: TournamentRecord, application: Application, key: string) {
  const db = await getDb();
  const keyHash = digest(t.id, key);
  const identity = application.players
    .map((p) => (p.profile ? "de:" + p.profile : "handle:" + playerKey(p.name, t.game)))
    .sort();
  const fingerprint = editHash(JSON.stringify([t.id, t.game, identity]));
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cap = Math.max(64, t.participantCount * 2);
  // One conditional insert prevents a stale page, retries or concurrent
  // requests from creating duplicates or racing past the queue limit.
  const [created] = await db
    .insert(r)
    .select(
      sql`SELECT
      ${id}, ${t.id}, ${keyHash}, ${fingerprint}, ${JSON.stringify(application)}, 'pending', ${now}, NULL
    FROM tournaments WHERE id=${t.id} AND updated_at=${t.updatedAt}
      AND (SELECT COUNT(*) FROM registrations WHERE tournament_id=${t.id} AND status='pending') < ${cap}
      AND (SELECT COUNT(*) FROM registrations WHERE tournament_id=${t.id}) < ${cap * 8}
    `,
    )
    .onConflictDoNothing()
    .returning(receipt);
  if (created) return created;
  return getReceipt(t.id, key);
}

function decode({ id, createdAt, payload }: { id: string; createdAt: string; payload: string | null }): Entry {
  return { id, createdAt, application: JSON.parse(payload!) };
}

export async function listEntries(t: TournamentRecord, offset: number) {
  const db = await getDb();
  const [items, totals] = await db.batch([
    db
      .select(entryFields)
      .from(r)
      .where(pending(t.id))
      .orderBy(...queueOrder)
      .limit(50)
      .offset(offset),
    db.select({ n: count() }).from(r).where(pending(t.id)),
  ]);
  return { items: items.map(decode), pending: totals[0].n, stamp: t.updatedAt };
}

export async function selectedEntries(t: TournamentRecord, ids: string[]) {
  const db = await getDb();
  const rows = await db
    .select(entryFields)
    .from(r)
    .where(and(pending(t.id), inArray(r.id, ids)))
    .orderBy(...queueOrder);
  return rows.map(decode);
}

export async function withdrawEntry(eventId: string, key: string) {
  const db = await getDb();
  const [updated] = await db
    .update(r)
    .set({
      status: "withdrawn",
      decidedAt: new Date().toISOString(),
      payload: null,
      fingerprint: null,
    })
    .where(and(pending(eventId), eq(r.keyHash, digest(eventId, key))))
    .returning(receipt);
  return updated;
}

export async function declineEntries(t: TournamentRecord, ids: string[]) {
  const db = await getDb();
  // Materialize the choice once so a single withdrawn entry cancels the batch.
  const ready = sql`EXISTS (SELECT 1 FROM tournaments WHERE id=${t.id} AND updated_at=${t.updatedAt})
    AND (SELECT COUNT(*) FROM registrations WHERE tournament_id=${t.id} AND status='pending'
      AND id IN (SELECT value FROM json_each(${JSON.stringify(ids)})))=${ids.length}`;
  return db
    .update(r)
    .set({ status: "declined", decidedAt: new Date().toISOString(), payload: null, fingerprint: null })
    .where(and(pending(t.id), inArray(r.id, ids), ready))
    .returning({ id: r.id });
}
