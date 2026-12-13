import { byEvent, type Competition } from "./catalog";
import { byListing, type Listing } from "./listings";
import { teamArchived, teamEditions, type TeamEdition } from "./team-history";
import { seriesByEvent, type TournamentSeries } from "./tournament-series";

function lookup(ids: number[]) {
  return ids
    .map((id) => byEvent.get(id))
    .filter((e): e is Competition => !!e)
    .sort((a, b) => b.start.localeCompare(a.start) || b.id - a.id);
}
function teamRows(slugs: string[] | undefined) {
  return (slugs ?? [])
    .flatMap((slug) => teamEditions.get(slug) ?? [])
    .sort((a, b) => b.start.localeCompare(a.start));
}
export function editions(s: TournamentSeries) {
  const main = lookup(s.main);
  const related = lookup(s.other ?? []);
  const notices = (s.notices ?? []).map((slug) => byListing.get(slug)).filter((n): n is Listing => !!n);
  const teamMains = teamRows(s.teamMains);
  const teamOther = teamRows(s.teamOther);
  const all = [...main, ...related];
  const mixed = all.map((e) => teamArchived.get(e.id)).filter((e): e is TeamEdition => !!e);
  const teamTables = [...teamMains, ...teamOther, ...mixed];
  const competitors = new Set(all.flatMap((e) => e.roster));
  const lineups = teamTables.reduce((n, e) => n + e.placements.length, 0);
  for (const e of teamTables)
    for (const [, , roster] of e.placements)
      for (const member of roster) if (typeof member === "number") competitors.add(member);
  const series = all.reduce((n, e) => n + (e.outcomes ?? e.recorded ?? 0), 0);
  const dates = [...all, ...notices, ...teamTables].map((e) => e.start.slice(0, 4)).sort();
  const winners = new Map<number, number>();
  for (const e of main) {
    const winner = e.podium?.[0];
    if (winner && e.placement !== "conflict") winners.set(winner, (winners.get(winner) ?? 0) + 1);
  }
  return { main, related, notices, competitors, series, dates, winners, teamMains, teamOther, lineups };
}

export function seriesSummary(s: TournamentSeries) {
  const { main, related, notices, dates, series, teamMains, teamOther, lineups } = editions(s);
  const latest = [...main, ...teamMains]
    .map((e) => e.start)
    .sort()
    .at(-1)!;
  return {
    slug: s.slug,
    name: s.name,
    aliases: s.aliases,
    main: main.length + teamMains.length,
    other: related.length + teamOther.length,
    notices: notices.length,
    first: dates[0],
    last: dates.at(-1)!,
    latest,
    series,
    lineups,
    solo: main.some((e) => !teamArchived.has(e.id)),
  };
}

export type PlayerAppearance = Pick<Competition, "id" | "name" | "start" | "end"> & {
  scope: "team" | "main" | "other" | "event";
  place?: number;
  underReview?: boolean;
  fromFinal?: boolean;
};
export function playerAppearance(event: Competition, player: number): PlayerAppearance {
  const parent = seriesByEvent.get(event.id);
  const scope =
    event.placement === "team" ? "team" : parent?.main.includes(event.id) ? "main" : parent ? "other" : "event";
  const place = (event.podium?.indexOf(player) ?? -1) + 1;
  return {
    id: event.id,
    name: event.name,
    start: event.start,
    end: event.end,
    scope,
    ...(event.placement === "conflict"
      ? { underReview: true }
      : place && scope !== "team"
        ? { place, fromFinal: event.placement === "final" }
        : {}),
  };
}

export function appearancesInFinals(player: number, history: Competition[]) {
  return history
    .flatMap((event) => {
      const series = seriesByEvent.get(event.id);
      if (
        !series?.main.includes(event.id) ||
        !event.podium?.slice(0, 2).includes(player) ||
        event.placement === "conflict"
      )
        return [];
      return [{ event, series, won: event.podium[0] === player }];
    })
    .sort((a, b) => b.event.end.localeCompare(a.event.end));
}
