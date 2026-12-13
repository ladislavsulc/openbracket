import { byPlayer, teams } from "./catalog";
import { archiveProfile, aliasesOf, slugifyName, teamPath } from "./identity";
import { countryPath } from "./countries";
import { searchText } from "./calendar";
import { clubSlug, formerClubs, teamEvents, teamTitle, type TeamEdition, type TeamPlace } from "./team-history";

export const oldClubs = new Map(
  formerClubs.map((name) => [slugifyName(name), name] as const).filter(([slug]) => !teams.has(slug)),
);
export function squadPath([, name, , code]: TeamPlace) {
  if (code) return countryPath(code);
  const slug = clubSlug(name);
  const display = teams.get(slug)?.name ?? oldClubs.get(slug);
  return display ? teamPath(display) : undefined;
}

export function squadMember(id: number | string) {
  if (typeof id === "string") return { name: id };
  const p = byPlayer.get(id);
  if (!p) throw Error("Missing tournament identity " + id);
  return { name: p.name, href: archiveProfile(id) };
}

export function teamSearch(e: TeamEdition) {
  return searchText(
    [
      teamTitle(e),
      e.format,
      ...e.placements.flatMap(([, name, roster]) => [
        name,
        ...roster.flatMap((id) =>
          typeof id === "string" ? [id] : [byPlayer.get(id)!.name, ...aliasesOf(byPlayer.get(id)!)],
        ),
      ]),
    ].join(" "),
  );
}

type TeamFinish = { event: TeamEdition; row: TeamPlace };
export const finishesByMember = new Map<number, TeamFinish[]>();
export const finishesByClub = new Map<string, TeamFinish[]>();
export const finishesByNation = new Map<string, TeamFinish[]>();
function append<K>(map: Map<K, TeamFinish[]>, key: K, finish: TeamFinish) {
  const list = map.get(key) ?? [];
  list.push(finish);
  map.set(key, list);
}
for (const event of teamEvents) {
  for (const row of event.placements) {
    const [, team, roster, code] = row;
    const finish = { event, row };
    for (const member of roster) if (typeof member === "number") append(finishesByMember, member, finish);
    if (code) append(finishesByNation, code, finish);
    else if (squadPath(row)) append(finishesByClub, clubSlug(team), finish);
  }
}
