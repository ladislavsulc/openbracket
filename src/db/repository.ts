import { desc, eq } from "drizzle-orm";
import { getDb } from "./index";
import { organizers, revisions, tournaments, webhooks } from "./schema";
import { calculateTier } from "@/lib/rules/tier-calculator";
import type {
  BracketRound,
  ExternalLinks,
  GameSlug,
  MapPoolItem,
  OrganizerRecord,
  Participant,
  PrizeDistributionRow,
  QualificationModel,
  RevisionRecord,
  ScheduleSlot,
  Tier,
  TournamentFormat,
  TournamentInput,
  TournamentRecord,
  TournamentStatus,
  WebhookRecord,
} from "@/lib/types";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToTournament(row: typeof tournaments.$inferSelect): TournamentRecord {
  const inputForTier = {
    game: row.game as GameSlug,
    prizePoolUsd: row.prizePoolUsd,
    participantCount: row.participantCount,
    topRankedCount: row.topRankedCount,
    format: row.format as TournamentFormat,
    qualificationModel: row.qualificationModel as QualificationModel,
    isLan: row.isLan,
    verifiedOrganizer: row.verifiedOrganizer,
  };
  const evaluated = calculateTier(inputForTier);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortName: row.shortName ?? undefined,
    game: row.game as GameSlug,
    gameVersion: row.gameVersion ?? undefined,
    summary: row.summary,
    location: row.location,
    isLan: row.isLan,
    organizerSlug: row.organizerSlug,
    organizers: parseJson<string[]>(row.organizersJson, []),
    casters: parseJson<string[]>(row.castersJson, []),
    admins: parseJson<string[]>(row.adminsJson, []),
    logoSvg: row.logoSvg ?? undefined,
    logoUrl: row.logoUrl ?? undefined,
    accentColor: row.accentColor ?? undefined,
    startDate: row.startDate,
    endDate: row.endDate,
    status: row.status as TournamentStatus,
    format: row.format as TournamentFormat,
    qualificationModel: row.qualificationModel as QualificationModel,
    participantCount: row.participantCount,
    topRankedCount: row.topRankedCount,
    prizePoolUsd: row.prizePoolUsd,
    crowdfundingEnabled: row.crowdfundingEnabled,
    crowdfundingGoalUsd: row.crowdfundingGoalUsd ?? undefined,
    participants: parseJson<Participant[]>(row.participantsJson, []),
    bracket: parseJson<BracketRound[]>(row.bracketJson, []),
    schedule: parseJson<ScheduleSlot[]>(row.scheduleJson, []),
    mapPool: parseJson<MapPoolItem[]>(row.mapPoolJson, []),
    prizeDistribution: parseJson<PrizeDistributionRow[]>(
      row.prizeDistributionJson,
      []
    ),
    specialRules: parseJson<string[]>(row.specialRulesJson, []),
    links: parseJson<ExternalLinks>(row.linksJson, {}),
    verifiedOrganizer: row.verifiedOrganizer,
    computedTier: evaluated.tier,
    tierScore: evaluated.totalScore,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listTournaments(filters?: {
  game?: GameSlug;
  tier?: Tier;
  status?: TournamentStatus;
  search?: string;
}): Promise<TournamentRecord[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(tournaments)
    .orderBy(desc(tournaments.startDate));
  let list = rows.map(rowToTournament);

  if (filters?.game) {
    list = list.filter((item) => item.game === filters.game);
  }
  if (filters?.tier) {
    list = list.filter((item) => item.computedTier === filters.tier);
  }
  if (filters?.status) {
    list = list.filter((item) => item.status === filters.status);
  }
  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.organizers.some((o) => o.toLowerCase().includes(q)) ||
          item.participants.some((p) => p.name.toLowerCase().includes(q))
      );
    }
  }
  return list;
}

export async function getTournamentBySlug(
  slug: string
): Promise<TournamentRecord | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(tournaments)
    .where(eq(tournaments.slug, slug))
    .limit(1);
  return row ? rowToTournament(row) : null;
}

export async function createTournament(
  input: TournamentInput,
  actor = "Organizer",
  action: RevisionRecord["action"] = "create"
): Promise<TournamentRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const evaluation = calculateTier(input);
  const id = globalThis.crypto.randomUUID();

  await db.insert(tournaments).values({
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
    linksJson: JSON.stringify(input.links),
    verifiedOrganizer: input.verifiedOrganizer,
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(revisions).values({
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

  const created = await getTournamentBySlug(input.slug);
  if (!created) {
    throw new Error(`Failed to reload created tournament ${input.slug}`);
  }
  return created;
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
  summary = "Updated tournament details"
): Promise<TournamentRecord | null> {
  const db = await getDb();
  const existing = await getTournamentBySlug(slug);
  if (!existing) return null;

  const merged: TournamentInput = {
    ...existing,
    ...(patch as Partial<TournamentInput>),
    slug: existing.slug,
    shortName:
      "shortName" in patch ? cleanOpt(patch.shortName) : existing.shortName,
    gameVersion:
      "gameVersion" in patch
        ? cleanOpt(patch.gameVersion)
        : existing.gameVersion,
    logoSvg: "logoSvg" in patch ? cleanOpt(patch.logoSvg) : existing.logoSvg,
    logoUrl: "logoUrl" in patch ? cleanOpt(patch.logoUrl) : existing.logoUrl,
    accentColor:
      "accentColor" in patch
        ? cleanOpt(patch.accentColor)
        : existing.accentColor,
    crowdfundingGoalUsd:
      "crowdfundingGoalUsd" in patch
        ? (patch.crowdfundingGoalUsd ?? undefined)
        : existing.crowdfundingGoalUsd,
  };
  const evaluation = calculateTier(merged);
  const now = new Date().toISOString();
  const changedKeys = Object.keys(patch).filter(
    (key) => key !== "slug" || patch.slug !== existing.slug
  );
  const scoreUpdate = Boolean(patch.bracket && patch.bracket.length > 0);

  await db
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
      linksJson: JSON.stringify(merged.links),
      verifiedOrganizer: merged.verifiedOrganizer,
      computedTier: evaluation.tier,
      tierScore: evaluation.totalScore,
      updatedAt: now,
    })
    .where(eq(tournaments.slug, slug));

  if (changedKeys.length > 0) {
    await db.insert(revisions).values({
      id: globalThis.crypto.randomUUID(),
      tournamentSlug: slug,
      actor,
      action: scoreUpdate ? "score-update" : "update",
      summary,
      diffJson: JSON.stringify({
        changedKeys,
        tier: evaluation.tier,
        tierScore: evaluation.totalScore,
      }),
      createdAt: now,
    });
  }

  return getTournamentBySlug(slug);
}

export async function deleteTournament(
  slug: string,
  actor = "Organizer"
): Promise<boolean> {
  const db = await getDb();
  const existing = await getTournamentBySlug(slug);
  if (!existing) return false;

  await db.delete(tournaments).where(eq(tournaments.slug, slug));
  await db.insert(revisions).values({
    id: globalThis.crypto.randomUUID(),
    tournamentSlug: slug,
    actor,
    action: "delete",
    summary: `Removed ${existing.name}.`,
    diffJson: JSON.stringify({ slug }),
    createdAt: new Date().toISOString(),
  });
  return true;
}

export async function listOrganizers(): Promise<OrganizerRecord[]> {
  const db = await getDb();
  const rows = await db.select().from(organizers);
  return rows.map((row) => ({
    slug: row.slug,
    name: row.name,
    handle: row.handle,
    role: row.role,
    bio: row.bio,
    verified: row.verified,
    verifiedReason: row.verifiedReason,
    website: row.website ?? undefined,
    discord: row.discord ?? undefined,
    twitch: row.twitch ?? undefined,
    x: row.x ?? undefined,
    games: parseJson<GameSlug[]>(row.gamesJson, []),
    createdAt: row.createdAt,
  }));
}

export async function listRevisions(
  tournamentSlug?: string,
  limit = 50
): Promise<RevisionRecord[]> {
  const db = await getDb();
  const rows = tournamentSlug
    ? await db
        .select()
        .from(revisions)
        .where(eq(revisions.tournamentSlug, tournamentSlug))
        .orderBy(desc(revisions.createdAt))
        .limit(limit)
    : await db
        .select()
        .from(revisions)
        .orderBy(desc(revisions.createdAt))
        .limit(limit);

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
  const rows = await db
    .select()
    .from(webhooks)
    .orderBy(desc(webhooks.createdAt));
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    events: parseJson<string[]>(row.eventsJson, []),
    gameFilter: row.gameFilter,
    active: row.active,
    createdAt: row.createdAt,
  }));
}

export async function createWebhook(input: {
  url: string;
  events: string[];
  gameFilter?: string | null;
}): Promise<WebhookRecord> {
  const db = await getDb();
  const id = globalThis.crypto.randomUUID();
  const now = new Date().toISOString();
  await db.insert(webhooks).values({
    id,
    url: input.url,
    eventsJson: JSON.stringify(input.events),
    gameFilter: input.gameFilter ?? null,
    active: true,
    createdAt: now,
  });
  return {
    id,
    url: input.url,
    events: input.events,
    gameFilter: input.gameFilter ?? null,
    active: true,
    createdAt: now,
  };
}

export async function deleteWebhook(id: string): Promise<boolean> {
  const db = await getDb();
  const [existing] = await db
    .select({ id: webhooks.id })
    .from(webhooks)
    .where(eq(webhooks.id, id))
    .limit(1);
  if (!existing) return false;
  await db.delete(webhooks).where(eq(webhooks.id, id));
  return true;
}
