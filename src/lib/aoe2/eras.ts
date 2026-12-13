import type { CalendarEntry } from "./calendar";
import type { Match } from "./series";

// This is a date boundary, not a claim about a particular match's executable.
export const deLaunch = "2019-11-14";
export const launchArticle = "https://www.ageofempires.com/news/age-of-empires-ii-now-available/";
export const eras: [string, string][] = [
  ["de", "DE era"],
  ["classic", "Before DE"],
];
export const isEra = (value: string) => value === "de" || value === "classic";
export const seasonOptions = (years: string[]): (string | [string, string])[] => [
  ["", "All years"],
  ...eras,
  ...years,
];

export function inEra(value: string, date: string | null | undefined) {
  if (!isEra(value)) return true;
  if (!date || (date.startsWith("2019") && date.length !== 10)) return false;
  return value === "de" ? date >= deLaunch : date < deLaunch;
}
export function eventPeriod(value: string, event: { start: string; end: string }) {
  if (!value) return true;
  if (isEra(value)) return inEra(value, event.start);
  return event.start.slice(0, 4) <= value && event.end.slice(0, 4) >= value;
}
export function seriesPeriod(value: string, m: Pick<Match, "date" | "season">) {
  if (!value) return true;
  if (isEra(value)) return inEra(value, m.date ?? m.season);
  return (m.date?.slice(0, 4) ?? m.season) === value;
}
export function playersInEra(value: string, events: readonly Pick<CalendarEntry, "start" | "entrants">[]) {
  const members = new Set<number>();
  for (const event of events) if (inEra(value, event.start)) for (const id of event.entrants) members.add(id);
  return members;
}
