import { toOrganizer } from "./organizer-record";
import {
  parseJson,
  rowToTournament,
  filterTournaments,
  teamSizeKey,
  teamSizeSql,
  type TournamentFilters,
} from "./tournament-record";
import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { ownerKey } from "@/lib/studio/access";
import { changedFields } from "@/lib/studio/changes";
import { getDb } from "./index";
import {
  corrections,
  registrations,
  organizers,
  revisions,
  scorekeepers,
  siteMeta,
  tournaments,
  tournamentProposals,
  tournamentVersions,
  webhooks,
} from "./schema";
import { calculateTier } from "@/lib/rules/tier-calculator";
import type {
  GameSlug,
  OrganizerRecord,
  RevisionRecord,
  TournamentInput,
  TournamentRecord,
  WebhookRecord,
} from "@/lib/types";

const fields = {
  ...getTableColumns(tournaments),
  teamSize: sql<number | null>`${sql.raw(teamSizeSql)}`.as("team_size"),
};

export async function listTournaments(filters?: TournamentFilters): Promise<TournamentRecord[]> {
  const db = await getDb();
  const rows = await db.select(fields).from(tournaments).orderBy(desc(tournaments.startDate), tournaments.slug);
  return filterTournaments(rows.map(rowToTournament), filters);
}

export async function getTournamentBySlug(slug: string): Promise<TournamentRecord | null> {
  const db = await getDb();
  const [row] = await db.select(fields).from(tournaments).where(eq(tournaments.slug, slug)).limit(1);
  return row ? rowToTournament(row) : null;
}

export async function createTournament(
  input: TournamentInput,
  actor = "Organizer",
  action: RevisionRecord["action"] = "create",
  ownerHash?: string,
): Promise<TournamentRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const evaluation = calculateTier(input);
  const id = globalThis.crypto.randomUUID();

  const create = db.insert(tournaments).values({
    id,
    slug: input.slug,
    name: input.name,
    shortName: input.shortName ?? null,
    game: input.game,
    gameVersion: input.gameVersion ?? null,
    summary: input.summary,
    location: input.location,
    isLan: input.isLan,
    organizerSlug: input.organizerSlug,
    organizersJson: JSON.stringify(input.organizers),
    castersJson: JSON.stringify(input.casters),
    adminsJson: JSON.stringify(input.admins),
    logoSvg: input.logoSvg ?? null,
    logoUrl: input.logoUrl ?? null,
    accentColor: input.accentColor ?? null,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
    format: input.format,
    qualificationModel: input.qualificationModel,
    participantCount: input.participantCount,
    topRankedCount: input.topRankedCount,
    prizePoolUsd: input.prizePoolUsd,
    crowdfundingEnabled: input.crowdfundingEnabled,
    crowdfundingGoalUsd: input.crowdfundingGoalUsd ?? null,
    participantsJson: JSON.stringify(input.participants),
    bracketJson: JSON.stringify(input.bracket),
    scheduleJson: JSON.stringify(input.schedule),
    mapPoolJson: JSON.stringify(input.mapPool),
    prizeDistributionJson: JSON.stringify(input.prizeDistribution),
    specialRulesJson: JSON.stringify(input.specialRules),
    linksJson: JSON.stringify({
      ...input.links,
      registration: input.registration,
      matchRules: input.matchRules,
    }),
    verifiedOrganizer: input.verifiedOrganizer,
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    createdAt: now,
    updatedAt: now,
  });

  const log = db.insert(revisions).values({
    id: globalThis.crypto.randomUUID(),
    tournamentSlug: input.slug,
    actor,
    action,
    summary: `${action === "import" ? "Imported" : "Created"} ${input.name} (${evaluation.tier}-Tier, ${evaluation.totalScore}/100).`,
    diffJson: JSON.stringify({
      tier: evaluation.tier,
      tierScore: evaluation.totalScore,
      prizePoolUsd: input.prizePoolUsd,
    }),
    createdAt: now,
  });

  const metadata = [];
  if (ownerHash) metadata.push({ key: ownerKey(id), value: ownerHash });
  if (input.teamSize) metadata.push({ key: teamSizeKey(id), value: String(input.teamSize) });
  if (metadata.length) {
    await db.batch([create, log, db.insert(siteMeta).values(metadata)]);
  } else {
    await db.batch([create, log]);
  }
  return {
    ...input,
    id,
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    createdAt: now,
    updatedAt: now,
  };
}

export class TournamentConflict extends Error {}

// In a single transaction, write the revision only if the expected version
// still exists, then update/delete that exact version. A losing writer leaves
// neither a partial edit nor a misleading public audit entry.
type Decision = string | { registrations: string[] } | { scorekeeper: string };

function conditionalRevision(
  db: Awaited<ReturnType<typeof getDb>>,
  existing: TournamentRecord,
  actor: string,
  action: RevisionRecord["action"],
  summary: string,
  info: object,
  now: string,
  revisionId: string = crypto.randomUUID(),
  decision?: Decision,
) {
  const pending =
    typeof decision === "object" && "scorekeeper" in decision
      ? sql`AND EXISTS (
    SELECT 1 FROM scorekeepers WHERE id=${decision.scorekeeper} AND tournament_id=${existing.id}
      AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')
  )`
      : typeof decision === "object"
        ? sql`AND (
    SELECT COUNT(*) FROM registrations WHERE tournament_id=${existing.id} AND status='pending'
      AND id IN (SELECT value FROM json_each(${JSON.stringify(decision.registrations)}))
  )=${decision.registrations.length}`
        : decision
          ? sql`AND EXISTS (
    SELECT 1 FROM tournament_proposals AS p JOIN corrections AS c ON c.id=p.id
    WHERE p.id=${decision} AND p.tournament_id=${existing.id} AND p.stamp=${existing.updatedAt} AND c.status='pending'
  )`
          : sql``;
  return db.insert(revisions).select(sql`SELECT
    ${revisionId}, ${existing.slug}, ${actor}, ${action}, ${summary}, ${JSON.stringify(info)}, ${now}
    FROM tournaments WHERE id = ${existing.id} AND updated_at = ${existing.updatedAt} ${pending}`);
}

// Ownership changes invalidate all earlier editor sessions and scorekeeper
// grants. Keep the public content, pending entries and saved versions intact.
// A unique revision id guards every statement if a concurrent save wins.
export async function replaceEditAccess(existing: TournamentRecord, hash: string, reviewer: boolean) {
  const db = await getDb();
  const now = new Date(Math.max(Date.now(), Date.parse(existing.updatedAt) + 1)).toISOString();
  const revision = crypto.randomUUID();
  const allowed = sql`EXISTS (SELECT 1 FROM revisions WHERE id=${revision})`;
  const audit = conditionalRevision(
    db,
    existing,
    reviewer ? "Site reviewer" : "Event owner",
    "update",
    "Updated private edit access and revoked outstanding scorekeeper keys.",
    { access: "private" },
    now,
    revision,
  );
  const assign = db
    .insert(siteMeta)
    .select(sql`SELECT ${ownerKey(existing.id)},${hash} WHERE ${allowed}`)
    .onConflictDoUpdate({ target: siteMeta.key, set: { value: hash } });
  const revoke = db.delete(scorekeepers).where(and(eq(scorekeepers.tournamentId, existing.id), allowed));
  const touch = db
    .update(tournaments)
    .set({ updatedAt: now })
    .where(and(eq(tournaments.id, existing.id), eq(tournaments.updatedAt, existing.updatedAt), allowed))
    .returning({ stamp: tournaments.updatedAt });
  const [, , , [changed]] = await db.batch([audit, assign, revoke, touch]);
  return changed?.stamp ?? null;
}

export type TournamentPatch = {
  [K in keyof TournamentInput]?: TournamentInput[K] | null;
};

const cleanOpt = (value: string | null | undefined): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export async function updateTournament(
  slug: string,
  patch: TournamentPatch,
  actor = "Organizer",
  summary = "Updated tournament details",
  expected?: TournamentRecord,
  decision?: Decision,
): Promise<TournamentRecord | null> {
  const db = await getDb();
  const existing = expected ?? (await getTournamentBySlug(slug));
  if (!existing) return null;

  const merged: TournamentInput = {
    ...existing,
    ...(patch as Partial<TournamentInput>),
    slug: existing.slug,
    matchRules: "matchRules" in patch ? (patch.matchRules ?? undefined) : existing.matchRules,
    registration: "registration" in patch ? (patch.registration ?? undefined) : existing.registration,
    teamSize: "teamSize" in patch ? (patch.teamSize ?? undefined) : existing.teamSize,
    shortName: "shortName" in patch ? cleanOpt(patch.shortName) : existing.shortName,
    gameVersion: "gameVersion" in patch ? cleanOpt(patch.gameVersion) : existing.gameVersion,
    logoSvg: "logoSvg" in patch ? cleanOpt(patch.logoSvg) : existing.logoSvg,
    logoUrl: "logoUrl" in patch ? cleanOpt(patch.logoUrl) : existing.logoUrl,
    accentColor: "accentColor" in patch ? cleanOpt(patch.accentColor) : existing.accentColor,
    crowdfundingGoalUsd:
      "crowdfundingGoalUsd" in patch ? (patch.crowdfundingGoalUsd ?? undefined) : existing.crowdfundingGoalUsd,
  };
  const evaluation = calculateTier(merged);
  const now = new Date(Math.max(Date.now(), Date.parse(existing.updatedAt) + 1)).toISOString();
  const changedKeys = changedFields(existing, patch);
  if (!changedKeys.length) return existing;
  const scoreUpdate = changedKeys.includes("bracket") && merged.bracket.length > 0;
  const revisionId = crypto.randomUUID();
  const authorized = sql`EXISTS (SELECT 1 FROM revisions WHERE id=${revisionId})`;
  const update = db
    .update(tournaments)
    .set({
      name: merged.name,
      shortName: merged.shortName ?? null,
      game: merged.game,
      gameVersion: merged.gameVersion ?? null,
      summary: merged.summary,
      location: merged.location,
      isLan: merged.isLan,
      organizerSlug: merged.organizerSlug,
      organizersJson: JSON.stringify(merged.organizers),
      castersJson: JSON.stringify(merged.casters),
      adminsJson: JSON.stringify(merged.admins),
      logoSvg: merged.logoSvg ?? null,
      logoUrl: merged.logoUrl ?? null,
      accentColor: merged.accentColor ?? null,
      startDate: merged.startDate,
      endDate: merged.endDate,
      status: merged.status,
      format: merged.format,
      qualificationModel: merged.qualificationModel,
      participantCount: merged.participantCount,
      topRankedCount: merged.topRankedCount,
      prizePoolUsd: merged.prizePoolUsd,
      crowdfundingEnabled: merged.crowdfundingEnabled,
      crowdfundingGoalUsd: merged.crowdfundingGoalUsd ?? null,
      participantsJson: JSON.stringify(merged.participants),
      bracketJson: JSON.stringify(merged.bracket),
      scheduleJson: JSON.stringify(merged.schedule),
      mapPoolJson: JSON.stringify(merged.mapPool),
      prizeDistributionJson: JSON.stringify(merged.prizeDistribution),
      specialRulesJson: JSON.stringify(merged.specialRules),
      linksJson: JSON.stringify({
        ...merged.links,
        registration: merged.registration,
        matchRules: merged.matchRules,
      }),
      verifiedOrganizer: merged.verifiedOrganizer,
      computedTier: evaluation.tier,
      tierScore: evaluation.totalScore,
      updatedAt: now,
    })
    .where(and(eq(tournaments.id, existing.id), eq(tournaments.updatedAt, existing.updatedAt), authorized))
    .returning({ id: tournaments.id });
  const revision = conditionalRevision(
    db,
    existing,
    actor,
    scoreUpdate ? "score-update" : "update",
    summary,
    { changedKeys, tier: evaluation.tier, tierScore: evaluation.totalScore },
    now,
    revisionId,
    decision,
  );
  const marker = teamSizeKey(existing.id);
  // The new revision proves both the page version and any review decision
  // were still current at the start of this atomic batch.
  const guard = sql`FROM revisions WHERE id=${revisionId}`;
  const close =
    typeof decision === "object" && "registrations" in decision
      ? [
          db
            .update(registrations)
            .set({ status: "accepted", decidedAt: now, payload: null, fingerprint: null })
            .where(
              and(
                eq(registrations.tournamentId, existing.id),
                inArray(registrations.id, decision.registrations),
                eq(registrations.status, "pending"),
                authorized,
              ),
            ),
        ]
      : typeof decision === "string"
        ? [
            db
              .update(corrections)
              .set({ status: "resolved", reviewedAt: now })
              .where(and(eq(corrections.id, decision), eq(corrections.status, "pending"), authorized)),
          ]
        : [];
  // Snapshot the same pre-edit record under the public revision id. Only
  // tournament fields enter a version. Ownership credentials live in site_meta.
  const snapshot = db.insert(tournamentVersions).select(sql`SELECT
    ${revisionId}, ${existing.id}, ${existing.updatedAt}, ${JSON.stringify(existing)} ${guard}`);
  // Keep the 20 most recent versions. This scans just the indexed ids for one
  // event, and only runs when this writer actually captured the previous row.
  const trim = db.delete(tournamentVersions).where(sql`revision_id IN (
    SELECT revision_id FROM tournament_versions WHERE tournament_id = ${existing.id}
    ORDER BY saved_at DESC LIMIT -1 OFFSET 20
  ) AND EXISTS (SELECT 1 FROM tournament_versions WHERE revision_id = ${revisionId})`);
  // Gate the supplemental field on the same pre-edit version as the audit
  // and record. A competing write cannot change just the team size.
  const result =
    existing.teamSize === merged.teamSize
      ? (await db.batch([revision, snapshot, trim, update, ...close]))[3]
      : (
          await db.batch([
            revision,
            snapshot,
            trim,
            merged.teamSize
              ? db
                  .insert(siteMeta)
                  .select(sql`SELECT ${marker}, ${String(merged.teamSize)} ${guard}`)
                  .onConflictDoUpdate({ target: siteMeta.key, set: { value: String(merged.teamSize) } })
              : db.delete(siteMeta).where(and(eq(siteMeta.key, marker), sql`EXISTS (SELECT 1 ${guard})`)),
            update,
            ...close,
          ])
        )[4];
  if (!result.length) throw new TournamentConflict();
  return {
    ...existing,
    ...merged,
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    updatedAt: now,
  };
}

export async function deleteTournament(
  slug: string,
  actor = "Organizer",
  expected?: TournamentRecord,
): Promise<boolean> {
  const db = await getDb();
  const existing = expected ?? (await getTournamentBySlug(slug));
  if (!existing) return false;
  const [, , result] = await db.batch([
    db
      .update(corrections)
      .set({ status: "declined", reviewedAt: new Date().toISOString() })
      .where(
        and(
          eq(corrections.status, "pending"),
          sql`id IN (
        SELECT p.id FROM tournament_proposals AS p JOIN tournaments AS t ON p.tournament_id=t.id
        WHERE p.tournament_id=${existing.id} AND t.updated_at=${existing.updatedAt}
      )`,
        ),
      ),
    conditionalRevision(
      db,
      existing,
      actor,
      "delete",
      `Removed ${existing.name}.`,
      { slug },
      new Date().toISOString(),
    ),
    db
      .delete(tournaments)
      .where(and(eq(tournaments.id, existing.id), eq(tournaments.updatedAt, existing.updatedAt)))
      .returning({ id: tournaments.id }),
    db
      .delete(tournamentProposals)
      .where(
        and(
          eq(tournamentProposals.tournamentId, existing.id),
          sql`NOT EXISTS (SELECT 1 FROM tournaments WHERE id = ${existing.id})`,
        ),
      ),
    db
      .delete(tournamentVersions)
      .where(
        and(
          eq(tournamentVersions.tournamentId, existing.id),
          sql`NOT EXISTS (SELECT 1 FROM tournaments WHERE id = ${existing.id})`,
        ),
      ),
    db
      .delete(siteMeta)
      .where(
        and(
          inArray(siteMeta.key, [ownerKey(existing.id), teamSizeKey(existing.id)]),
          sql`NOT EXISTS (SELECT 1 FROM tournaments WHERE id = ${existing.id})`,
        ),
      ),
  ]);
  if (!result.length) throw new TournamentConflict();
  return true;
}

export async function listOrganizers(): Promise<OrganizerRecord[]> {
  const db = await getDb();
  const rows = await db.select().from(organizers);
  return rows.map(toOrganizer);
}

export async function listRevisions(tournamentSlug?: string, limit = 50): Promise<RevisionRecord[]> {
  const db = await getDb();
  const rows = tournamentSlug
    ? await db
        .select()
        .from(revisions)
        .where(eq(revisions.tournamentSlug, tournamentSlug))
        .orderBy(desc(revisions.createdAt))
        .limit(limit)
    : await db.select().from(revisions).orderBy(desc(revisions.createdAt)).limit(limit);

  return rows.map((row) => ({
    id: row.id,
    tournamentSlug: row.tournamentSlug,
    actor: row.actor,
    action: row.action as RevisionRecord["action"],
    summary: row.summary,
    diffJson: row.diffJson,
    createdAt: row.createdAt,
  }));
}

export async function listWebhooks(): Promise<WebhookRecord[]> {
  const db = await getDb();
  const rows = await db.select().from(webhooks).orderBy(desc(webhooks.createdAt));
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    events: parseJson<string[]>(row.eventsJson, []),
    gameFilter: row.gameFilter,
    active: row.active,
    createdAt: row.createdAt,
  }));
}

// Keep room for D1 reads and writes in the same Free-plan invocation.
// Check and insert together, so concurrent registrations respect the budget.
export const maxWebhookTargets = 24;
const hookKey = (id: string) => "webhook:owner:" + id;

export async function createWebhook(
  input: {
    url: string;
    events: string[];
    gameFilter?: string | null;
  },
  ownerHash: string,
): Promise<WebhookRecord | null> {
  const db = await getDb();
  const id = globalThis.crypto.randomUUID();
  const now = new Date().toISOString();
  const create = db
    .insert(webhooks)
    .select(
      sql`SELECT
    ${id}, ${input.url}, ${JSON.stringify(input.events)}, ${input.gameFilter ?? null}, 1, ${now}
    WHERE (SELECT COUNT(*) FROM webhooks WHERE active=1) < ${maxWebhookTargets}`,
    )
    .returning({ id: webhooks.id });
  const save = db
    .insert(siteMeta)
    .select(sql`SELECT ${hookKey(id)}, ${ownerHash} FROM webhooks WHERE id=${id}`);
  const [created] = await db.batch([create, save]);
  if (!created.length) return null;
  return {
    id,
    url: input.url,
    events: input.events,
    gameFilter: input.gameFilter ?? null,
    active: true,
    createdAt: now,
  };
}

export async function webhookAccess(id: string) {
  const db = await getDb();
  const [row] = await db
    .select({ id: webhooks.id, hash: siteMeta.value })
    .from(webhooks)
    .leftJoin(siteMeta, eq(siteMeta.key, hookKey(id)))
    .where(eq(webhooks.id, id))
    .limit(1);
  return row;
}

export async function deleteWebhook(id: string): Promise<boolean> {
  const db = await getDb();
  const [deleted] = await db.batch([
    db.delete(webhooks).where(eq(webhooks.id, id)).returning({ id: webhooks.id }),
    db.delete(siteMeta).where(eq(siteMeta.key, hookKey(id))),
  ]);
  return !!deleted.length;
}
