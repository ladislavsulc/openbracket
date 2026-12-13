import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import type { TournamentRecord } from "@/lib/types";
import type { SuggestedEdit } from "@/lib/studio/suggestions";
import { getDb } from "./index";
import { corrections as inbox, tournamentProposals as proposals } from "./schema";

export async function fileSuggestion(event: TournamentRecord, edit: SuggestedEdit) {
  const db = await getDb();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([event.id, edit]))
    .digest("hex");
  // Select under the expected version so a racing deletion or change leaves
  // no orphaned inbox item. A retry of the same edit returns the same receipt.
  const item = db
    .insert(inbox)
    .select(
      sql`SELECT
    ${id}, ${fingerprint}, 'Tournament', name, ${edit.summary}, ${edit.evidence}, 'pending', ${createdAt}, NULL
    FROM tournaments WHERE id=${event.id} AND updated_at=${edit.stamp}`,
    )
    .onConflictDoNothing({ target: inbox.fingerprint });
  const detail = db.insert(proposals).select(sql`SELECT
    id, ${event.id}, ${edit.stamp}, ${edit.actor}, ${JSON.stringify(edit.changes)}
    FROM corrections WHERE id=${id} AND fingerprint=${fingerprint}`);
  const receipt = db
    .select({ id: inbox.id, status: inbox.status })
    .from(inbox)
    .where(eq(inbox.fingerprint, fingerprint))
    .limit(1);
  const [, , rows] = await db.batch([item, detail, receipt]);
  return rows[0];
}

const columns = {
  id: inbox.id,
  evidence: inbox.evidence,
  summary: inbox.change,
  createdAt: inbox.createdAt,
  actor: proposals.actor,
  stamp: proposals.stamp,
};
function pending(event: TournamentRecord, id?: string) {
  return and(
    eq(proposals.tournamentId, event.id),
    eq(inbox.status, "pending"),
    id ? eq(inbox.id, id) : undefined,
  );
}

export async function listSuggestions(event: TournamentRecord) {
  const db = await getDb();
  return db
    .select(columns)
    .from(proposals)
    .innerJoin(inbox, eq(inbox.id, proposals.id))
    .where(pending(event))
    .orderBy(asc(inbox.createdAt))
    .limit(50);
}

export async function readSuggestion(event: TournamentRecord, id: string) {
  const db = await getDb();
  const [entry] = await db
    .select({ ...columns, changes: proposals.changes })
    .from(proposals)
    .innerJoin(inbox, eq(inbox.id, proposals.id))
    .where(pending(event, id))
    .limit(1);
  return entry ? { ...entry, changes: JSON.parse(entry.changes) as SuggestedEdit["changes"] } : null;
}

export async function declineSuggestion(event: TournamentRecord, id: string) {
  const db = await getDb();
  const [row] = await db
    .update(inbox)
    .set({ status: "declined", reviewedAt: new Date().toISOString() })
    .where(
      and(
        eq(inbox.id, id),
        eq(inbox.status, "pending"),
        sql`EXISTS (
      SELECT 1 FROM tournament_proposals WHERE id=${id} AND tournament_id=${event.id}
    )`,
      ),
    )
    .returning({ id: inbox.id, status: inbox.status });
  return row;
}
