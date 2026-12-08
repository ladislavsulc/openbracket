import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

export const tournaments = sqliteTable("tournaments", {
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
  qualificationModel: text("qualification_model")
    .notNull()
    .default("invitational"),
  participantCount: integer("participant_count").notNull().default(16),
  topRankedCount: integer("top_ranked_count").notNull().default(0),
  prizePoolUsd: integer("prize_pool_usd").notNull().default(0),
  crowdfundingEnabled: integer("crowdfunding_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  crowdfundingGoalUsd: integer("crowdfunding_goal_usd"),
  participantsJson: text("participants_json").notNull().default("[]"),
  bracketJson: text("bracket_json").notNull().default("[]"),
  scheduleJson: text("schedule_json").notNull().default("[]"),
  mapPoolJson: text("map_pool_json").notNull().default("[]"),
  prizeDistributionJson: text("prize_distribution_json")
    .notNull()
    .default("[]"),
  specialRulesJson: text("special_rules_json").notNull().default("[]"),
  linksJson: text("links_json").notNull().default("{}"),
  verifiedOrganizer: integer("verified_organizer", { mode: "boolean" })
    .notNull()
    .default(false),
  computedTier: text("computed_tier").notNull().default("B"),
  tierScore: real("tier_score").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const revisions = sqliteTable("revisions", {
  id: text("id").primaryKey(),
  tournamentSlug: text("tournament_slug").notNull(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  summary: text("summary").notNull(),
  diffJson: text("diff_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
});

export const webhooks = sqliteTable("webhooks", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  eventsJson: text("events_json").notNull().default("[]"),
  gameFilter: text("game_filter"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at").notNull(),
});

export const players = sqliteTable("players", {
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
});

export const siteMeta = sqliteTable("site_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
