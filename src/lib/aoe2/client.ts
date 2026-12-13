import { dateLeads, dateCheckTerms, dateCheckPath } from "./date-leads";
import { lineupLink, lineupNames } from "./lineup-names";
import { countryPath } from "./countries";
import type { TournamentSeries } from "./tournament-series";
import { getCountryName } from "@/lib/countries";
import type { Competition, Competitor, Civilization } from "./catalog";
import { archiveEvent, archiveProfile, aliasesOf, civPath, countryOf, teamPath } from "./identity";
import { EO, HUB, searchText } from "./calendar";
import { listingPath, type Listing } from "./listings";
import { kindLabel, techPath, type TechItem } from "./tech";

export type Catalog = {
  asOf: string;
  playersChecked?: string;
  eventsChecked?: string;
  players: Competitor[];
  events: Competition[];
  listings?: Listing[];
  countries?: string[];
  historicalTeams?: string[];
  releases?: { kind: string; version: string; date: string; url: string }[];
  tournamentSeries?: TournamentSeries[];
  civs: Civilization[];
  items?: Pick<TechItem, "name" | "kind">[];
};
let loading: Promise<Catalog> | undefined;
export function loadCatalog(): Promise<Catalog> {
  if (!loading) {
    loading = fetch("/api/v1/aoe2/catalog", { signal: AbortSignal.timeout(12_000) })
      .then(async (response) => {
        if (!response.ok) throw new Error("Cannot load AoE2 data.");
        const body: Catalog = await response.json();
        if (!body.players?.length || !body.events?.length || !body.civs?.length)
          throw new Error("Incomplete AoE2 data.");
        return body;
      })
      .catch((error) => {
        loading = undefined;
        throw error;
      });
  }
  return loading;
}

const terms = new WeakMap<Competitor, string>();
export function playerSearch(p: Competitor) {
  const cached = terms.get(p);
  if (cached) return cached;
  const country = countryOf(p);
  const value = [
    p.name,
    ...aliasesOf(p),
    p.account?.handle ?? "",
    p.team ?? "",
    country ?? "",
    getCountryName(country) ?? "",
  ]
    .map(searchText)
    .join(" ");
  terms.set(p, value);
  return value;
}

export function searchCatalog(catalog: Catalog, query: string, limit = 8) {
  const tokens = query
    .split(/\s+/)
    .map(searchText)
    .filter((t) => t && !["aoe2", "aoeii", "aoe2de"].includes(t));
  if (!tokens.length) return [];
  const found: { label: string; hint: string; href: string; score: number }[] = [];
  const term = tokens.join("");
  function add(label: string, hint: string, href: string, index = searchText(label), alias = false) {
    if (!tokens.every((t) => index.includes(t))) return;
    const name = searchText(label);
    const score = name === term || alias ? 3 : name.startsWith(term) ? 2 : name.includes(term) ? 1 : 0;
    found.push({ label, hint, href, score });
  }
  const teams = new Set<string>();
  const profile = Number(query.trim().match(/^(?:de\s*)?#?(\d+)$/i)?.[1]);
  for (const p of catalog.players) {
    if (profile && p.account?.id === profile) {
      found.push(
        { label: p.name, hint: "Tournament player · DE #" + profile, href: archiveProfile(p.id), score: 5 },
        {
          label: p.account.handle,
          hint: "Ranked account · DE #" + profile,
          href: HUB + "/ladder?mode=" + p.account.mode + "&profile=" + profile,
          score: 4,
        },
      );
      continue;
    }
    if (p.team && !p.newTeam) teams.add(p.team);
    add(
      p.name,
      p.rank ? "Player · #" + p.rank : "Player",
      p.sourceOnly ? EO + p.path : archiveProfile(p.id),
      playerSearch(p),
      aliasesOf(p).some((name) => searchText(name) === term),
    );
  }
  if (term.length >= 2) {
    // One link per literal handle, with event records still separate on arrival.
    for (const handle of new Set(lineupNames.map((entry) => entry.handle))) {
      add(handle, "Event lineups", lineupLink(handle));
    }
  }
  for (const code of catalog.countries ?? []) {
    const label = getCountryName(code);
    if (label)
      add(
        label,
        "Players by country",
        countryPath(code),
        searchText(label + " " + code),
        term === code.toLowerCase(),
      );
  }
  for (const name of catalog.historicalTeams ?? [])
    if (!teams.has(name)) add(name, "Historical team results", teamPath(name));
  for (const team of teams) add(team, "Team", teamPath(team));
  for (const group of catalog.tournamentSeries ?? [])
    add(
      group.name,
      "Tournament series",
      HUB + "/tournaments/series/" + group.slug,
      searchText([group.name, ...(group.aliases ?? [])].join(" ")),
      group.aliases?.some((alias) => searchText(alias) === term),
    );
  for (const e of catalog.events)
    if (!e.emptyRecord)
      add(
        e.name,
        e.start.slice(0, 4) + " tournament",
        e.sourceOnly ? EO + e.path : archiveEvent(e.id),
        searchText(e.name + " " + e.start.slice(0, 4)),
      );
  for (const entry of catalog.listings ?? []) {
    if (!entry.archive)
      add(
        entry.name,
        entry.start.slice(0, 4) + " · " + entry.sourceName,
        listingPath(entry),
        searchText([entry.name, entry.host, entry.format, entry.start.slice(0, 4)].join(" ")),
      );
  }
  for (const row of dateLeads)
    add(row.name, row.field + " to confirm", dateCheckPath(row), dateCheckTerms(row));
  for (const item of catalog.items ?? []) add(item.name, kindLabel(item.kind), techPath(item.kind, item.name));
  for (const c of catalog.civs)
    add(c.name, "Civilization", civPath(c.name), [c.name, ...c.units, ...c.techs].map(searchText).join(" "));
  for (const row of catalog.releases ?? [])
    add(
      row.kind + " " + row.version,
      "Patch notes · " + row.date,
      HUB + "/updates?q=" + row.version,
      searchText("patch notes build " + row.kind + " " + row.version),
      row.version === term,
    );
  return found.sort((a, b) => b.score - a.score).slice(0, limit);
}
