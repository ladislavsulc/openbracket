import type { tournaments } from "./schema";
import { calculateTier } from "../lib/rules/tier-calculator";
import type {
  BracketRound,
  ExternalLinks,
  GameSlug,
  MapPoolItem,
  Participant,
  PrizeDistributionRow,
  QualificationModel,
  ScheduleSlot,
  Tier,
  TournamentFormat,
  TournamentRecord,
  TournamentStatus,
} from "../lib/types";

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Keep legacy participant arrays readable by previous deployments. Team
// size must also survive an announcement with no registered entrants.
export const teamSizeKey = (id: string) => "tournament:team-size:" + id;
export const teamSizeSql = `(SELECT CAST(value AS INTEGER) FROM site_meta
  WHERE key = '${teamSizeKey("")}' || tournaments.id)`;

export function rowToTournament(
  row: typeof tournaments.$inferSelect & { teamSize?: number | null },
): TournamentRecord {
  // Store optional public event settings with the public links for old D1 rows.
  // Entries and their access tokens never belong in the public record.
  const { registration, matchRules, ...links } =
    parseJson<ExternalLinks & Pick<TournamentRecord, "registration" | "matchRules">>(row.linksJson, {}) || {};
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
    ...(row.teamSize ? { teamSize: row.teamSize } : {}),
    participants: parseJson<Participant[]>(row.participantsJson, []),
    bracket: parseJson<BracketRound[]>(row.bracketJson, []),
    schedule: parseJson<ScheduleSlot[]>(row.scheduleJson, []),
    mapPool: parseJson<MapPoolItem[]>(row.mapPoolJson, []),
    prizeDistribution: parseJson<PrizeDistributionRow[]>(row.prizeDistributionJson, []),
    specialRules: parseJson<string[]>(row.specialRulesJson, []),
    links,
    ...(registration ? { registration } : {}),
    ...(matchRules ? { matchRules } : {}),
    verifiedOrganizer: row.verifiedOrganizer,
    computedTier: evaluated.tier,
    tierScore: evaluated.totalScore,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type TournamentFilters = {
  game?: GameSlug;
  tier?: Tier;
  status?: TournamentStatus;
  search?: string;
};

export function filterTournaments(list: TournamentRecord[], filters?: TournamentFilters) {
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
          item.participants.some(
            (p) => p.name.toLowerCase().includes(q) || p.members?.some((m) => m.name.toLowerCase().includes(q)),
          ),
      );
    }
  }
  return list;
}
