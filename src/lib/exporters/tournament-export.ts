import { guideSteps, lobbyRows } from "../aoe2/match-rules";
import { broadcastSchedule } from "../broadcast";
import YAML, { Document, Scalar } from "yaml";
import { calendarDocument, escapeIcalText, icalCategories, icalToken, pad2, toIcalUtc } from "./ical";
export { escapeIcalText, foldIcalLine, ICAL_PRODID, icalOctetLength, toIcalUtc } from "./ical";
import { GAMES } from "@/lib/games";
import { TIER_FORMULA_VERSION } from "@/lib/rules/tier-calculator";
import type { BracketMatch, ScheduleSlot, TournamentRecord } from "@/lib/types";

export const EXPORT_SCHEMA_VERSION = 1;
export const DEFAULT_BASE_URL = "https://openbrackets.org";

export interface TournamentExportOptions {
  /** ISO timestamp stamped into the export. Defaults to "now". */
  exportedAt?: string;
  /** Absolute base URL used for public tournament links. */
  baseUrl?: string;
}

interface ExportEnvelope {
  openbracket: {
    schemaVersion: number;
    tierFormulaVersion: string;
    exportedAt: string;
    documentation: string;
    generator: string;
  };
  tournament: TournamentRecord;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildEnvelope(tournament: TournamentRecord, options: TournamentExportOptions): ExportEnvelope {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  return stripUndefined({
    openbracket: {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      tierFormulaVersion: TIER_FORMULA_VERSION,
      exportedAt: options.exportedAt ?? new Date().toISOString(),
      documentation: `${baseUrl}/api-docs`,
      generator: "OpenBracket",
    },
    tournament,
  });
}

// ---------------------------------------------------------------------------
// JSON / YAML
// ---------------------------------------------------------------------------

/** Pretty-printed JSON envelope with OpenBracket schema metadata. */
export function exportTournamentJson(
  tournament: TournamentRecord,
  options: TournamentExportOptions = {},
): string {
  return `${JSON.stringify(buildEnvelope(tournament, options), null, 2)}\n`;
}

/** Git-PR friendly YAML: stable key order, no line folding, header comments. */
export function exportTournamentYaml(
  tournament: TournamentRecord,
  options: TournamentExportOptions = {},
): string {
  const header = [
    `# OpenBracket tournament export · schema v${EXPORT_SCHEMA_VERSION} · tier formula v${TIER_FORMULA_VERSION}`,
    `# ${tournament.name} (${tournament.slug}) · ${tournament.computedTier}-Tier, ${tournament.tierScore}/100`,
    "# The `tournament` block validates against the OpenBracket TournamentInput schema (POST /api/v1/tournaments).",
  ];
  const document = new Document(buildEnvelope(tournament, options));
  // Quote the timestamp so every YAML parser reads it as a string, not a date.
  const exportedAt = document.getIn(["openbracket", "exportedAt"], true);
  if (exportedAt instanceof Scalar) exportedAt.type = Scalar.QUOTE_DOUBLE;
  const body = YAML.stringify(document, { indent: 2, lineWidth: 0 });
  return `${header.join("\n")}\n---\n${body}`;
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

function quote(value: string): string {
  return JSON.stringify(value);
}

function cell(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  return String(value).replaceAll("|", "\\|").replace(/\r?\n/g, " ");
}

function humanize(value: string): string {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatUsd(value: number): string {
  return `US$${value.toLocaleString("en-US")}`;
}

function formatUtc(iso: string | undefined): string {
  if (!iso) return "—";
  return iso
    .replace(/\.\d{3}Z$/, "Z")
    .replace("T", " ")
    .replace(/Z$/, " UTC");
}

function scoreLabel(match: BracketMatch): string {
  const a = match.entrantA.score;
  const b = match.entrantB.score;
  return a === null || a === undefined || b === null || b === undefined ? "–" : `${a}–${b}`;
}

function entrantLabel(match: BracketMatch, side: "A" | "B"): string {
  const entrant = side === "A" ? match.entrantA : match.entrantB;
  const label = entrant.label || "TBD";
  return entrant.winner ? `**${label}**` : label;
}

/** Agent-readable Markdown dossier with YAML frontmatter. */
export function exportTournamentMarkdown(
  tournament: TournamentRecord,
  options: TournamentExportOptions = {},
): string {
  const t = tournament;
  const gameLabel = GAMES[t.game]?.name ?? t.game;
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const sourceUrl = `${baseUrl}/tournaments/${t.slug}`;
  const lines: string[] = [];
  const push = (line = "") => lines.push(line);

  push("---");
  push(`slug: ${quote(t.slug)}`);
  push(`name: ${quote(t.name)}`);
  if (t.shortName) push(`shortName: ${quote(t.shortName)}`);
  push(`game: ${quote(t.game)}`);
  push(`gameLabel: ${quote(gameLabel)}`);
  push(`tier: ${quote(t.computedTier)}`);
  push(`tierScore: ${t.tierScore}`);
  push(`tierFormulaVersion: ${quote(TIER_FORMULA_VERSION)}`);
  push(`status: ${quote(t.status)}`);
  push(`format: ${quote(t.format)}`);
  push(`qualificationModel: ${quote(t.qualificationModel)}`);
  push(`startDate: ${quote(t.startDate)}`);
  push(`endDate: ${quote(t.endDate)}`);
  push(`isLan: ${t.isLan}`);
  push(`location: ${quote(t.location)}`);
  push(`prizePoolUsd: ${t.prizePoolUsd}`);
  push(`participantCount: ${t.participantCount}`);
  if (t.teamSize) push(`teamSize: ${t.teamSize}`);
  if (t.registration) {
    push("registration:");
    push(`  mode: ${quote(t.registration.mode)}`);
    push(`  deadline: ${quote(t.registration.deadline)}`);
    if (t.registration.instructions) push(`  instructions: ${quote(t.registration.instructions)}`);
    if (t.registration.mode === "external") push(`  url: ${quote(t.registration.url)}`);
  }
  push(`topRankedCount: ${t.topRankedCount}`);
  push(`organizerSlug: ${quote(t.organizerSlug)}`);
  push("organizers:");
  for (const organizer of t.organizers) push(`  - ${quote(organizer)}`);
  const linkEntries = Object.entries(t.links).filter(([, value]) => value);
  push("links:");
  if (linkEntries.length === 0) {
    push("  {}");
  } else {
    for (const [key, value] of linkEntries) push(`  ${key}: ${quote(value ?? "")}`);
  }
  push("---");
  push();

  push(`# ${t.name}`);
  push();
  push(`> ${t.summary}`);
  push();
  push("## Tournament");
  push();
  push("| Field | Value |");
  push("| --- | --- |");
  push(`| Game | ${cell(gameLabel)}${t.gameVersion ? ` (${cell(t.gameVersion)})` : ""} |`);
  push(`| Tier | ${cell(t.computedTier)}-Tier · ${t.tierScore}/100 (formula v${TIER_FORMULA_VERSION}) |`);
  push(`| Status | ${cell(t.status)} |`);
  push(`| Dates | ${cell(t.startDate)} → ${cell(t.endDate)} |`);
  push(`| Location | ${cell(t.location)}${t.isLan ? " · LAN" : ""} |`);
  push(`| Format | ${cell(humanize(t.format))} · ${cell(humanize(t.qualificationModel))} |`);
  push(
    `| Prize pool | ${formatUsd(t.prizePoolUsd)}${t.crowdfundingEnabled && t.crowdfundingGoalUsd ? ` (crowdfunding goal ${formatUsd(t.crowdfundingGoalUsd)})` : ""} |`,
  );
  push(
    `| Participants | ${t.participantCount} (${t.participants.length} listed) · ${t.topRankedCount} top-ranked |`,
  );
  push(`| Organizers | ${cell(t.organizers.join(", "))} |`);
  if (t.casters.length > 0) push(`| Casters | ${cell(t.casters.join(", "))} |`);
  if (t.admins.length > 0) push(`| Admins | ${cell(t.admins.join(", "))} |`);
  push(`| Slug | \`${t.slug}\` |`);
  push(`| Source | ${sourceUrl} |`);
  push();

  push("## Participants");
  push();
  if (t.participants.length === 0) {
    push("_No participants listed._");
    push();
  } else {
    push("| Seed | Participant | Country | Team | Region | Confirmed |");
    push("| --- | --- | --- | --- | --- | --- |");
    for (const participant of t.participants) {
      push(
        `| ${cell(participant.seed)} | ${cell(participant.name)} | ${cell(participant.country)} | ${cell(participant.team)} | ${cell(participant.region)} | ${participant.confirmed ? "Yes" : "No"} |`,
      );
    }
    push();
  }

  if ((t.teamSize ?? 1) > 1) {
    push(`## ${t.teamSize}v${t.teamSize} lineups`);
    push();
    push("| Team | Player | Country | Role |");
    push("| --- | --- | --- | --- |");
    for (const team of t.participants) {
      for (const m of team.members ?? [])
        push(`| ${cell(team.name)} | ${cell(m.name)} | ${cell(m.country)} | ${cell(m.role || "player")} |`);
    }
    push();
  }

  push("## Map Pool");
  push();
  if (t.mapPool.length === 0) {
    push("_No map pool published._");
    push();
  } else {
    push("| # | Map | Mode | Custom | Notes |");
    push("| --- | --- | --- | --- | --- |");
    t.mapPool.forEach((map, index) => {
      push(
        `| ${index + 1} | ${cell(map.name)} | ${cell(map.mode)} | ${map.custom ? "Yes" : "—"} | ${cell(map.note)} |`,
      );
    });
    push();
  }

  push("## Prize Distribution");
  push();
  if (t.prizeDistribution.length === 0) {
    push(
      t.prizePoolUsd > 0
        ? `_${formatUsd(t.prizePoolUsd)} prize pool; placement breakdown not published._`
        : "_No prize pool._",
    );
    push();
  } else {
    push("| Placement | Players | Prize (USD) | Share |");
    push("| --- | --- | --- | --- |");
    const total = t.prizeDistribution.reduce((sum, row) => sum + row.amountUsd * row.players, 0);
    for (const row of t.prizeDistribution) {
      push(
        `| ${cell(row.placement)} | ${row.players} | ${formatUsd(row.amountUsd * row.players)} (${formatUsd(row.amountUsd)} each) | ${row.sharePercent !== undefined ? `${row.sharePercent}%` : "—"} |`,
      );
    }
    push(
      `| **Total** | ${t.prizeDistribution.reduce((sum, row) => sum + row.players, 0)} | **${formatUsd(total)}** | |`,
    );
    push();
  }

  push("## Schedule");
  push();
  const schedule = broadcastSchedule(t);
  if (schedule.length === 0) {
    push(`_${t.startDate} → ${t.endDate} (no per-slot schedule published)._`);
    push();
  } else {
    push("| Day | Start (UTC) | End (UTC) | Slot | Stage | Format | Stream |");
    push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const slot of schedule) {
      push(
        `| ${cell(slot.dayLabel)} | ${formatUtc(slot.startsAt)} | ${formatUtc(slot.endsAt)} | ${cell(slot.title)} | ${cell(slot.stage)} | ${cell(slot.bestOf)} | ${cell(slot.streamChannel)} |`,
      );
    }
    push();
  }

  push("## Bracket");
  push();
  if (t.bracket.length === 0) {
    push("_No bracket rounds published._");
    push();
  } else {
    for (const round of t.bracket) {
      push(`### ${round.title}`);
      push();
      const formatLabel = round.matches[0]?.playAll
        ? ["All " + round.bestOf]
        : /\bbo\d+/i.test(round.dateLabel ?? "")
          ? []
          : [`BO${round.bestOf}`];
      push(
        `_${[round.dateLabel, ...formatLabel, `${round.matches.length} match${round.matches.length === 1 ? "" : "es"}`].filter(Boolean).join(" · ")}_`,
      );
      push();
      push("| # | Home | Score | Away | Status | Starts (UTC) | Next | Note |");
      push("| --- | --- | --- | --- | --- | --- | --- | --- |");
      round.matches.forEach((match, index) => {
        push(
          `| ${index + 1} | ${entrantLabel(match, "A")} | ${scoreLabel(match)} | ${entrantLabel(match, "B")} | ${cell([match.status, match.ruling?.type].filter(Boolean).join(" · "))} | ${match.scheduledAt ? formatUtc(match.scheduledAt) : (match.playedOn ?? formatUtc(undefined))} | ${cell(match.nextMatchId)} | ${cell(match.note)} |`,
        );
      });
      push();
      for (const match of round.matches) {
        if (!match.games?.length) continue;
        push(`#### ${cell(match.entrantA.label)} vs ${cell(match.entrantB.label)} · Game log`);
        push();
        push("| Game | Map | Side A | Side B | Winner | Duration | Video |");
        push("| --- | --- | --- | --- | --- | --- | --- |");
        match.games.forEach((g, i) => {
          const time = g.seconds
            ? Math.floor(g.seconds / 60) + ":" + String(g.seconds % 60).padStart(2, "0")
            : "";
          const winner = g.winner === "A" ? match.entrantA.label : match.entrantB.label;
          push(
            `| ${i + 1} | ${cell(g.map)} | ${cell(g.civsA.join(", "))} | ${cell(g.civsB.join(", "))} | ${cell(winner)} | ${time} | ${cell(g.vod)} |`,
          );
        });
        push();
      }
    }
  }

  if (t.matchRules) {
    push("## Lobby and draft");
    push();
    for (const [k, v] of lobbyRows(t.matchRules, t.teamSize)) push("- " + k + " · " + v);
    for (const step of guideSteps(t.matchRules, t.teamSize)) push("- " + step);
    push();
  }
  if (t.specialRules.length > 0) {
    push("## Special Rules");
    push();
    for (const rule of t.specialRules) push(`- ${rule}`);
    push();
  }

  push("## Links");
  push();
  for (const [key, value] of linkEntries) push(`- ${key}: ${value}`);
  push(`- OpenBracket: ${sourceUrl}`);
  push();

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// iCalendar (RFC 5545)
// ---------------------------------------------------------------------------

function toIcalDate(iso: string): string | null {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[1]}${match[2]}${match[3]}` : null;
}

function addOneDay(icalDate: string): string {
  const next = new Date(
    Date.UTC(Number(icalDate.slice(0, 4)), Number(icalDate.slice(4, 6)) - 1, Number(icalDate.slice(6, 8)) + 1),
  );
  return `${next.getUTCFullYear()}${pad2(next.getUTCMonth() + 1)}${pad2(next.getUTCDate())}`;
}

function compareIcalDates(a: string, b: string): number {
  return a.localeCompare(b);
}

function icalDuration(bestOf: string | undefined): string {
  const maps = Number((bestOf ?? "").match(/\d+/)?.[0]);
  if (!Number.isFinite(maps) || maps < 1) return "PT2H";
  return `PT${Math.max(1, Math.ceil((maps + 1) / 2))}H`;
}

function parseIsoInstant(iso: string): Date | null {
  const normalized = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function streamLocation(slot: ScheduleSlot): string | undefined {
  const channel = slot.streamChannel;
  if (!channel) return undefined;
  return /^https?:\/\//i.test(channel) ? channel : `https://twitch.tv/${channel}`;
}

interface TournamentEventsOptions {
  baseUrl: string;
  stamp: string;
}

export function buildTournamentEvents(
  t: TournamentRecord,
  { baseUrl, stamp }: TournamentEventsOptions,
): string[] {
  const gameLabel = GAMES[t.game]?.name ?? t.game;
  const url = `${baseUrl}/tournaments/${t.slug}`;
  const status = t.status === "cancelled" ? "CANCELLED" : "CONFIRMED";
  const categories = `CATEGORIES:${icalCategories("Esports", gameLabel)}`;
  const headline = `${t.name} — ${gameLabel} · ${t.computedTier}-Tier (${t.tierScore}/100)`;
  const uidSuffix = "@openbrackets.org";
  const overview = [
    headline,
    `Format: ${humanize(t.format)} (${humanize(t.qualificationModel)})`,
    `Prize pool: ${formatUsd(t.prizePoolUsd)}`,
    `Organizers: ${t.organizers.join(", ")}`,
    url,
  ].join("\n");
  const slotEvents: string[][] = [];

  for (const slot of broadcastSchedule(t)) {
    const start = parseIsoInstant(slot.startsAt);
    if (!start) continue;
    const page = slot.matchId ? url + "#results/" + encodeURIComponent(slot.matchId) : url;
    const location = t.isLan ? t.location : (streamLocation(slot) ?? t.location);
    const description = [
      headline,
      `${slot.title}${slot.stage ? ` · ${slot.stage}` : ""}${slot.bestOf ? ` · ${slot.bestOf}` : ""}`,
      `Prize pool: ${formatUsd(t.prizePoolUsd)}`,
      page,
    ].join("\n");
    const end = slot.endsAt ? parseIsoInstant(slot.endsAt) : null;
    const timing =
      end && end.getTime() > start.getTime()
        ? [`DTEND:${toIcalUtc(end)}`]
        : [`DURATION:${icalDuration(slot.bestOf)}`];
    slotEvents.push([
      "BEGIN:VEVENT",
      `UID:${icalToken(t.slug)}-${icalToken(slot.id)}${uidSuffix}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toIcalUtc(start)}`,
      ...timing,
      `SUMMARY:${escapeIcalText(`${t.name} · ${slot.title}`)}`,
      `DESCRIPTION:${escapeIcalText(description)}`,
      `LOCATION:${escapeIcalText(location)}`,
      `URL:${page}`,
      `STATUS:${status}`,
      "TRANSP:OPAQUE",
      categories,
      "END:VEVENT",
    ]);
  }

  if (slotEvents.length > 0) return slotEvents.flat();

  const start = toIcalDate(t.startDate);
  if (!start) return [];
  const end = toIcalDate(t.endDate) ?? start;
  const finalDay = compareIcalDates(end, start) < 0 ? start : end;
  return [
    [
      "BEGIN:VEVENT",
      `UID:${icalToken(t.slug)}${uidSuffix}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${addOneDay(finalDay)}`,
      `SUMMARY:${escapeIcalText(`${t.name} · ${gameLabel}`)}`,
      `DESCRIPTION:${escapeIcalText(overview)}`,
      `LOCATION:${escapeIcalText(t.location)}`,
      `URL:${url}`,
      `STATUS:${status}`,
      "TRANSP:TRANSPARENT",
      categories,
      "END:VEVENT",
    ],
  ].flat();
}

function buildCalendar(tournaments: TournamentRecord[], title: string, baseUrl: string): string {
  const lines: string[] = [];
  const stamp = toIcalUtc(new Date());
  for (const tournament of tournaments) {
    lines.push(...buildTournamentEvents(tournament, { baseUrl, stamp }));
  }
  return calendarDocument(
    title,
    lines,
    `${tournaments.length} esports tournament${tournaments.length === 1 ? "" : "s"} · ${baseUrl}`,
  );
}

/**
 * RFC 5545 calendar for one tournament: one VEVENT per schedule slot, or a
 * multi-day all-day VEVENT when no slots exist.
 */
export function exportTournamentIcal(tournament: TournamentRecord, baseUrl = DEFAULT_BASE_URL): string {
  return buildCalendar([tournament], `${tournament.name} · OpenBracket`, baseUrl.replace(/\/+$/, ""));
}

/** Multi-tournament subscription feed for Apple Calendar / Google Calendar. */
export function exportCalendarIcal(
  tournaments: TournamentRecord[],
  title = "OpenBracket Esports Calendar",
  baseUrl = DEFAULT_BASE_URL,
): string {
  return buildCalendar(tournaments, title, baseUrl.replace(/\/+$/, ""));
}
