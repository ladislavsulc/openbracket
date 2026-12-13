import { sql } from "drizzle-orm";
import { uniqueIndex, index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const organizers = sqliteTable("organizers", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  handle: text("handle").notNull(),
  role: text("role").notNull(),
  bio: text("bio").notNull(),
  verified: integer("verified", { mode: "boolean" }).notNull().default(false),
  verifiedReason: text("verified_reason").notNull().default(""),
  website: text("website"),
  discord: text("discord"),
  twitch: text("twitch"),
  x: text("x"),
  gamesJson: text("games_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
});

export const tournaments = sqliteTable(
  "tournaments",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    shortName: text("short_name"),
    game: text("game").notNull(),
    gameVersion: text("game_version"),
    summary: text("summary").notNull(),
    location: text("location").notNull().default("Online"),
    isLan: integer("is_lan", { mode: "boolean" }).notNull().default(false),
    organizerSlug: text("organizer_slug").notNull(),
    organizersJson: text("organizers_json").notNull().default("[]"),
    castersJson: text("casters_json").notNull().default("[]"),
    adminsJson: text("admins_json").notNull().default("[]"),
    logoSvg: text("logo_svg"),
    logoUrl: text("logo_url"),
    accentColor: text("accent_color"),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    status: text("status").notNull().default("upcoming"),
    format: text("format").notNull().default("single-elimination"),
    qualificationModel: text("qualification_model").notNull().default("invitational"),
    participantCount: integer("participant_count").notNull().default(16),
    topRankedCount: integer("top_ranked_count").notNull().default(0),
    prizePoolUsd: integer("prize_pool_usd").notNull().default(0),
    crowdfundingEnabled: integer("crowdfunding_enabled", { mode: "boolean" }).notNull().default(false),
    crowdfundingGoalUsd: integer("crowdfunding_goal_usd"),
    participantsJson: text("participants_json").notNull().default("[]"),
    bracketJson: text("bracket_json").notNull().default("[]"),
    scheduleJson: text("schedule_json").notNull().default("[]"),
    mapPoolJson: text("map_pool_json").notNull().default("[]"),
    prizeDistributionJson: text("prize_distribution_json").notNull().default("[]"),
    specialRulesJson: text("special_rules_json").notNull().default("[]"),
    linksJson: text("links_json").notNull().default("{}"),
    verifiedOrganizer: integer("verified_organizer", { mode: "boolean" }).notNull().default(false),
    computedTier: text("computed_tier").notNull().default("B"),
    tierScore: real("tier_score").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("tournaments_by_game").on(table.game, table.startDate)],
);

export const revisions = sqliteTable(
  "revisions",
  {
    id: text("id").primaryKey(),
    tournamentSlug: text("tournament_slug").notNull(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    diffJson: text("diff_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("history_by_tournament").on(table.tournamentSlug, table.createdAt)],
);

// Separate from the public revision log. Never exposed by a public export.
export const tournamentVersions = sqliteTable(
  "tournament_versions",
  {
    revisionId: text("revision_id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    savedAt: text("saved_at").notNull(),
    body: text("body").notNull(),
  },
  (table) => [index("versions_by_tournament").on(table.tournamentId, table.savedAt)],
);

export const webhooks = sqliteTable("webhooks", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  eventsJson: text("events_json").notNull().default("[]"),
  gameFilter: text("game_filter"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const players = sqliteTable(
  "players",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    fullName: text("full_name"),
    game: text("game").notNull(),
    country: text("country").notNull(),
    countryName: text("country_name").notNull(),
    region: text("region").notNull(),
    team: text("team"),
    role: text("role"),
    bio: text("bio").notNull(),
    achievementsJson: text("achievements_json").notNull().default("[]"),
    earningsUsd: integer("earnings_usd"),
    avatarUrl: text("avatar_url"),
    linksJson: text("links_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("players_by_game").on(table.game, table.name, table.slug)],
);

export const siteMeta = sqliteTable("site_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const corrections = sqliteTable(
  "corrections",
  {
    id: text("id").primaryKey(),
    fingerprint: text("fingerprint").notNull().unique(),
    category: text("category").notNull(),
    subject: text("subject").notNull(),
    change: text("change").notNull(),
    evidence: text("evidence").notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: text("created_at").notNull(),
    reviewedAt: text("reviewed_at"),
  },
  (table) => [index("corrections_by_status").on(table.status, table.createdAt)],
);

// Multiple proposals can share a base. Exactly one can become its successor.
export const pageEdits = sqliteTable(
  "page_edits",
  {
    id: text("id")
      .primaryKey()
      .references(() => corrections.id),
    page: text("page").notNull(),
    base: integer("base").notNull(),
    payload: text("payload").notNull(),
    publishedAt: text("published_at"),
  },
  (table) => [
    uniqueIndex("page_versions")
      .on(table.page, table.base)
      .where(sql`published_at IS NOT NULL`),
    index("page_publications").on(table.publishedAt),
  ],
);

export const profileProposals = sqliteTable("profile_proposals", {
  id: text("id")
    .primaryKey()
    .references(() => corrections.id),
  slug: text("slug").notNull(),
  changes: text("changes").notNull(),
});

// Keep private evidence and review status in the common contributions inbox.
// Event IDs, rather than reusable addresses, scope access to pending edits.
export const tournamentProposals = sqliteTable(
  "tournament_proposals",
  {
    id: text("id")
      .primaryKey()
      .references(() => corrections.id),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    stamp: text("stamp").notNull(),
    actor: text("actor").notNull(),
    changes: text("changes").notNull(),
  },
  (table) => [index("proposals_by_tournament").on(table.tournamentId)],
);
// Only undecided applications retain the submitted public roster fields.
// The independent check-in key is a digest scoped to a single tournament.
export const scorekeepers = sqliteTable(
  "scorekeepers",
  {
    id: text("id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    keyHash: text("key_hash").notNull().unique(),
    label: text("label").notNull(),
    matchId: text("match_id"),
    matchLabel: text("match_label"),
    matchScope: text("match_scope"),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (table) => [index("scorekeeper_expiry").on(table.tournamentId, table.expiresAt)],
);

export const registrations = sqliteTable(
  "registrations",
  {
    id: text("id").primaryKey(),
    tournamentId: text("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    keyHash: text("key_hash").notNull().unique(),
    fingerprint: text("fingerprint").unique(),
    payload: text("payload"),
    status: text("status").notNull(),
    createdAt: text("created_at").notNull(),
    decidedAt: text("decided_at"),
  },
  (table) => [index("registration_queue").on(table.tournamentId, table.status, table.createdAt)],
);
