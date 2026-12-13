import { getCountryName, resolveCountryCode } from "@/lib/countries";
import { HUB, searchText } from "./calendar";
import type { Competitor } from "./catalog";
import { countryOf } from "./identity";
import type { LadderRow } from "./ladder";

export const countriesPath = HUB + "/countries";
export const countryPath = (code: string) => countriesPath + "/" + code.toLowerCase();
export const countryBoard = (code: string, mode: string) => HUB + "/ladder?mode=" + mode + "&country=" + code;

export type LocalBoard = {
  mode: string;
  count: number;
  first: LadderRow[];
};
export type CountryRow = {
  code: string;
  name: string;
  region: string;
  profiles: number;
  entrants: number;
  ranked: number;
  solos: number;
  teams: number;
};

export function playersByCountry(people: Competitor[]) {
  const groups = new Map<string, Competitor[]>();
  for (const p of people) {
    const code = countryOf(p);
    if (!code || !/^[A-Z]{2}$/.test(code) || code === "EU") continue;
    const ids = groups.get(code) ?? [];
    ids.push(p);
    groups.set(code, ids);
  }
  return groups;
}

export function countryOptions(people: Competitor[]): [string, string][] {
  return [...playersByCountry(people).keys()]
    .map((code) => [code, getCountryName(code) ?? code] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1], "en"));
}

type Filters = { q: string; region: string; sort: string; coverage: string };
export function countryRows(rows: CountryRow[], { q, region, sort, coverage }: Filters) {
  const words = q.trim().split(/\s+/).map(searchText).filter(Boolean);
  const exact = resolveCountryCode(q);
  const field =
    sort === "name"
      ? null
      : sort === "ranked" || sort === "profiles" || sort === "solos" || sort === "teams"
        ? sort
        : "entrants";
  return rows
    .filter((r) => {
      if (
        (region && r.region !== region) ||
        (coverage === "tournament" && !r.entrants) ||
        (coverage === "ranked" && !r.ranked) ||
        (coverage === "ladder" && !r.profiles)
      )
        return false;
      return (
        !words.length ||
        exact === r.code ||
        words.every((w) => searchText(r.name + " " + r.code + " " + r.region).includes(w))
      );
    })
    .sort(
      (a, b) =>
        Number(b.code === exact) - Number(a.code === exact) ||
        (field && b[field] - a[field]) ||
        0 ||
        (field && b.profiles - a.profiles) ||
        0 ||
        a.name.localeCompare(b.name, "en"),
    );
}
