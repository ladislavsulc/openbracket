import { gauntletStages, guestNames, guestStandings } from "./guest-events";
import { league, teamEvents, teamParticipants } from "./team-history";
import official from "@/content/aoe2/official.json";
import type { Competition } from "./catalog";
import { HUB, combineCalendar, mergeArchive, canRepresentListing, range, type CalendarEntry } from "./calendar";
import { archiveEvent, slugifyName } from "./identity";

export type Listing = {
  slug: string;
  name: string;
  start: string;
  /** YYYY-MM when an organizer has only announced a closing month. */
  end: string;
  source: string;
  sourceName: string;
  supportingSource?: { label: string; href: string };
  kind: "official" | "community" | "team";
  checked: string;
  detailsChecked?: string;
  host?: string;
  size?: number;
  format?: string;
  prize?: number;
  location?: string;
  time?: string;
  note?: string;
  native?: string;
  archive?: number;
  related?: string;
  field?: number;
  stages?: { label: string; start: string; end: string }[];
};

export const officialCalendar = "https://www.ageofempires.com/eventscalendar/";
export const officialChecked = official.reduce((date, e) => (e.checked > date ? e.checked : date), "");

// Supplemental facts are checked against the individual event URLs. Refreshing
// calendar dates must never silently re-date these editorial checks.
const details: Record<number, Partial<Listing>> = {
  129288: { host: "Mario Ovalle", format: "1v1", size: 1, prize: 15000, location: "Online" },
  134733: {
    host: "BEING ESPORTS",
    format: "1v1",
    size: 1,
    prize: 50000,
    archive: 915,
    native: "the-garrison-2026",
  },
  135485: {
    host: "MembTV",
    format: "1v1",
    size: 1,
    location: "Online",
    note: "The event name and prize pool are still to be announced.",
  },
  135486: {
    host: "T90Official",
    size: 1,
    format: "1v1 league",
    location: "Online",
    native: "t90-titans-league-6-platinum",
    prize: 100000,
    note: "The season’s qualifying leagues take place in December 2026 and January 2027.",
  },
  135487: {
    host: "JonSlow",
    size: 1,
    format: "1v1 · Sudden Death",
    prize: 20000,
    location: "Online",
    archive: 906,
  },
  135492: {
    host: "Fusion Esports League",
    size: 1,
    format: "1v1 · LAN",
    prize: 50000,
    location: "Czocha Castle, Poland",
    related: "royal-blood-aoe-ii-qualifier",
  },
};

const dates: Listing[] = official.map(({ id, ...entry }) => ({
  ...entry,
  kind: "official",
  sourceName: "World’s Edge",
  ...(details[id] && { ...details[id], detailsChecked: "2026-12-12" }),
}));

// First-party announcements outside the rolling list and events from
// community organizers. Keep distinct stages separate from the main draw.
const announcements: Listing[] = [
  {
    slug: "t90-titans-league-6-gold-replacement-qualifier",
    name: "T90 Titans League 6: Gold Replacement Qualifier",
    start: "2026-12-12",
    end: "2026-12-20",
    checked: "2026-12-23",
    kind: "community",
    sourceName: "Esports Charts",
    source: "https://escharts.com/tournaments/aoe/t90-titans-league-6-gold-replacement-qualifier",
    supportingSource: {
      label: "T90Official · December 12 broadcast",
      href: "https://www.youtube.com/watch?v=EDRRv_jVywc",
    },
    host: "T90Official",
    format: "1v1 qualifier",
    size: 1,
    archive: 923,
    related: "t90s-titans-league-season-6",
    note: "This qualifying bracket fills a place in Gold League. The Bronze League draw for the same week has its own results.",
  },
  {
    slug: "rage-forest-christmas-2026",
    name: "Rage Forest: Christmas Showmatch",
    start: "2026-12-13",
    end: "2026-12-13",
    checked: "2026-12-13",
    kind: "community",
    sourceName: "Esports Charts",
    source: "https://escharts.com/tournaments/aoe/rage-forest-christmas-showmatch",
    prize: 100,
    format: "4v4 showmatch",
    size: 4,
    field: 2,
    note: "A separate Black Forest exhibition. The winner does not count towards the main Rage Forest series titles.",
  },
  {
    slug: "turkiye-challenge-league-3",
    name: "Türkiye Challenge League 3",
    start: "2026-12-14",
    end: "2027-01-17",
    checked: "2026-12-13",
    kind: "community",
    sourceName: "Esports Charts",
    source: "https://escharts.com/tournaments/aoe/turkiye-challenge-league-3",
    location: "Türkiye",
    format: "League",
    note: "Published dollar values differ. The prize pool is left open until the organizer confirms the amounts.",
  },
  {
    slug: "mappa-mundi-season-1",
    name: "Mappa Mundi · Season 1",
    host: "jasouki",
    start: "2027-01-18",
    end: "2027-03-28",
    checked: "2026-12-13",
    kind: "community",
    sourceName: "Esports Charts",
    source: "https://escharts.com/tournaments/aoe/mappa-mundi",
    supportingSource: {
      label: "Organizer announcement on AoEZone",
      href: "https://aoezone.net/tags/tournament/",
    },
    size: 1,
    prize: 100,
    format: "1v1 · Groups + playoffs",
    note: "The first season centers on custom random maps. The listed prize applies to the top division.",
  },
  {
    slug: "rusaoc-cup-196",
    name: "Rusaoc Cup 196 · Enemy Entree",
    start: "2026-12-19",
    end: "2026-12-19",
    checked: "2026-12-13",
    kind: "community",
    sourceName: "GoodGame",
    source: "https://goodgame.ru/cups/rusaoc-cup-196-9351",
    size: 3,
    format: "3v3 · Enemy Entree",
    note: "Teams of three play the final December cup. January qualifiers for the annual final have separate registration pages.",
  },
  ...(
    [
      [197, 1, "2027-01-09", "Arabian Desert", 9352],
      [198, 2, "2027-01-16", "Four Lakes", 9353],
      [199, 3, "2027-01-23", "Arena", 9354],
    ] as const
  ).map(([id, stage, date, map, ref]): Listing => ({
    slug: "rusaoc-cup-" + id,
    name: "Rusaoc Cup " + id + " · Qualifier " + stage,
    start: date,
    end: date,
    checked: "2026-12-13",
    kind: "community",
    sourceName: "GoodGame",
    source: "https://goodgame.ru/cups/rusaoc-cup-" + id + "-" + ref,
    format: "Qualifier · " + map,
    related: "rusaoc-cup-200",
    note: "The registration page lists " + map + " for this qualifying cup. The annual final has its own draw.",
  })),
  {
    slug: "rusaoc-cup-200",
    name: "Rusaoc Cup 200 · 2026 annual final",
    start: "2027-01-30",
    end: "2027-01-30",
    checked: "2026-12-13",
    kind: "community",
    sourceName: "GoodGame",
    source: "https://goodgame.ru/cups/rusaoc-cup-200-9355",
    format: "Annual final",
    note: "The final closes the 2026 season in January 2027. Cups 197, 198 and 199 are its three qualifying events.",
  },
  {
    slug: "kings-gauntlet",
    name: "The King’s Gauntlet",
    kind: "community",
    host: "Hera",
    format: "1v1 · Double elimination",
    start: "2026-06-18",
    end: "2026-06-21",
    field: 16,
    size: 1,
    prize: 7000,
    source: "https://aoe2.criticalbit.gg/kings-gauntlet/",
    sourceName: "Event tracker",
    checked: "2026-12-13",
    note: "The $10,000 main competition split $3,000 across the ladder race and $7,000 across the bracket. The bonus showmatches had separate prize pools.",
  },
  {
    slug: "kings-gauntlet-bonus-ffa",
    name: "The King’s Gauntlet · Bonus showmatch 2",
    kind: "community",
    host: "Hera",
    format: "Free-for-all",
    start: "2026-06-22",
    end: "2026-06-22",
    field: 8,
    prize: 5940.4,
    source: guestStandings.get("kings-gauntlet-bonus-ffa")!.source,
    sourceName: "Esports Earnings",
    checked: "2026-12-13",
  },
  {
    slug: "royal-blood-aoe-ii-qualifier",
    name: "Royal Blood: AoE II · Qualifier",
    start: "2027-01-11",
    end: "2027-01-24",
    checked: "2026-12-12",
    kind: "official",
    sourceName: "World’s Edge",
    source: "https://www.ageofempires.com/events/royal-blood-aoe-ii/",
    size: 1,
    format: "1v1 · Qualifier",
    related: "royal-blood-aoe-ii",
    host: "Fusion Esports League",
  },
  {
    slug: "the-league-2026",
    name: "The League 2026",
    start: "2026-08-10",
    end: "2026-09-20",
    checked: "2026-12-12",
    kind: "official",
    sourceName: "World’s Edge",
    source: "https://www.ageofempires.com/events/the-league/",
    format: "3v3",
    size: 3,
    field: 21,
    host: "Daniela, Rbase, sieste",
    prize: 75000,
    location: "Online",
    related: "the-league-2026-final",
    stages: [
      { label: "Qualifiers", start: "2026-07-18", end: "2026-08-02" },
      { label: "Main event", start: "2026-08-10", end: "2026-09-20" },
    ],
  },
  {
    slug: "the-league-2026-final",
    name: "The League 2026 · LAN final",
    start: "2026-11-28",
    end: "2026-11-28",
    checked: "2026-12-12",
    kind: "official",
    sourceName: "World’s Edge",
    source: "https://www.ageofempires.com/events/the-league/",
    size: 3,
    field: 2,
    format: "3v3 · LAN",
    location: "The Garrison 2026",
    related: "the-league-2026",
  },
  {
    slug: "duo-competition-2027",
    name: "Dúo Competition",
    start: "2027-02-08",
    end: "2027-03-29",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AOEGuilds",
    source: "https://www.aoeguilds.com/tournaments/duo",
    size: 2,
    format: "2v2 · Michi Death Match",
    field: 32,
    note: "The single-elimination draw uses a 15-minute treaty and a 400 population limit. Check entry requirements on the event page.",
  },
  {
    slug: "osv-etpr-2026",
    name: "CBA Showmatch · OsV vs ETPR",
    start: "2026-12-20",
    end: "2026-12-20",
    time: "17:00",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AOE2.COM",
    source: "https://aoe2.com/t/1001",
    size: 4,
    format: "4v4 · Castle Blood Requiem",
    field: 2,
  },
  {
    slug: "outpost-cup-2",
    name: "Outpost Cup 2",
    start: "2026-11-30",
    end: "2026-12-20",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AoE2Germany",
    source: "https://aoe2germany.de/outpost-cup/2",
    size: 1,
    format: "1v1 · Groups + playoffs",
    field: 8,
    host: "AoE2Germany",
    stages: [
      { label: "Opening series · Bo3", start: "2026-11-30", end: "2026-12-04" },
      { label: "Winners and losers · Bo3", start: "2026-12-05", end: "2026-12-09" },
      { label: "Deciding series · Bo3", start: "2026-12-10", end: "2026-12-14" },
      { label: "Semifinals · Bo3", start: "2026-12-15", end: "2026-12-18" },
      { label: "Third place and final · Bo3", start: "2026-12-19", end: "2026-12-20" },
    ],
  },
  {
    slug: "aoe2germany-2v2-season-8",
    name: "AoE2Germany 2v2 Liga · Season 8",
    start: "2026-11-16",
    end: "2027-01",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AoE2Germany",
    source: "https://aoe2germany.de/2v2liga",
    size: 2,
    host: "AoE2Germany",
    format: "2v2 · Double round robin",
    note: "The league is scheduled to finish in late January. The organizer has not specified a final day.",
  },
  {
    slug: "unveiled-deathmatch-2026",
    name: "Shrouded: Unveiled Deathmatch",
    start: "2026-11-16",
    end: "2026-12-13",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AOEGuilds",
    source: "https://www.aoeguilds.com/tournaments/unveiled-deathmatch",
    size: 1,
    format: "1v1 · Death Match",
    note: "Registration closed on November 13. These dates cover the published window for weekly sets.",
  },
  {
    slug: "forest-nothing-community-championship-2026",
    name: "Forest Nothing Community Championship",
    start: "2026-09-12",
    end: "2026-09-20",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AOEGuilds",
    source: "https://www.aoeguilds.com/tournaments/forest-nothing-community-championship",
    size: 1,
    format: "1v1 · Single elimination",
    field: 16,
    note: "Each game uses a mirror civilization matchup.",
  },
  {
    slug: "triple-threat-2026",
    name: "Triple Threat",
    start: "2026-06-28",
    end: "2026-08",
    checked: "2026-12-12",
    kind: "community",
    sourceName: "AoE2Germany",
    source: "https://aoe2germany.de/triple-threat",
    size: 3,
    format: "3v3 · Groups + playoffs",
    host: "AoE2Germany",
    note: "The handbook schedules one set each week, with playoffs after round-robin groups. It estimates a late August finish.",
  },
];

const teamListings: Listing[] = teamEvents
  .filter((e) => e.slug !== league)
  .map((e) => ({
    slug: e.slug,
    name: e.name,
    start: e.start,
    end: e.end,
    source: e.source,
    sourceName: "Esports Earnings",
    kind: "team",
    checked: e.checked,
    archive: e.archive,
    field: e.field,
    size: e.size,
    format: e.format,
    prize: e.prize,
    host: gauntletStages.some(([key]) => key === e.slug) ? "Hera" : undefined,
  }));
export const listings = [...dates, ...announcements, ...teamListings].sort((a, b) =>
  b.start.localeCompare(a.start),
);
export const noticePages = listings.filter((item) => !item.archive);
export const byListing = new Map(listings.map((item) => [item.slug, item]));
export const listingByArchive = new Map(
  listings.filter((item) => item.archive).map((item) => [item.archive!, item]),
);
export const listingPath = (item: Listing) =>
  item.archive ? archiveEvent(item.archive) : HUB + "/tournaments/" + item.slug;

export function sameNameAndStart(item: Listing, row: Pick<CalendarEntry, "name" | "start">) {
  return item.start === row.start && slugifyName(item.name) === slugifyName(row.name);
}

export function listingMatches(item: Listing, row: CalendarEntry) {
  // A new archive row needs a reviewed ID before it can replace an announcement's URL.
  if (!row.slug) return !!item.archive && item.archive === row.eloId;
  if (!canRepresentListing(row)) return false;
  if (item.native && row.slug !== item.native) return false;
  if (item.archive && row.eloId && item.archive !== row.eloId) return false;
  return (
    item.native === row.slug ||
    (!!item.archive && item.archive === row.eloId) ||
    row.slug === item.slug ||
    sameNameAndStart(item, row)
  );
}

export function gameCalendar(source: readonly Competition[], native: CalendarEntry[]): CalendarEntry[] {
  return withListings(combineCalendar(source, native));
}

// Small enough to travel in the cached homepage template. Public handles,
// participants and score tables stay in their own on-demand directories.
export type CalendarKey = [id: number, name: string, start: string, end: string];
export function calendarKeys(source: readonly Competition[]): CalendarKey[] {
  return source.filter((e) => !e.emptyRecord).map((e) => [e.id, e.name, e.start, e.end]);
}

export function calendarCount(keys: readonly CalendarKey[], native: CalendarEntry[]) {
  const archive = keys.map(([eloId, name, start, end]) => ({
    eloId,
    name,
    start,
    end,
    href: archiveEvent(eloId),
    participants: 0,
    entrants: [],
    series: null,
  }));
  return withListings(mergeArchive(archive, native)).length;
}

function withListings(merged: CalendarEntry[]) {
  for (const item of listings) {
    const index = merged.findIndex((row) => listingMatches(item, row));
    const guests = guestNames.get(item.slug);
    const squads = teamParticipants(item.slug) ?? (guests && { entrants: [], entrantNames: guests });
    const label = { listing: item.slug, kind: item.kind, size: item.size, time: item.time };
    if (index >= 0) {
      const row = merged[index];
      merged[index] = {
        ...row,
        ...label,
        size: row.size ?? item.size,
        format: row.format || item.format,
        prize: row.prize ?? item.prize,
        source: row.source ?? item.source,
        ...(squads && {
          entrants: [...new Set([...row.entrants, ...squads.entrants])],
          entrantNames: [...new Set([...(row.entrantNames ?? []), ...squads.entrantNames])],
          ...(!row.slug &&
            item.kind === "team" && {
              name: item.name,
              participants: item.field ?? 0,
              prize: item.prize,
              start: item.start,
              end: item.end,
            }),
        }),
      };
      continue;
    }
    merged.push({
      ...label,
      name: item.name,
      href: listingPath(item),
      start: item.start,
      end: item.end,
      source: item.source,
      entrants: [],
      series: null,
      format: item.format,
      prize: item.prize,
      participants: item.field ?? 0,
      ...squads,
    });
  }
  return merged.sort((a, b) => b.end.localeCompare(a.end) || b.start.localeCompare(a.start));
}

export function listingDates(item: Listing) {
  return range(item.start, item.end) + (item.time ? " · " + item.time + " UTC" : "");
}
