import type { Fixture } from "./fixture-index";
import type { LocalIndex } from "./local";
import { gameCalendar } from "./listings";
import { HUB, period, type CalendarEntry } from "./calendar";
import { followsEvent } from "./follow";
import { calendarId, origin } from "./ical";
import { calendarDocument, escapeIcalText, icalToken, toIcalUtc } from "../exporters/ical";

export const schedulePath = HUB + "/schedule";
export type ScheduleItem = Fixture & { tournament: CalendarEntry; href: string };

export function scheduledFixtures(local?: LocalIndex): ScheduleItem[] {
  const events = gameCalendar([], local?.events ?? []);
  const byHref = new Map(events.map((row) => [row.href, row]));
  const rows: ScheduleItem[] = [];
  const starting = new Set<string>();
  for (const f of local?.fixtures ?? []) {
    const tournament = byHref.get(f.event);
    if (!tournament || tournament.status === "cancelled") continue;
    if (f.startsAt) starting.add(f.event + "|" + f.startsAt);
    rows.push({
      ...f,
      tournament,
      href: f.event + (f.matchId ? "#results/" + encodeURIComponent(f.matchId) : "#schedule"),
    });
  }
  // An announcement with only a starting day belongs on the calendar.
  // Never turn it into a midnight fixture.
  for (const tournament of events) {
    if (!tournament.time || tournament.status === "cancelled") continue;
    const startsAt = tournament.start + "T" + tournament.time + ":00.000Z";
    if (starting.has(tournament.href + "|" + startsAt)) continue;
    rows.push({
      event: tournament.href,
      href: tournament.href,
      id: "announcement",
      title: tournament.name,
      format: tournament.format,
      startsAt,
      tournament,
    });
  }
  return rows.sort(
    (a, b) =>
      (a.startsAt ?? "").localeCompare(b.startsAt ?? "") ||
      a.tournament.name.localeCompare(b.tournament.name) ||
      a.title.localeCompare(b.title),
  );
}

export function timeInZone(zone: string) {
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return (time: string | number) => {
    const parts = Object.fromEntries(
      format.formatToParts(new Date(time)).map((part) => [part.type, part.value]),
    );
    return { day: parts.year + "-" + parts.month + "-" + parts.day, time: parts.hour + ":" + parts.minute };
  };
}

export function fixtureLive(row: ScheduleItem, now: number) {
  if (
    row.status !== "live" ||
    !row.tournament.liveAt ||
    period(row.tournament, new Date(now).toISOString().slice(0, 10)) !== "current"
  )
    return false;
  const age = now - Date.parse(row.tournament.liveAt);
  return (
    age >= -300000 && age < 86400000 && (!row.startsAt || Math.abs(Date.parse(row.startsAt) - now) < 86400000)
  );
}

export function fixtureFollowed(row: ScheduleItem, follows: ReadonlySet<string>, players: ReadonlySet<number>) {
  if (followsEvent(row.tournament, follows)) return true;
  // A known pairing should never match every entrant in a large tournament.
  return (row.matchId ? (row.players ?? []) : row.tournament.entrants).some(
    (id) => players.has(id) || follows.has("player:" + id),
  );
}

export function scheduleCalendar(items: ScheduleItem[], hideNames = false, now = new Date()) {
  const stamp = toIcalUtc(now);
  return calendarDocument(
    "AoE2 match schedule",
    items.flatMap((row) => {
      if (!row.startsAt) return [];
      const { tournament: t } = row;
      const event = calendarId(t);
      const uid = row.id === "announcement" ? event : event + "-" + row.id.replace(/^slot:/, "");
      const title = [t.name, !hideNames && row.title !== t.name ? row.title : undefined]
        .filter(Boolean)
        .join(" · ");
      const url = new URL(row.href, origin).href;
      const details = [!hideNames && row.stage, row.format, !hideNames && (row.channel || t.stream), url]
        .filter(Boolean)
        .join("\n");
      return [
        "BEGIN:VEVENT",
        "UID:" + icalToken(uid) + "@openbrackets.org",
        "DTSTAMP:" + stamp,
        "DTSTART:" + toIcalUtc(new Date(row.startsAt)),
        ...(row.endsAt ? ["DTEND:" + toIcalUtc(new Date(row.endsAt))] : []),
        "SUMMARY:" + escapeIcalText(title),
        "URL:" + url,
        "DESCRIPTION:" + escapeIcalText(details),
        "END:VEVENT",
      ];
    }),
  );
}
