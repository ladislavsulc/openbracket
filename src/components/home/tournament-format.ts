import type {
  TierEvaluation,
  TournamentRecord,
  TournamentStatus,
  VisibilityEvaluation,
} from "@/lib/types";

export interface ExplorerItem {
  tournament: TournamentRecord;
  tier: TierEvaluation;
  visibility: VisibilityEvaluation;
}

export type ExplorerView = "cards" | "table";

export const VIEW_STORAGE_KEY = "openbracket:tournaments-view:v2";

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const STATUS_STYLES: Record<TournamentStatus, string> = {
  live: "border-crimson/50 bg-crimson/15 text-[#ff7a80]",
  upcoming: "border-ice/50 bg-ice/15 text-ice",
  completed: "border-line bg-elevated text-pewter",
  cancelled: "border-line bg-elevated text-meta",
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export function formatUsd(value: number): string {
  return usd.format(value);
}

function formatDay(iso: string): string {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatYear(iso: string): string {
  return iso.slice(0, 4);
}

export function formatDateRange(start: string, end: string): string {
  if (start === end) {
    return `${formatDay(start)}, ${formatYear(start)}`;
  }
  const sameYear = formatYear(start) === formatYear(end);
  return sameYear
    ? `${formatDay(start)} – ${formatDay(end)}, ${formatYear(end)}`
    : `${formatDay(start)}, ${formatYear(start)} – ${formatDay(end)}, ${formatYear(end)}`;
}

export function formatLocationLabel(location: string, isLan: boolean): string {
  if (isLan) {
    return location.replace(/\s*\(LAN\)\s*$/i, "").trim();
  }
  return location;
}
