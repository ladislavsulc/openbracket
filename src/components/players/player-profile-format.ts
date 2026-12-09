import type { Medal, ProfileMatch } from "@/lib/player-stats";
import type { TournamentStatus } from "@/lib/types";

/**
 * Deterministic (UTC, fixed-locale) formatting and badge styles shared by the
 * server-rendered profile page and the client-side tournaments/matches section.
 */

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
});
const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const STATUS_META: Record<
  TournamentStatus,
  { label: string; className: string; live?: boolean }
> = {
  live: {
    label: "LIVE",
    live: true,
    className: "border-crimson/40 bg-crimson/15 text-[#ff7a80]",
  },
  upcoming: { label: "Upcoming", className: "border-ice/40 bg-ice/10 text-ice" },
  completed: {
    label: "Completed",
    className: "border-emerald/40 bg-emerald/10 text-emerald",
  },
  cancelled: { label: "Cancelled", className: "border-line bg-elevated text-meta" },
};

export const MEDAL_STYLES: Record<Medal, string> = {
  gold: "border-amber/50 bg-amber/15 text-amber",
  silver: "border-[#c8d0dc]/50 bg-[#c8d0dc]/15 text-[#dbe1ea]",
  bronze: "border-[#c98a4b]/50 bg-[#c98a4b]/15 text-[#e0a76b]",
};

export const NEUTRAL_BADGE_CLASS = "border-line bg-elevated text-pewter";

export function formatUsd(amount: number): string {
  return usd.format(amount);
}

export function formatDateRange(start: string, end: string): string {
  if (start === end) {
    return `${MONTH_DAY.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))}, ${end.slice(0, 4)}`;
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear
    ? `${MONTH_DAY.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))} – ${MONTH_DAY.format(new Date(`${end.slice(0, 10)}T00:00:00Z`))}, ${end.slice(0, 4)}`
    : `${DAY_MONTH_YEAR.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))} – ${DAY_MONTH_YEAR.format(new Date(`${end.slice(0, 10)}T00:00:00Z`))}`;
}

function parseDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** UTC label for a match: scheduled time when known, otherwise the tournament day. */
export function formatMatchDate(match: ProfileMatch): string {
  if (match.scheduledAt) {
    const date = parseDate(match.scheduledAt);
    if (date) return `${DATE_TIME.format(date)} UTC`;
  }
  const date = parseDate(`${match.dateKey.slice(0, 10)}T00:00:00Z`);
  return date ? DAY_MONTH_YEAR.format(date) : match.dateKey;
}
