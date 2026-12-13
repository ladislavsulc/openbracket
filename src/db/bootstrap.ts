import type { D1Database } from "@cloudflare/workers-types";
import { drizzle as drizzleD1 } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";
import { SEED_PLAYERS } from "./players-data";
import { SEED_ORGANIZERS, SEED_TOURNAMENTS } from "./seed-data";
import { calculateTier } from "@/lib/rules/tier-calculator";

// Both supported drivers commit a batch as a single transaction.
export type AppDb = BaseSQLiteDatabase<"async", unknown, typeof schema> &
  Pick<import("drizzle-orm/d1").DrizzleD1Database<typeof schema>, "batch">;

export const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS organizers (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    handle TEXT NOT NULL,
    role TEXT NOT NULL,
    bio TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    verified_reason TEXT NOT NULL DEFAULT '',
    website TEXT,
    discord TEXT,
    twitch TEXT,
    x TEXT,
    games_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tournaments (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    short_name TEXT,
    game TEXT NOT NULL,
    game_version TEXT,
    summary TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT 'Online',
    is_lan INTEGER NOT NULL DEFAULT 0,
    organizer_slug TEXT NOT NULL,
    organizers_json TEXT NOT NULL DEFAULT '[]',
    casters_json TEXT NOT NULL DEFAULT '[]',
    admins_json TEXT NOT NULL DEFAULT '[]',
    logo_svg TEXT,
    logo_url TEXT,
    accent_color TEXT,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming',
    format TEXT NOT NULL DEFAULT 'single-elimination',
    qualification_model TEXT NOT NULL DEFAULT 'invitational',
    participant_count INTEGER NOT NULL DEFAULT 16,
    top_ranked_count INTEGER NOT NULL DEFAULT 0,
    prize_pool_usd INTEGER NOT NULL DEFAULT 0,
    crowdfunding_enabled INTEGER NOT NULL DEFAULT 0,
    crowdfunding_goal_usd INTEGER,
    participants_json TEXT NOT NULL DEFAULT '[]',
    bracket_json TEXT NOT NULL DEFAULT '[]',
    schedule_json TEXT NOT NULL DEFAULT '[]',
    map_pool_json TEXT NOT NULL DEFAULT '[]',
    prize_distribution_json TEXT NOT NULL DEFAULT '[]',
    special_rules_json TEXT NOT NULL DEFAULT '[]',
    links_json TEXT NOT NULL DEFAULT '{}',
    verified_organizer INTEGER NOT NULL DEFAULT 0,
    computed_tier TEXT NOT NULL DEFAULT 'B',
    tier_score REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS tournaments_by_game ON tournaments(game,start_date)`,
  `CREATE TABLE IF NOT EXISTS revisions (
    id TEXT PRIMARY KEY,
    tournament_slug TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    diff_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS history_by_tournament ON revisions(tournament_slug,created_at)`,
  `CREATE TABLE IF NOT EXISTS tournament_versions (
    revision_id TEXT PRIMARY KEY NOT NULL,
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    saved_at TEXT NOT NULL,
    body TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS versions_by_tournament ON tournament_versions(tournament_id, saved_at)`,
  `CREATE TABLE IF NOT EXISTS webhooks (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    events_json TEXT NOT NULL DEFAULT '[]',
    game_filter TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS players (
    slug TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    full_name TEXT,
    game TEXT NOT NULL,
    country TEXT NOT NULL,
    country_name TEXT NOT NULL,
    region TEXT NOT NULL,
    team TEXT,
    role TEXT,
    bio TEXT NOT NULL,
    achievements_json TEXT NOT NULL DEFAULT '[]',
    earnings_usd INTEGER,
    avatar_url TEXT,
    links_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS players_by_game ON players(game,name,slug)`,
  `CREATE TABLE IF NOT EXISTS corrections (
    id TEXT PRIMARY KEY,
    fingerprint TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    subject TEXT NOT NULL,
    change TEXT NOT NULL,
    evidence TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    reviewed_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS corrections_by_status ON corrections(status, created_at)`,
  `CREATE TABLE IF NOT EXISTS page_edits (
    id TEXT PRIMARY KEY NOT NULL REFERENCES corrections(id),
    page TEXT NOT NULL,
    base INTEGER NOT NULL,
    payload TEXT NOT NULL,
    published_at TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS page_versions ON page_edits(page, base) WHERE published_at IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS page_publications ON page_edits(published_at)`,
  `CREATE TABLE IF NOT EXISTS scorekeepers (
    id TEXT PRIMARY KEY NOT NULL,
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    key_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    match_id TEXT,
    match_label TEXT,
    match_scope TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS scorekeeper_expiry ON scorekeepers(tournament_id,expires_at)`,
  `CREATE TABLE IF NOT EXISTS registrations (
    id TEXT PRIMARY KEY NOT NULL,
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    key_hash TEXT NOT NULL UNIQUE,
    fingerprint TEXT UNIQUE,
    payload TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    decided_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS registration_queue ON registrations(tournament_id, status, created_at)`,
  `CREATE TABLE IF NOT EXISTS tournament_proposals (
    id TEXT PRIMARY KEY NOT NULL REFERENCES corrections(id),
    tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    stamp TEXT NOT NULL,
    actor TEXT NOT NULL,
    changes TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS proposals_by_tournament ON tournament_proposals(tournament_id)`,
  `CREATE TABLE IF NOT EXISTS profile_proposals (
    id TEXT PRIMARY KEY REFERENCES corrections(id),
    slug TEXT NOT NULL,
    changes TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS site_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

/** site_meta key written once the organizers and tournaments have been seeded. */
const TOURNAMENTS_SEEDED_KEY = "tournaments_seeded";

export async function seedTournamentsOnce(db: AppDb): Promise<void> {
  const marker = await db
    .select({ key: schema.siteMeta.key })
    .from(schema.siteMeta)
    .where(eq(schema.siteMeta.key, TOURNAMENTS_SEEDED_KEY))
    .limit(1);
  if (marker.length > 0) return;

  const existing = await db.select({ slug: schema.tournaments.slug }).from(schema.tournaments).limit(1);
  if (existing.length === 0) {
    const now = new Date().toISOString();

    for (const org of SEED_ORGANIZERS) {
      await db
        .insert(schema.organizers)
        .values({
          slug: org.slug,
          name: org.name,
          handle: org.handle,
          role: org.role,
          bio: org.bio,
          verified: org.verified,
          verifiedReason: org.verifiedReason,
          website: org.website ?? null,
          discord: org.discord ?? null,
          twitch: org.twitch ?? null,
          x: org.x ?? null,
          gamesJson: JSON.stringify(org.games),
          createdAt: now,
        })
        .onConflictDoNothing();
    }

    for (const t of SEED_TOURNAMENTS) {
      const evaluation = calculateTier(t);
      await db
        .insert(schema.tournaments)
        .values({
          id: globalThis.crypto.randomUUID(),
          slug: t.slug,
          name: t.name,
          shortName: t.shortName ?? null,
          game: t.game,
          gameVersion: t.gameVersion ?? null,
          summary: t.summary,
          location: t.location,
          isLan: t.isLan,
          organizerSlug: t.organizerSlug,
          organizersJson: JSON.stringify(t.organizers),
          castersJson: JSON.stringify(t.casters),
          adminsJson: JSON.stringify(t.admins),
          logoSvg: t.logoSvg ?? null,
          logoUrl: t.logoUrl ?? null,
          accentColor: t.accentColor ?? null,
          startDate: t.startDate,
          endDate: t.endDate,
          status: t.status,
          format: t.format,
          qualificationModel: t.qualificationModel,
          participantCount: t.participantCount,
          topRankedCount: t.topRankedCount,
          prizePoolUsd: t.prizePoolUsd,
          crowdfundingEnabled: t.crowdfundingEnabled,
          crowdfundingGoalUsd: t.crowdfundingGoalUsd ?? null,
          participantsJson: JSON.stringify(t.participants),
          bracketJson: JSON.stringify(t.bracket),
          scheduleJson: JSON.stringify(t.schedule),
          mapPoolJson: JSON.stringify(t.mapPool),
          prizeDistributionJson: JSON.stringify(t.prizeDistribution),
          specialRulesJson: JSON.stringify(t.specialRules),
          linksJson: JSON.stringify({ ...t.links, registration: t.registration, matchRules: t.matchRules }),
          verifiedOrganizer: t.verifiedOrganizer,
          computedTier: evaluation.tier,
          tierScore: evaluation.totalScore,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing();

      await db
        .insert(schema.revisions)
        .values({
          id: `seed-${t.slug}`,
          tournamentSlug: t.slug,
          actor: t.organizers[0] ?? "OpenBracket Seed",
          action: "create",
          summary: `Published ${t.name} (${evaluation.tier}-Tier, score ${evaluation.totalScore}/100).`,
          diffJson: JSON.stringify({
            tier: evaluation.tier,
            tierScore: evaluation.totalScore,
            prizePoolUsd: t.prizePoolUsd,
          }),
          createdAt: now,
        })
        .onConflictDoNothing();
    }
  }

  await db
    .insert(schema.siteMeta)
    .values({ key: TOURNAMENTS_SEEDED_KEY, value: new Date().toISOString() })
    .onConflictDoNothing();
}

export async function seedPlayersIfEmpty(db: AppDb): Promise<void> {
  const existing = await db.select({ slug: schema.players.slug }).from(schema.players).limit(1);
  if (existing.length > 0) return;

  const now = new Date().toISOString();

  for (const player of SEED_PLAYERS) {
    await db
      .insert(schema.players)
      .values({
        slug: player.slug,
        name: player.name,
        fullName: player.fullName ?? null,
        game: player.game,
        country: player.country,
        countryName: player.countryName,
        region: player.region,
        team: player.team ?? null,
        role: player.role ?? null,
        bio: player.bio,
        achievementsJson: JSON.stringify(player.achievements),
        earningsUsd: player.earningsUsd ?? null,
        avatarUrl: player.avatarUrl ?? null,
        linksJson: JSON.stringify(player.links),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
  }
}

// Remember successful initialization per binding in a warm isolate. A cold
// isolate only needs one indexed read when the schema is already installed.
// Change the revision when the DDL or required initialization changes.
const ready = new WeakSet<D1Database>();
const revision = "2026-12-13.4";
const revisionKey = "schema:openbracket";

export async function getD1Db(d1: D1Database): Promise<AppDb> {
  const instance = drizzleD1(d1) as unknown as AppDb;
  if (ready.has(d1)) return instance;
  let stored: string | null = null;
  try {
    stored = await d1
      .prepare("SELECT value FROM site_meta WHERE key = ?1")
      .bind(revisionKey)
      .first<string>("value");
  } catch (error) {
    if (!String(error).includes("no such table")) throw error;
  }
  if (stored !== revision) {
    await d1.batch(DDL_STATEMENTS.map((stmt) => d1.prepare(stmt)));
    await seedTournamentsOnce(instance);
    await seedPlayersIfEmpty(instance);
    await d1
      .prepare("INSERT OR REPLACE INTO site_meta (key,value) VALUES (?1,?2)")
      .bind(revisionKey, revision)
      .run();
  }
  ready.add(d1);
  return instance;
}
