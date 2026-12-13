import { seriesByEvent, seriesByNotice } from "./tournament-series";
import type { CalendarEntry } from "./calendar";
import type { Competitor } from "./catalog";
import { slugifyName, countryOf } from "./identity";

export type Preference = { version: 1; follows: string[]; hideScores: boolean };
export const initialPreferences: Preference = { version: 1, follows: [], hideScores: false };
export const preferenceKey = "openbracket:aoe2:following:v1";
export const followLimit = 500;
const allowed =
  /^(?:country:[A-Z]{2}|(?:player|elo):[1-9]\d{0,9}|(?:team|event|listing|series):[a-z0-9]+(?:-[a-z0-9]+)*)$/;

// A backup only contains typed public references and the spoiler preference.
// It cannot import addresses, scripts, drafts, editor credentials or markup.
export function readPreferences(text: string): Preference {
  const value = JSON.parse(text);
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.follows) ||
    value.follows.length > followLimit ||
    value.follows.some((key: unknown) => typeof key !== "string" || key.length > 180 || !allowed.test(key)) ||
    typeof value.hideScores !== "boolean"
  )
    throw Error("Choose an OpenBracket following backup.");
  return { version: 1, follows: [...new Set<string>(value.follows)], hideScores: value.hideScores };
}

export function changeFollow(data: Preference, keys: string[], selected: boolean) {
  const ids = new Set(data.follows);
  for (const key of keys) ids.delete(key);
  if (selected) ids.add(keys[0]);
  if (ids.size > followLimit) throw Error("You can follow up to " + followLimit + " items in this browser.");
  return readPreferences(JSON.stringify({ ...data, follows: [...ids] }));
}

type EventLink = Pick<CalendarEntry, "eloId" | "slug" | "listing">;
export function eventKeys(row: EventLink) {
  const keys: string[] = [];
  if (row.eloId) keys.push("elo:" + row.eloId);
  if (row.listing) keys.push("listing:" + row.listing);
  if (row.slug) keys.push("event:" + row.slug);
  return keys;
}

export const seriesKey = (slug: string) => "series:" + slug;

export function followsEvent(row: EventLink, follows: ReadonlySet<string>) {
  if (eventKeys(row).some((key) => follows.has(key))) return true;
  const group = (row.eloId && seriesByEvent.get(row.eloId)) || (row.listing && seriesByNotice.get(row.listing));
  return !!group && follows.has(seriesKey(group.slug));
}

export const countryKey = (code: string) => "country:" + code.toUpperCase();
export const teamKey = (name: string) => "team:" + slugifyName(name);
export const playerRef = (id: number) => "player:" + id;

export function followedPlayers(people: Competitor[], follows: ReadonlySet<string>) {
  return new Set(
    people
      .filter((p) => {
        const code = countryOf(p);
        return (
          follows.has(playerRef(p.id)) ||
          (p.team && follows.has(teamKey(p.team))) ||
          (code && follows.has(countryKey(code)))
        );
      })
      .map((p) => p.id),
  );
}

export function followedEvents(
  calendar: CalendarEntry[],
  follows: ReadonlySet<string>,
  players: ReadonlySet<number>,
) {
  return calendar.filter((row) => followsEvent(row, follows) || row.entrants.some((id) => players.has(id)));
}
