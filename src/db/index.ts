import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { SEED_ORGANIZERS, SEED_TOURNAMENTS } from "./seed-data";
import { calculateTier } from "@/lib/rules/tier-calculator";

const dbUrl = process.env.DATABASE_URL ?? "file:./data/openbracket.db";

function ensureDataDir(url: string): void {
  if (!url.startsWith("file:")) return;
  const filePath = url.slice("file:".length);
  if (filePath === ":memory:") return;
  const dir = path.dirname(
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath)
  );
  fs.mkdirSync(dir, { recursive: true });
}

ensureDataDir(dbUrl);

const client: Client = createClient({
  url: dbUrl,
  authToken: process.env.DATABASE_AUTH_TOKEN,
});

export const db: LibSQLDatabase<typeof schema> = drizzle(client, { schema });

let initPromise: Promise<void> | null = null;

async function bootstrapDatabase(): Promise<void> {
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS organizers (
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
    );

    CREATE TABLE IF NOT EXISTS tournaments (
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
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      tournament_slug TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      diff_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      events_json TEXT NOT NULL DEFAULT '[]',
      game_filter TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  const existing = await db.select({ slug: schema.tournaments.slug }).from(schema.tournaments);
  if (existing.length > 0) return;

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
        id: crypto.randomUUID(),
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
        linksJson: JSON.stringify(t.links),
        verifiedOrganizer: t.verifiedOrganizer,
        computedTier: evaluation.tier,
        tierScore: evaluation.totalScore,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    await db.insert(schema.revisions).values({
      id: crypto.randomUUID(),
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
    });
  }
}

export async function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = bootstrapDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}
