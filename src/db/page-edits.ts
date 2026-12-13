import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Category } from "@/lib/corrections";
import type { PageNote, PageProposal } from "@/lib/page-note";
import type { AppDb } from "./index";
import { corrections, pageEdits } from "./schema";

export async function publishedNote(db: AppDb, page: string) {
  const [row] = await db
    .select({ base: pageEdits.base, publishedAt: pageEdits.publishedAt, payload: pageEdits.payload })
    .from(pageEdits)
    .where(and(eq(pageEdits.page, page), isNotNull(pageEdits.publishedAt)))
    .orderBy(desc(pageEdits.base))
    .limit(1);
  return {
    version: row ? row.base + 1 : 0,
    publishedAt: row?.publishedAt ?? null,
    note: (row ? JSON.parse(row.payload) : null) as PageNote | null,
  };
}

// A published removal is a version as well. Never expose a superseded
// version when finding current updates, even if a note has been removed.
export function recentNotes(db: AppDb) {
  return db
    .select({ page: pageEdits.page, version: sql<number>`base+1`, publishedAt: pageEdits.publishedAt })
    .from(pageEdits)
    .where(
      sql`published_at IS NOT NULL AND payload != 'null' AND NOT EXISTS
      (SELECT 1 FROM page_edits newer WHERE newer.page=page_edits.page
       AND newer.published_at IS NOT NULL AND newer.base>page_edits.base)`,
    )
    .orderBy(desc(pageEdits.publishedAt))
    .limit(30);
}

export async function proposeNote(
  db: AppDb,
  input: PageProposal,
  topic: [Category, string],
  fingerprint: string,
) {
  const [category, subject] = topic;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const evidence = input.evidence ?? input.note!.sources[0];
  const item = db
    .insert(corrections)
    .select(
      sql`SELECT
    ${id}, ${fingerprint}, ${category}, ${subject}, ${input.reason}, ${evidence}, 'pending', ${createdAt}, NULL
    WHERE ${input.version}=COALESCE((SELECT MAX(base)+1 FROM page_edits
      WHERE page=${input.page} AND published_at IS NOT NULL),0)`,
    )
    .onConflictDoNothing({ target: corrections.fingerprint });
  const detail = db.insert(pageEdits)
    .select(sql`SELECT id,${input.page},${input.version},${JSON.stringify(input.note)},NULL
    FROM corrections WHERE id=${id} AND fingerprint=${fingerprint}`);
  await db.batch([item, detail]);
}

// Both statements run in one transaction on D1 and SQLite. A second review,
// concurrent decline, or changed base version must never publish a stale edit.
export async function approveNote(db: AppDb, id: string) {
  const time = new Date().toISOString();
  const publication = db
    .update(pageEdits)
    .set({ publishedAt: time })
    .where(
      sql`id=${id} AND published_at IS NULL
      AND EXISTS (SELECT 1 FROM corrections WHERE id=${id} AND status='pending')
      AND base=COALESCE((SELECT MAX(earlier.base)+1 FROM page_edits earlier
        WHERE earlier.page=page_edits.page AND earlier.published_at IS NOT NULL),0)`,
    )
    .returning({ page: pageEdits.page });
  const acceptance = db
    .update(corrections)
    .set({ status: "resolved", reviewedAt: time })
    .where(
      sql`id=${id} AND status='pending' AND EXISTS
      (SELECT 1 FROM page_edits WHERE id=${id} AND published_at IS NOT NULL)`,
    )
    .returning({ id: corrections.id, status: corrections.status });
  const [[note], [decision]] = await db.batch([publication, acceptance]);
  return note && decision ? { ...decision, ...note } : null;
}
