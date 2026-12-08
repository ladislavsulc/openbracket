import { z } from "zod";
import { isSafeLogoSvg } from "./svg";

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

const MAX_URL_LENGTH = 2000;
const MAX_LOGO_SVG_LENGTH = 200_000;
const MAX_PARTICIPANTS = 512;
const MAX_BRACKET_ROUNDS = 16;
const MAX_SCHEDULE_SLOTS = 256;
const MAX_ACHIEVEMENTS = 50;
const ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const boundedUrl = () => z.string().max(MAX_URL_LENGTH);

const opaqueId = (label: string) =>
  z
    .string()
    .min(1)
    .max(80)
    .regex(ID_PATTERN, `${label} may only contain letters, digits, ".", "_", and "-".`);

function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const isoDate = () =>
  z
    .string()
    .regex(ISO_DATE_PATTERN, "Dates must use YYYY-MM-DD.")
    .refine(isCalendarDate, "Dates must be real calendar dates.");

export const participantSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  seed: z.string().max(32).optional(),
  region: z.string().max(60).optional(),
  country: z.string().max(8).optional(),
  team: z.string().max(120).optional(),
  avatarUrl: boundedUrl().optional(),
  profileUrl: boundedUrl().optional(),
  confirmed: z.boolean().default(true),
});
export type Participant = z.infer<typeof participantSchema>;

export const bracketMatchSchema = z.object({
  id: opaqueId("Match id"),
  roundId: opaqueId("Round id"),
  order: z.number().int().min(0),
  bestOf: z.number().int().min(1).max(15).default(3),
  scheduledAt: z.string().max(64).optional(),
  status: z.enum(["pending", "live", "completed"]).default("pending"),
  entrantA: z.object({
    label: z.string().max(200),
    seed: z.string().max(32).optional(),
    country: z.string().max(8).optional(),
    score: z.number().int().min(0).nullable().optional(),
    winner: z.boolean().optional(),
  }),
  entrantB: z.object({
    label: z.string().max(200),
    seed: z.string().max(32).optional(),
    country: z.string().max(8).optional(),
    score: z.number().int().min(0).nullable().optional(),
    winner: z.boolean().optional(),
  }),
  nextMatchId: opaqueId("Next match id").optional(),
  streamUrl: boundedUrl().optional(),
  note: z.string().max(500).optional(),
});
export type BracketMatch = z.infer<typeof bracketMatchSchema>;

export const bracketRoundSchema = z.object({
  id: opaqueId("Round id"),
  title: z.string().min(1).max(120),
  dateLabel: z.string().max(120).optional(),
  bestOf: z.number().int().min(1).max(15).default(3),
  matches: z.array(bracketMatchSchema).max(MAX_SCHEDULE_SLOTS),
});
export type BracketRound = z.infer<typeof bracketRoundSchema>;

export const scheduleSlotSchema = z.object({
  id: opaqueId("Schedule slot id"),
  dayLabel: z.string().min(1).max(80),
  startsAt: z.string().min(1).max(64),
  endsAt: z.string().max(64).optional(),
  title: z.string().min(1).max(300),
  stage: z.string().max(120).optional(),
  bestOf: z.string().max(16).optional(),
  streamChannel: z.string().max(200).optional(),
});
export type ScheduleSlot = z.infer<typeof scheduleSlotSchema>;

export const mapPoolItemSchema = z.object({
  name: z.string().min(1).max(120),
  mode: z.string().max(80).optional(),
  note: z.string().max(500).optional(),
  custom: z.boolean().optional(),
});
export type MapPoolItem = z.infer<typeof mapPoolItemSchema>;

export const prizeRowSchema = z.object({
  placement: z.string().min(1).max(32),
  players: z.number().int().min(1).default(1),
  amountUsd: z.number().min(0),
  sharePercent: z.number().min(0).max(100).optional(),
});
export type PrizeDistributionRow = z.infer<typeof prizeRowSchema>;

export const externalLinksSchema = z.object({
  website: boundedUrl().optional(),
  matcherinoId: z.string().max(64).optional(),
  matcherinoUrl: boundedUrl().optional(),
  twitch: z.string().max(200).optional(),
  youtube: boundedUrl().optional(),
  discord: boundedUrl().optional(),
  liquipediaUrl: boundedUrl().optional(),
  rulebookUrl: boundedUrl().optional(),
});
export type ExternalLinks = z.infer<typeof externalLinksSchema>;

export const tournamentInputSchema = z
  .object({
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
    location: z.string().max(160).default("Online"),
    isLan: z.boolean().default(false),
    organizerSlug: z.string().min(1).max(96),
    organizers: z.array(z.string().min(1).max(120)).min(1).max(16),
    casters: z.array(z.string().min(1).max(120)).max(32).default([]),
    admins: z.array(z.string().min(1).max(120)).max(32).default([]),
    logoSvg: z
      .string()
      .max(MAX_LOGO_SVG_LENGTH)
      .optional()
      .refine((value) => !value || isSafeLogoSvg(value), {
        message:
          "logoSvg must be a plain SVG built from allowed shape elements without scripts, styles, event handlers, or external references.",
      }),
    logoUrl: boundedUrl().optional(),
    accentColor: z.string().max(32).optional(),
    startDate: isoDate(),
    endDate: isoDate(),
    status: z.enum(TOURNAMENT_STATUSES).default("upcoming"),
    format: z.enum(TOURNAMENT_FORMATS).default("single-elimination"),
    qualificationModel: z.enum(QUALIFICATION_MODELS).default("invitational"),
    participantCount: z.number().int().min(2).max(MAX_PARTICIPANTS).default(16),
    topRankedCount: z.number().int().min(0).max(64).default(0),
    prizePoolUsd: z.number().min(0).default(0),
    crowdfundingEnabled: z.boolean().default(false),
    crowdfundingGoalUsd: z.number().min(0).optional(),
    participants: z.array(participantSchema).max(MAX_PARTICIPANTS).default([]),
    bracket: z.array(bracketRoundSchema).max(MAX_BRACKET_ROUNDS).default([]),
    schedule: z.array(scheduleSlotSchema).max(MAX_SCHEDULE_SLOTS).default([]),
    mapPool: z.array(mapPoolItemSchema).max(64).default([]),
    prizeDistribution: z.array(prizeRowSchema).max(64).default([]),
    specialRules: z.array(z.string().max(500)).max(64).default([]),
    links: externalLinksSchema.default({}),
    verifiedOrganizer: z.boolean().default(false),
  })
  .refine((tournament) => tournament.endDate >= tournament.startDate, {
    path: ["endDate"],
    message: "endDate must be on or after startDate.",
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
  website: boundedUrl().optional(),
  twitch: z.string().max(200).optional(),
  youtube: boundedUrl().optional(),
  x: boundedUrl().optional(),
  statsUrl: boundedUrl().optional(),
  statsLabel: z.string().max(80).optional(),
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
  achievements: z.array(z.string().min(1).max(300)).max(MAX_ACHIEVEMENTS).default([]),
  earningsUsd: z.number().min(0).optional(),
  avatarUrl: boundedUrl().optional(),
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
