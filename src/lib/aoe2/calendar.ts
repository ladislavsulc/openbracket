import { registrationDeadline } from "../registration";
import { individuals, isTeam, versus } from "../lineups";
import type { Competition } from "./catalog";
import { archiveEvent, slugifyName, eloBySlug, entrantSlug, rankedId } from "./identity";
import type { TournamentRecord } from "../types";

export const EO = "https://aoe-elo.com";
export const HUB = "/games/aoe2";

export const eventLinks: Readonly<Record<number, string>> = {
  915: "the-garrison-2026",
  920: "nacho-s-fast-speed",
};

export type CalendarEntry = {
  name: string;
  start: string;
  end: string;
  href: string;
  eloId?: number;
  // Organizer-supplied reference, usable for comparison before a public merge.
  sourceEventId?: number;
  reviewedLink?: boolean;
  listing?: string;
  kind?: "official" | "community" | "team";
  size?: number;
  time?: string;
  participants: number;
  series: number | null;
  entrants: number[];
  source?: string;
  slug?: string;
  registrationDeadline?: string;
  logo?: string;
  prize?: number;
  stream?: string;
  format?: string;
  status?: TournamentRecord["status"];
  verified?: boolean;
  liveAt?: string;
  tier?: string;
  entrantNames?: string[];
};

const formats: Record<TournamentRecord["format"], string> = {
  "single-elimination": "Single elimination",
  "double-elimination": "Double elimination",
  "groups-playoffs": "Groups + playoffs",
  "round-robin": "Round robin",
  "swiss-playoffs": "Swiss + playoffs",
};

type ArchiveRow = CalendarEntry & { eloId: number };

export function archiveEntry(event: Competition): ArchiveRow {
  return {
    name: event.name,
    start: event.start,
    end: event.end,
    eloId: event.id,
    href: event.sourceOnly ? EO + event.path : archiveEvent(event.id),
    entrants: event.roster,
    source: EO + event.path,
    participants: event.roster.length,
    series: event.series,
    prize: event.prize ?? undefined,
  };
}

export function linkedEventId(t: Pick<TournamentRecord, "slug" | "links">) {
  return (
    Number(t.links.aoeEloUrl?.split("/")[4]) ||
    Number(Object.keys(eventLinks).find((key) => eventLinks[Number(key)] === t.slug)) ||
    undefined
  );
}

// The pre-existing Fast Speed page was individually matched by record ID,
// dates and title. Reusing the public address must not inherit that match.
function knownBracket(t: TournamentRecord) {
  return (
    t.id === "8ef93e2f-bcc7-4529-9ab2-866cae882737" &&
    t.slug === eventLinks[920] &&
    t.startDate === "2026-11-30" &&
    t.endDate === "2026-12-20" &&
    slugifyName(t.name) === "nacho-s-fast-speed"
  );
}

export function reviewedEventId(t: TournamentRecord) {
  if (isTeam(t)) return undefined;
  if (knownBracket(t)) return 920;
  if (!t.verifiedOrganizer) return undefined;
  const id = linkedEventId(t);
  return id && (!eventLinks[id] || eventLinks[id] === t.slug) ? id : undefined;
}

export function canRepresentListing(row: CalendarEntry) {
  return !row.slug || row.verified === true || row.reviewedLink === true;
}

export function tournamentIdentity(p: { name: string; eventOnly?: boolean; profileUrl?: string }) {
  if (p.eventOnly || rankedId(p.profileUrl)) return [];
  const id =
    Number(p.profileUrl?.match(/^\/games\/aoe2\/players\/(\d+)$/)?.[1]) ||
    eloBySlug.get(entrantSlug(p.name, "aoe2"));
  return id ? [id] : [];
}

// The homepage only needs the keys that decide which calendar pages
// represent the same event. Keep roster and score data on their own pages.
export function calendarReference(t: TournamentRecord): CalendarEntry {
  const eloId = reviewedEventId(t);
  return {
    name: t.name,
    start: t.startDate,
    end: t.endDate,
    slug: t.slug,
    href: "/tournaments/" + t.slug,
    eloId,
    sourceEventId: eloId ? undefined : linkedEventId(t),
    reviewedLink: knownBracket(t) || undefined,
    participants: t.participantCount,
    verified: t.verifiedOrganizer,
    size: t.teamSize,
    entrants: [],
    series: null,
  };
}

export function asNative(t: TournamentRecord): CalendarEntry {
  const stream = t.links.twitch || t.links.youtube;
  const people = individuals(t);
  const entrants = people.flatMap(tournamentIdentity);
  return {
    ...calendarReference(t),
    entrants,
    liveAt: t.bracket?.some((round) =>
      round.matches.some(
        (m) => m.status === "live" && m.entrantA.label !== "BYE" && m.entrantB.label !== "BYE",
      ),
    )
      ? t.updatedAt
      : undefined,
    registrationDeadline: registrationDeadline(t),
    entrantNames: (isTeam(t) ? [...t.participants, ...people] : people).map((p) => p.name),
    prize: t.prizePoolUsd,
    status: t.status,
    format: (isTeam(t) ? versus(t.teamSize!) + " · " : "") + formats[t.format],
    tier: t.computedTier,
    logo: t.logoUrl?.startsWith("/images/") ? t.logoUrl : undefined,
    stream:
      stream && /^https:\/\/(?:[a-z0-9-]+\.)*(?:twitch\.tv|youtube\.com|youtu\.be)\//i.test(stream)
        ? stream
        : undefined,
  };
}

const key = (entry: CalendarEntry) => slugifyName(entry.name) + "/" + entry.start;
export function combineCalendar(source: readonly Competition[], native: CalendarEntry[]): CalendarEntry[] {
  return mergeArchive(source.filter((e) => !e.emptyRecord).map(archiveEntry), native);
}

// The homepage count and full directory must agree on which records a host
// can represent. Only the directory needs full rosters and scores.
export function mergeArchive(source: readonly ArchiveRow[], native: CalendarEntry[]): CalendarEntry[] {
  // A copied source URL or title is useful evidence for a reviewer. It must
  // never remove the original record or redirect a visitor to a new host.
  const entries = native.map((row) =>
    !canRepresentListing(row) && row.eloId ? { ...row, sourceEventId: row.eloId, eloId: undefined } : row,
  );
  const candidates = entries.filter((row) => canRepresentListing(row) && (row.size ?? 1) === 1);
  const bySourceId = new Map(candidates.filter((row) => row.eloId).map((row) => [row.eloId, row]));
  const byNameAndDate = new Map(
    candidates.filter((row) => !row.eloId && !row.sourceEventId).map((row) => [key(row), row]),
  );
  const merged = new Map<string, CalendarEntry>(entries.map((row) => [row.href, row]));
  for (const row of source) {
    const candidate = bySourceId.get(row.eloId) ?? byNameAndDate.get(key(row));
    const local =
      eventLinks[row.eloId] && candidate?.slug && candidate.slug !== eventLinks[row.eloId]
        ? undefined
        : candidate;
    if (local) {
      byNameAndDate.delete(key(local));
      merged.set(local.href, {
        ...local,
        eloId: row.eloId,
        source: row.source,
        series: row.series,
        entrants: [...new Set([...local.entrants, ...row.entrants])],
      });
    } else {
      merged.set(row.href, row);
    }
  }
  return [...merged.values()].sort((a, b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start));
}

// An interval tells us when the event runs. Only organizers can mark a broadcast live.
export function period(row: CalendarEntry, today: string) {
  if (row.status === "cancelled") return "cancelled";
  if (row.status === "completed" || row.end < today.slice(0, row.end.length)) return "past";
  if (row.start > today) return "upcoming";
  return "current";
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const shortFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export function day(iso: string, short = false) {
  return (short ? shortFormat : dateFormat).format(new Date(iso + "T00:00:00Z"));
}
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
export function range(start: string, end: string) {
  if (end.length === 7) return day(start) + " – " + monthFormat.format(new Date(end + "-01T00:00:00Z"));
  if (start === end) return day(start);
  if (start.slice(0, 7) === end.slice(0, 7))
    return day(start, true) + "–" + Number(end.slice(-2)) + ", " + end.slice(0, 4);
  return day(start, start.slice(0, 4) === end.slice(0, 4)) + " – " + day(end);
}
export const number = (n: number) => n.toLocaleString("en-US");
export function searchText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_\s.'’]+/g, "");
}

export function resultCoverage(e: Competition) {
  if (!e.checked) return "Dates only";
  if (e.state === "done_full") return "Full event";
  if (e.state === "done_selectively") return "Selected series";
  if (e.state === "incomplete") return "Partial results";
  return "Recorded series";
}
