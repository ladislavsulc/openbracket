import competition from "@/content/aoe2/competition.json";
import civilizations from "@/content/aoe2/civilizations.json";
import { slugifyName } from "./identity";

export type Competitor = {
  id: number;
  name: string;
  rank: number | null;
  elo: number | null;
  peak: number | null;
  team: string | null;
  country?: string;
  aliases?: string[];
  account?: { id: number; handle: string; mode: string };
  lastPlayed: string | null;
  path: string;
  sourceOnly?: boolean;
  newTeam?: boolean;
};
export type Competition = {
  id: number;
  name: string;
  start: string;
  end: string;
  state: string;
  path: string;
  series: number | null;
  roster: number[];
  checked: string | null;
  resultsChecked?: string;
  /** All pairings in the source, including blank score lines. */
  recorded?: number;
  /** Pairings with a score, winner or explicit decision. */
  outcomes?: number;
  games?: number | null;
  prize?: number | null;
  placement?: string | null;
  emptyRecord?: { target?: number; checked: string };
  evidence?: { source: string; url: string; day: string; end?: string; note?: string; checked: string };
  pendingDates?: number;
  firstSeries?: string;
  lastSeries?: string;
  listedEnd?: string;
  podium?: (number | null)[];
  sourceOnly?: boolean;
};
export type Civilization = (typeof civilizations.rows)[number];

export const asOf = competition.asOf;
export const players: Competitor[] = competition.players;
export const events: Competition[] = competition.events;
export const ranked = players.filter((p) => p.rank !== null).sort((a, b) => a.rank! - b.rank!);
export const byPlayer = new Map(players.map((p) => [p.id, p]));
export const byEvent = new Map(events.map((e) => [e.id, e]));
export const teams = new Map<string, { name: string; players: Competitor[] }>();
export const appearances = new Map<number, Competition[]>();

for (const player of players) {
  if (!player.team) continue;
  const slug = slugifyName(player.team);
  const team = teams.get(slug) ?? { name: player.team, players: [] };
  team.players.push(player);
  teams.set(slug, team);
}

for (const event of events) {
  for (const id of event.roster) {
    const history = appearances.get(id) ?? [];
    history.push(event);
    appearances.set(id, history);
  }
}

export const civs = civilizations.rows;
export const byCiv = new Map(civs.map((civ) => [slugifyName(civ.name), civ]));
export const checks = civilizations.checks;
export const patch = civilizations.patch;
export const techSource = "https://github.com/SiegeEngineers/aoe2techtree/tree/" + civilizations.revision;

// One lookup for a page. Reject partial numbers, leading zeroes, negatives and exponents.
export function numericRecord<T>(table: ReadonlyMap<number, T>, key: string): T | undefined {
  return /^[1-9]\d{0,9}$/.test(key) ? table.get(Number(key)) : undefined;
}
