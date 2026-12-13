import snapshot from "@/content/aoe2/countries.json";
import { getCountryName, regionFromCountryCode } from "@/lib/countries";
import { players } from "./catalog";
import { type CountryRow, type LocalBoard, playersByCountry } from "./countries";

export const countryDate = snapshot.date;
export const competitors = playersByCountry(players);
const active = new Map(snapshot.countries.map((item) => [item.code, item]));
const codes = new Set([...competitors.keys(), ...active.keys()]);

export const countries: CountryRow[] = [...codes].sort().map((code) => {
  const list = competitors.get(code) ?? [];
  const ranks = active.get(code);
  const boardCount = (mode: string) => ranks?.boards.find((b) => b.mode === mode)?.count ?? 0;
  return {
    code,
    name: getCountryName(code) ?? code,
    region: regionFromCountryCode(code),
    entrants: list.length,
    ranked: list.filter((p) => p.rank).length,
    profiles: ranks?.profiles ?? 0,
    solos: boardCount("rm_1v1"),
    teams: boardCount("rm_team"),
  };
});

export const countryBySlug = new Map(countries.map((r) => [r.code.toLowerCase(), r]));
export function boardsFor(code: string) {
  return (active.get(code)?.boards ?? []) as LocalBoard[];
}
