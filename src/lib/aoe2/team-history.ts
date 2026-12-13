import raw from "@/content/aoe2/team-events.json";
import { HUB } from "./calendar";
import { archiveEvent, slugifyName } from "./identity";

// Numeric slots are reviewed tournament identities. A source may list a
// substitute, a retired player or an ambiguous handle without an Elo profile.
export type TeamPlace = [place: number | string, team: string, roster: (number | string)[], country?: string];
export type TeamEdition = {
  slug: string;
  name: string;
  division?: number;
  archive?: number;
  size?: number;
  format: string;
  field?: number;
  start: string;
  end: string;
  prize: number;
  source: string;
  rules?: string;
  checked: string;
  placements: TeamPlace[];
};
export const teamHistory = HUB + "/teams/history";
export const teamEvents: TeamEdition[] = raw as TeamEdition[];
export const teamArchived = new Map(teamEvents.filter((e) => e.archive).map((e) => [e.archive!, e]));
export const teamEditions = new Map<string, TeamEdition[]>();
for (const event of teamEvents) {
  const list = teamEditions.get(event.slug) ?? [];
  list.push(event);
  teamEditions.set(event.slug, list);
}
export const teamResultsChecked = teamEvents.reduce(
  (date, e) => (e.checked < date ? e.checked : date),
  teamEvents[0].checked,
);
export const teamTitle = (e: TeamEdition) => e.name + (e.division ? " · Division " + e.division : "");
export const teamAnchor = (e: TeamEdition) => (e.division ? "division-" + e.division : "standings");
export const teamResultPath = (e: TeamEdition) =>
  (e.archive ? archiveEvent(e.archive) : HUB + "/tournaments/" + e.slug) + "#" + teamAnchor(e);

export const leagueFinal = "the-league-2026-final";
export const league = "the-league-2026";
export const leagueDivisionOne = teamEditions.get(league)!.find((e) => e.division === 1)!;
export const leagueReport =
  "https://www.reddit.com/r/aoe2/comments/1y7y9uw/the_league_grand_final_post_match_discussion/";
export const leagueSeries: [map: string, duration: string, side: 0 | 1][] = [
  ["Nomad", "43:01", 0],
  ["Arabia", "33:40", 1],
  ["Grand Bara", "38:46", 0],
  ["Frontline", "47:10", 1],
  ["Enemy Archipelago", "30:11", 1],
  ["Migration", "40:25", 1],
  ["Menindee", "51:18", 0],
  ["Tres Leches", "35:13", 0],
  ["Crescent", "1:18:35", 0],
];

export function teamParticipants(slug: string) {
  const rows =
    slug === leagueFinal
      ? leagueDivisionOne.placements.slice(0, 2)
      : teamEditions.get(slug)?.flatMap((e) => e.placements);
  if (!rows) return;
  const entrants = new Set<number>(),
    names = new Set<string>();
  for (const [, team, roster] of rows) {
    names.add(team);
    for (const member of roster) {
      if (typeof member === "number") entrants.add(member);
      else names.add(member);
    }
  }
  return { entrants: [...entrants], entrantNames: [...names] };
}

// Never infer a historical club from today's roster. Ad-hoc squads stay on
// the event page unless their connection to a club has been checked.
export const formerClubs = [
  "Aftermath",
  "GamerLegion",
  "Heresy",
  "mYinsanity",
  "Team Secret",
  "Tempo Storm",
  "TyRanT",
  "SY",
  "Fox",
  "White Wolf Palace",
  "YinYang",
  "Frantic",
  "Brazukas",
  "Lords of Skull",
  "Suomi",
  "Vietnam Legends",
  "Legion Clan",
  "BsK",
  "Revenge of Knight",
  "ThuG",
  "MyST",
  "Tsu",
  "poZ",
  "Nadya’s Boys",
];
const clubAliases = new Map([
  ["TyRanT Legends", "TyRanT"],
  ["TyRanT Warlords", "TyRanT"],
  ["RVK", "Revenge of Knight"],
  ["Nocturna eSports A", "Nocturna eSports"],
  ["Aftermath D", "Aftermath"],
  ["Heresy B", "Heresy"],
  ["Team Heresy", "Heresy"],
  ["Fox A", "Fox"],
  ["Team Vitality", "Vitality"],
  ["GamerLegion A", "GamerLegion"],
  ["Team GamerLegion", "GamerLegion"],
  ["GL Honeybadgers", "GamerLegion"],
  ["Aftermath B", "Aftermath"],
  ["LingYuan A", "LingYuan"],
  ["DarkSidE A", "DarkSidE"],
  ["The BrotherHood Kappa A", "BrotherHood Kappa"],
  ["new Chapter B", "new Chapter"],
]);
export const clubSlug = (name: string) => slugifyName(clubAliases.get(name) ?? name);
