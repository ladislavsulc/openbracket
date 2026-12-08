import { z } from "zod";

export const GAME_SLUGS = ["aoe2", "sc2", "cs2", "dota2", "valorant"] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

export const TIERS = ["S", "A", "B", "C", "Community"] as const;
export type Tier = (typeof TIERS)[number];

export const TOURNAMENT_FORMATS = [
  "single-elimination",
  "double-elimination",
  "swiss-playoffs",
  "round-robin",
  "groups-playoffs",
] as const;
export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export const QUALIFICATION_MODELS = [
  "open-qualifier",
  "mixed",
  "invitational",
] as const;
export type QualificationModel = (typeof QUALIFICATION_MODELS)[number];

export const TOURNAMENT_STATUSES = [
  "upcoming",
  "live",
  "completed",
  "cancelled",
] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];

export const participantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  seed: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
  team: z.string().optional(),
  avatarUrl: z.string().optional(),
  profileUrl: z.string().optional(),
  confirmed: z.boolean().default(true),
});
export type Participant = z.infer<typeof participantSchema>;

export const bracketMatchSchema = z.object({
  id: z.string().min(1),
  roundId: z.string().min(1),
  order: z.number().int().min(0),
  bestOf: z.number().int().min(1).max(15).default(3),
  scheduledAt: z.string().optional(),
  status: z.enum(["pending", "live", "completed"]).default("pending"),
  entrantA: z.object({
    label: z.string(),
    seed: z.string().optional(),
    country: z.string().optional(),
    score: z.number().int().min(0).nullable().optional(),
    winner: z.boolean().optional(),
  }),
  entrantB: z.object({
    label: z.string(),
    seed: z.string().optional(),
    country: z.string().optional(),
    score: z.number().int().min(0).nullable().optional(),
    winner: z.boolean().optional(),
  }),
  nextMatchId: z.string().optional(),
  streamUrl: z.string().optional(),
  note: z.string().optional(),
});
export type BracketMatch = z.infer<typeof bracketMatchSchema>;

export const bracketRoundSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  dateLabel: z.string().optional(),
  bestOf: z.number().int().min(1).max(15).default(3),
  matches: z.array(bracketMatchSchema),
});
export type BracketRound = z.infer<typeof bracketRoundSchema>;

export const scheduleSlotSchema = z.object({
  id: z.string().min(1),
  dayLabel: z.string().min(1),
  startsAt: z.string().min(1),
  endsAt: z.string().optional(),
  title: z.string().min(1),
  stage: z.string().optional(),
  bestOf: z.string().optional(),
  streamChannel: z.string().optional(),
});
export type ScheduleSlot = z.infer<typeof scheduleSlotSchema>;

export const mapPoolItemSchema = z.object({
  name: z.string().min(1),
  mode: z.string().optional(),
  note: z.string().optional(),
  custom: z.boolean().optional(),
});
export type MapPoolItem = z.infer<typeof mapPoolItemSchema>;

export const prizeRowSchema = z.object({
  placement: z.string().min(1),
  players: z.number().int().min(1).default(1),
  amountUsd: z.number().min(0),
  sharePercent: z.number().min(0).max(100).optional(),
});
export type PrizeDistributionRow = z.infer<typeof prizeRowSchema>;

export const externalLinksSchema = z.object({
  website: z.string().optional(),
  matcherinoId: z.string().optional(),
  matcherinoUrl: z.string().optional(),
  twitch: z.string().optional(),
  youtube: z.string().optional(),
  discord: z.string().optional(),
  liquipediaUrl: z.string().optional(),
  rulebookUrl: z.string().optional(),
});
export type ExternalLinks = z.infer<typeof externalLinksSchema>;

export const tournamentInputSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(96)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase kebab-case"),
  name: z.string().min(2).max(140),
  shortName: z.string().max(64).optional(),
  game: z.enum(GAME_SLUGS),
  gameVersion: z.string().max(80).optional(),
  summary: z.string().min(10).max(1000),
  location: z.string().default("Online"),
  isLan: z.boolean().default(false),
  organizerSlug: z.string().min(1),
  organizers: z.array(z.string().min(1)).min(1),
  casters: z.array(z.string()).default([]),
  admins: z.array(z.string()).default([]),
  logoSvg: z.string().optional(),
  logoUrl: z.string().optional(),
  accentColor: z.string().optional(),
  startDate: z.string().min(8),
  endDate: z.string().min(8),
  status: z.enum(TOURNAMENT_STATUSES).default("upcoming"),
  format: z.enum(TOURNAMENT_FORMATS).default("single-elimination"),
  qualificationModel: z.enum(QUALIFICATION_MODELS).default("invitational"),
  participantCount: z.number().int().min(2).max(512).default(16),
  topRankedCount: z.number().int().min(0).max(64).default(0),
  prizePoolUsd: z.number().min(0).default(0),
  crowdfundingEnabled: z.boolean().default(false),
  crowdfundingGoalUsd: z.number().min(0).optional(),
  participants: z.array(participantSchema).default([]),
  bracket: z.array(bracketRoundSchema).default([]),
  schedule: z.array(scheduleSlotSchema).default([]),
  mapPool: z.array(mapPoolItemSchema).default([]),
  prizeDistribution: z.array(prizeRowSchema).default([]),
  specialRules: z.array(z.string()).default([]),
  links: externalLinksSchema.default({}),
  verifiedOrganizer: z.boolean().default(false),
});
export type TournamentInput = z.infer<typeof tournamentInputSchema>;

export interface TierCriterionBreakdown {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface TierEvaluation {
  tier: Tier;
  totalScore: number;
  maxScore: number;
  thresholds: Record<Tier, number>;
  criteria: TierCriterionBreakdown[];
  rationale: string;
  formulaVersion: string;
}

export type VisibilityPlacement = "hero" | "upcoming-feed" | "calendar-only";

export interface VisibilityEvaluation {
  placement: VisibilityPlacement;
  visibleOnHomepage: boolean;
  daysUntilStart: number;
  windowDaysForTier: number;
  reason: string;
  nextTransitionAt: string | null;
  ruleRef: string;
}

export interface TournamentRecord extends TournamentInput {
  id: string;
  computedTier: Tier;
  tierScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizerRecord {
  slug: string;
  name: string;
  handle: string;
  role: string;
  bio: string;
  verified: boolean;
  verifiedReason: string;
  website?: string;
  discord?: string;
  twitch?: string;
  x?: string;
  games: GameSlug[];
  createdAt: string;
}

export interface RevisionRecord {
  id: string;
  tournamentSlug: string;
  actor: string;
  action: "create" | "update" | "import" | "score-update" | "delete";
  summary: string;
  diffJson: string;
  createdAt: string;
}

export interface WebhookRecord {
  id: string;
  url: string;
  events: string[];
  gameFilter: string | null;
  active: boolean;
  createdAt: string;
}

export const playerLinksSchema = z.object({
  website: z.string().optional(),
  twitch: z.string().optional(),
  youtube: z.string().optional(),
  x: z.string().optional(),
  statsUrl: z.string().optional(),
  statsLabel: z.string().optional(),
});
export type PlayerLinks = z.infer<typeof playerLinksSchema>;

export const playerInputSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Player slug must be lowercase kebab-case"),
  name: z.string().min(1).max(80),
  fullName: z.string().max(120).optional(),
  game: z.enum(GAME_SLUGS),
  country: z.string().min(2).max(4),
  countryName: z.string().min(2).max(80),
  region: z.string().min(2).max(60),
  team: z.string().max(80).optional(),
  role: z.string().max(80).optional(),
  bio: z.string().min(10).max(1000),
  achievements: z.array(z.string()).default([]),
  earningsUsd: z.number().min(0).optional(),
  avatarUrl: z.string().optional(),
  links: playerLinksSchema.default({}),
});
export type PlayerInput = z.infer<typeof playerInputSchema>;

export interface PlayerRecord extends PlayerInput {
  createdAt: string;
  updatedAt: string;
}

export function playerSlugFromName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
