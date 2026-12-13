import { validLineupIds } from "@/lib/aoe2/lineup-names";
import { unclaimedProfileLinks } from "./profile-identity";
import { accountConflict } from "@/lib/aoe2/accounts";
import { reviewedEloId } from "@/lib/aoe2/identity";
import { and, eq, sql } from "drizzle-orm";
import type { ProfileReview } from "@/lib/profile-contribution";
import { getDb, type AppDb } from "./index";
import { corrections, players, profileProposals } from "./schema";
import { rowToPlayer } from "./player-record";

// Only a real database version can act as a base for an editorial change.
// A roster-derived card has no stored biography to overwrite.
export async function publishedProfile(slug: string) {
  const db = await getDb();
  const [stored] = await db.select().from(players).where(eq(players.slug, slug)).limit(1);
  return stored ? rowToPlayer(stored) : null;
}

export async function pendingProfile(id: string) {
  const db = await getDb();
  const [row] = await db
    .select({ changes: profileProposals.changes })
    .from(profileProposals)
    .where(eq(profileProposals.id, id))
    .limit(1);
  return row ? (JSON.parse(row.changes) as ProfileReview) : null;
}

export async function storeProposal(db: AppDb, fingerprint: string, review: ProfileReview) {
  const { next } = review;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const item = db
    .insert(corrections)
    .values({
      id,
      fingerprint,
      createdAt,
      category: "Player",
      subject: next.name,
      change: review.previous ? "Update player profile" : "Add player profile",
      evidence: next.links.sourceUrl!,
    })
    .onConflictDoNothing({ target: corrections.fingerprint });
  const detail = db.insert(profileProposals).select(sql`SELECT id, ${next.slug}, ${JSON.stringify(review)}
    FROM corrections WHERE id=${id} AND fingerprint=${fingerprint}`);
  await db.batch([item, detail]);
}

// Conditional writes share a transaction in both D1 and local SQLite. The
// reviewer sees the exact proposed changes. Any subsequent edit or review
// makes approval a no-op, leaving the newer profile untouched.
export async function approveProfile(id: string, review: ProfileReview) {
  const { next, previous } = review;
  const db = await getDb();
  const now = new Date(Math.max(Date.now(), previous ? Date.parse(previous.updatedAt) + 1 : 0)).toISOString();
  const { slug, links } = next;
  if (accountConflict(reviewedEloId(slug), links.rankedId)) return null;
  const version = previous
    ? sql`EXISTS (SELECT 1 FROM players WHERE slug=${slug} AND updated_at=${previous.updatedAt} AND game='aoe2')`
    : sql`NOT EXISTS (SELECT 1 FROM players WHERE slug=${slug})`;
  if (!validLineupIds(links.lineupIds ?? [])) return null;
  const identity = unclaimedProfileLinks(slug, links);
  const claim = db
    .update(corrections)
    .set({ status: "resolved", reviewedAt: now })
    .where(and(eq(corrections.id, id), eq(corrections.status, "pending"), version, identity))
    .returning({ id: corrections.id, status: corrections.status });
  const fields = {
    name: next.name,
    game: next.game,
    country: next.country,
    countryName: next.countryName,
    region: next.region,
    team: next.team ?? null,
    bio: next.bio,
    achievementsJson: JSON.stringify(next.achievements),
    linksJson: JSON.stringify(links),
    updatedAt: now,
  };
  const publish = db
    .insert(players)
    .select(
      sql`SELECT
    ${slug}, ${next.name}, ${next.fullName ?? null}, 'aoe2', ${next.country}, ${next.countryName}, ${next.region},
    ${fields.team}, ${next.role ?? null}, ${next.bio}, ${fields.achievementsJson}, ${next.earningsUsd ?? null},
    ${next.avatarUrl ?? null}, ${fields.linksJson}, ${previous?.createdAt ?? now}, ${now}
    FROM corrections WHERE id=${id} AND status='resolved' AND reviewed_at=${now} AND ${version}`,
    )
    .onConflictDoUpdate({ target: players.slug, set: fields })
    .returning({ slug: players.slug });
  const [[decision], [result]] = await db.batch([claim, publish]);
  if (!decision || !result) return null;
  return { ...decision, profile: slug };
}
