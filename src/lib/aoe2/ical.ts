import { calendarDocument, escapeIcalText, icalToken, toIcalUtc } from "../exporters/ical";
import type { CalendarEntry } from "./calendar";

export type CalendarDate = Pick<
  CalendarEntry,
  "eloId" | "listing" | "href" | "source" | "start" | "end" | "time" | "name" | "slug"
>;

export const origin = "https://openbrackets.org";

export function calendarId(event: CalendarDate) {
  if (event.slug) return event.slug;
  if (event.eloId) return "elo-" + event.eloId;
  if (event.listing) return "listing-" + event.listing;
  throw new Error("Missing calendar identifier");
}

/** RFC 5545 end dates for all-day events are exclusive. A time with no
 * announced duration is an instant. An inexact finish gets only a start. */
export function calendarLines(event: CalendarDate, stamp: string): string[] {
  const hasEnd = event.end.length === 10;
  const url = new URL(event.href, origin);
  return [
    "BEGIN:VEVENT",
    "UID:" + icalToken(calendarId(event)) + "@openbrackets.org",
    "DTSTAMP:" + stamp,
    ...(event.time
      ? ["DTSTART:" + toIcalUtc(new Date(event.start + "T" + event.time + ":00Z"))]
      : [
          "DTSTART;VALUE=DATE:" + event.start.replaceAll("-", ""),
          "DTEND;VALUE=DATE:" +
            new Date(Date.parse(hasEnd ? event.end : event.start) + 86400000)
              .toISOString()
              .slice(0, 10)
              .replaceAll("-", ""),
        ]),
    "SUMMARY:" + escapeIcalText(event.name + (hasEnd ? "" : " · Starts")),
    "URL:" + url.href,
    "DESCRIPTION:" + escapeIcalText("Dates from " + (event.source ?? "OpenBracket")),
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function singleCalendar(event: CalendarDate, now = new Date()) {
  return calendarDocument(event.name, calendarLines(event, toIcalUtc(now)));
}
