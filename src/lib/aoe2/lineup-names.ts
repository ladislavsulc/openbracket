import { HUB, searchText } from "./calendar";
import { inEra } from "./eras";
import { guestNames, guestStandings } from "./guest-events";
import { byListing, listingPath } from "./listings";
import { teamAnchor, teamEvents, teamResultPath, teamTitle } from "./team-history";

export type UnlinkedAppearance = {
  ref: string;
  handle: string;
  event: string;
  start: string;
  source: string;
  href: string;
  team?: string;
};

// A written handle is a single appearance. It must not group people across
// tournaments or create a player identity until a contributor verifies it.
function unlinkedAppearances() {
  const result: UnlinkedAppearance[] = [];
  for (const event of teamEvents) {
    for (const [, team, roster] of event.placements)
      for (const member of roster) {
        if (typeof member !== "string") continue;
        result.push({
          ref: event.slug + "/" + teamAnchor(event),
          handle: member,
          event: teamTitle(event),
          start: event.start,
          source: event.source,
          href: teamResultPath(event),
          team,
        });
      }
  }
  for (const [slug, handles] of guestNames) {
    const event = byListing.get(slug)!;
    for (const handle of handles)
      result.push({
        ref: slug,
        handle,
        event: event.name,
        start: event.start,
        source: guestStandings.get(slug)!.source,
        href: listingPath(event) + "#standings",
      });
  }
  return result.sort((a, b) => b.start.localeCompare(a.start) || a.handle.localeCompare(b.handle, "en"));
}

export const lineupNames = unlinkedAppearances();
export const lineupId = (row: Pick<UnlinkedAppearance, "ref" | "handle">) => row.ref + "|" + row.handle;
export const lineupById = new Map(lineupNames.map((row) => [lineupId(row), row]));
export function validLineupIds(ids: readonly string[]) {
  return new Set(ids).size === ids.length && ids.every((id) => lineupById.has(id));
}
export function identifyAppearance(id: string) {
  const row = lineupById.get(id);
  return row ? [row.handle, row.team, row.event].filter(Boolean).join(" · ") : id;
}
export const lineupDirectory = HUB + "/players?view=lineups";
export const lineupLink = (name: string) => lineupDirectory + "&q=" + encodeURIComponent(name);
export function suggestLineupProfile(entry: UnlinkedAppearance) {
  return "/studio/players/new?" + new URLSearchParams({ name: entry.handle, lineup: entry.ref });
}

export function findLineupNames(q: string, era = "") {
  const tokens = q.split(/\s+/).map(searchText).filter(Boolean);
  const key = searchText(q);
  return lineupNames
    .filter((item) => {
      if (!inEra(era, item.start)) return false;
      if (!tokens.length) return true;
      const value = searchText([item.handle, item.team, item.event, item.start.slice(0, 4)].join(" "));
      return tokens.every((t) => value.includes(t));
    })
    .sort((a, b) => Number(searchText(b.handle) === key) - Number(searchText(a.handle) === key));
}
