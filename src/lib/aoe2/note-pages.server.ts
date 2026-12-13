import tree from "@/content/aoe2/tech-tree.json";
import { events, civs, teams } from "./catalog";
import { oldClubs } from "./team-history.server";
import { countries } from "./countries.server";
import { countryPath } from "./countries";
import { archiveEvent, civPath, teamPath } from "./identity";
import { listingByArchive, listingPath, noticePages } from "./listings";
import { techPath } from "./tech";
import { tournamentSeries, seriesPath } from "./tournament-series";
import { MAP_CATALOG } from "../maps";
import type { Category } from "../corrections";

// Only immutable public reference routes are eligible. Native events and
// player biographies have dedicated editing workflows with different access.
function compile() {
  const topics: Record<string, [Category, string]> = {};
  function add(url: string, category: Category, name: string) {
    if (topics[url] || !/^\/(?:games\/aoe2\/|maps\/)[a-z0-9/-]+$/.test(url))
      throw Error("Unexpected reference page address " + url);
    topics[url] = [category, name];
  }
  for (const e of events)
    if (!e.emptyRecord) add(archiveEvent(e.id), "Tournament", listingByArchive.get(e.id)?.name ?? e.name);
  for (const e of noticePages) add(listingPath(e), "Tournament", e.name);
  for (const s of tournamentSeries) add(seriesPath(s.slug), "Tournament", s.name);
  for (const c of civs) add(civPath(c.name), "Civilization", c.name);
  for (const i of tree) add(techPath(i.kind, i.name), "Tech tree", i.name);
  for (const t of teams.values()) add(teamPath(t.name), "Team", t.name);
  for (const t of oldClubs.values()) add(teamPath(t), "Team", t);
  for (const c of countries) add(countryPath(c.code), "Country", c.name);
  for (const m of MAP_CATALOG) if (m.game === "aoe2") add("/maps/" + m.slug, "Map", m.name);
  return topics;
}
export const noteTopics = compile();
