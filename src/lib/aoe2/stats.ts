import teams from "@/content/aoe2/team-stats.json";
import info from "@/content/aoe2/stats.json";
import { HUB, range } from "./calendar";

export const stats = info;
export const teamStats = teams;
export const statsPath = HUB + "/stats";
export const teamStatsPath = statsPath + "/teams";
export const statsDates = (recent = false) =>
  range(recent ? stats.samples.at(-stats.shortDays)!.date : stats.start, stats.end);
export const statsLink = (name: string, type: "civ" | "map" = "civ") =>
  statsPath + "?" + new URLSearchParams({ [type]: name });
export function rate(n: number, total: number) {
  if (!total) return "—";
  if (n > 0 && n * 1000 < total) return "<0.1%";
  if (n < total && n * 1000 > 999 * total) return ">99.9%";
  return ((100 * n) / total).toFixed(1) + "%";
}

export type GameCell = [
  map: number,
  band: number,
  left: number,
  right: number,
  games: number,
  leftWins: number,
  recentGames: number,
  recentLeftWins: number,
];
export type Breakdown = [index: number, games: number, wins: number];
export type RecentForm = [id: number, games: number, wins: number, civs: Breakdown[], maps: Breakdown[]];
export type StatsFilter = { map: string; band: string; civ: string; window: string };

export type CivScore = {
  name: string;
  wins: number;
  losses: number;
  games: number;
  picks: number;
  ratio: number;
};
function record(name: string, [wins, losses, picks]: number[]): CivScore {
  const games = wins + losses;
  return { name, wins, losses, games, picks, ratio: games ? wins / games : 0 };
}
export function summaryFor(civ: string) {
  const index = stats.civs.indexOf(civ);
  return index < 0 ? undefined : record(civ, stats.summaries[index]);
}
export function leadersFor(map: string) {
  const index = stats.mapNames.indexOf(map);
  if (index < 0) return null;
  return {
    count: stats.mapTotals[index],
    leaders: stats.mapLeaders[index].map(([id, ...data]) => record(stats.civs[id], data)),
  };
}

export function needsStatsGrid(filters: StatsFilter) {
  return (
    filters.window === "7" ||
    stats.civs.includes(filters.civ) ||
    stats.rankGroups.includes(filters.band) ||
    stats.mapNames.includes(filters.map)
  );
}

/** Mirrors count in usage but never in the non-mirror win rate. In opponent
 * mode, wins always belong to the selected civilization, even if it is the
 * second side in the packed row. Map totals ignore only the current map. */
export function aggregateStats(cells: GameCell[] | undefined, filters: StatsFilter) {
  const civ = stats.civs.indexOf(filters.civ),
    map = stats.mapNames.indexOf(filters.map);
  const band = stats.rankGroups.indexOf(filters.band);
  const recent = filters.window === "7";
  const detailed = needsStatsGrid(filters);
  if (detailed && !cells) return;
  const counts = detailed ? stats.civs.map(() => [0, 0, 0]) : stats.summaries;
  const maps = detailed ? stats.mapNames.map(() => 0) : stats.mapTotals;
  let total = detailed ? 0 : stats.games;
  if (detailed)
    for (const [m, b, a, z, all, wins, last, shortWins] of cells!) {
      if ((band >= 0 && b !== band) || (civ >= 0 && (a === z || (a !== civ && z !== civ)))) continue;
      const n = recent ? last : all;
      if (!n) continue;
      maps[m] += n;
      if (map >= 0 && map !== m) continue;
      total += n;
      const left = recent ? shortWins : wins;
      if (civ < 0) {
        counts[a][2] += n;
        counts[z][2] += n;
        if (a === z) continue;
        counts[a][0] += left;
        counts[a][1] += n - left;
        counts[z][0] += n - left;
        counts[z][1] += left;
      } else {
        const row = counts[civ === a ? z : a];
        const wins = civ === a ? left : n - left;
        row[0] += wins;
        row[1] += n - wins;
        row[2] += n;
      }
    }
  const scores = counts.map((c, i) => record(stats.civs[i], c)).filter((c) => c.picks);
  return {
    scores,
    maps: maps
      .map((games, i) => ({ name: stats.mapNames[i], games }))
      .filter((m) => m.games)
      .sort((a, b) => b.games - a.games),
    total,
    slots: total * (civ < 0 ? 2 : 1),
    wins: scores.reduce((n, r) => n + r.wins, 0),
  };
}

async function unpack<T extends { end: string }>(name: string, digest: string) {
  const response = await fetch("/aoe2/stats/" + name + ".bin?v=" + digest, {
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok || !response.body) throw Error("Match statistics unavailable.");
  const data = (await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json()) as T;
  if (data.end !== stats.end) throw Error("The ranked snapshot changed. Reload this page.");
  return data;
}

let loading: Promise<GameCell[]> | undefined;
export function getStatsGrid(): Promise<GameCell[]> {
  if (loading) return loading;
  loading = unpack<{ end: string; rows: GameCell[] }>("matches", stats.grid)
    .then(({ rows }) => {
      let count = 0;
      for (const row of rows) {
        const [m, b, a, z, n, w, recent, rw] = row;
        if (
          row.length !== 8 ||
          !row.every((x) => Number.isSafeInteger(x) && x >= 0) ||
          !stats.mapNames[m] ||
          !stats.rankGroups[b] ||
          !stats.civs[a] ||
          !stats.civs[z] ||
          a > z ||
          recent > n ||
          w > n ||
          rw > w ||
          rw > recent ||
          recent - rw > n - w
        )
          throw Error("Inconsistent match data");
        count += n;
      }
      if (count !== stats.games) throw Error("Incomplete match data");
      return rows;
    })
    .catch((error) => {
      loading = undefined;
      throw error;
    });
  return loading;
}

export async function getForm(profile: number, team = false) {
  const stats = team ? teamStats : info;
  const part = profile % stats.profilesDigest.length;
  const { profiles } = await unpack<{ end: string; profiles: RecentForm[] }>(
    (team ? "team-" : "") + "form-" + part,
    stats.profilesDigest[part],
  );
  return profiles.find((row) => row[0] === profile) ?? null;
}

export type TeamFilter = StatsFilter & { size: string };
export type TeamCell = [
  map: number,
  band: number,
  size: number,
  first: number,
  second: number,
  sides: number,
  wins: number,
  recentSides: number,
  recentWins: number,
];
export function needsTeams(f: TeamFilter) {
  return (
    f.window === "7" ||
    stats.civs.includes(f.civ) ||
    stats.rankGroups.includes(f.band) ||
    teamStats.mapNames.includes(f.map) ||
    ["2", "3", "4"].includes(f.size)
  );
}

// -1/-1 is a side total, i/i marks a civilization once per side, and i/j
// marks an unordered pair of two different teammates. Win rates always
// belong to the side with the selected civilization and its partner.
export function aggregateTeams(cells: TeamCell[] | undefined, filters: TeamFilter) {
  const civ = stats.civs.indexOf(filters.civ),
    map = teamStats.mapNames.indexOf(filters.map);
  const band = stats.rankGroups.indexOf(filters.band);
  const size = ["2", "3", "4"].includes(filters.size) ? Number(filters.size) : 0;
  const recent = filters.window === "7";
  const detailed = needsTeams(filters);
  if (detailed && !cells) return;
  const counts = detailed ? stats.civs.map(() => [0, 0]) : teamStats.summaries;
  const maps = detailed ? teamStats.mapNames.map(() => 0) : teamStats.mapTotals;
  let total = detailed ? 0 : teamStats.games,
    victories = 0;
  if (detailed)
    for (const [m, b, s, a, z, all, wins, last, lastWins] of cells!) {
      if ((band >= 0 && b !== band) || (size && s !== size)) continue;
      const n = recent ? last : all;
      if (!n) continue;
      const w = recent ? lastWins : wins;
      if (a === civ && z === civ) {
        const appearances = civ < 0 ? n / 2 : n;
        maps[m] += appearances;
        if (map === -1 || map === m) {
          total += appearances;
          victories += w;
        }
      }
      if ((map >= 0 && m !== map) || a < 0) continue;
      if (civ < 0 ? a !== z : a === z || (a !== civ && z !== civ)) continue;
      const row = counts[civ === a ? z : a];
      row[0] += n;
      row[1] += w;
    }
  const scores = counts
    .map(([sides, wins], i) => record(stats.civs[i], [wins, sides - wins, sides]))
    .filter((c) => c.picks);
  return {
    scores,
    maps: maps
      .map((games, i) => ({ name: teamStats.mapNames[i], games }))
      .filter((m) => m.games)
      .sort((a, b) => b.games - a.games),
    total,
    slots: total * (civ < 0 ? 2 : 1),
    wins: civ < 0 ? total : victories,
  };
}

let teamLoading: Promise<TeamCell[]> | undefined;
export function getTeamGrid(): Promise<TeamCell[]> {
  if (teamLoading) return teamLoading;
  teamLoading = unpack<{ end: string; rows: TeamCell[] }>("teams", teamStats.grid)
    .then(({ rows }) => {
      let total = 0;
      for (const row of rows) {
        const [m, b, s, a, z, n, w, recent, rw] = row;
        if (
          row.length !== 9 ||
          !row.every((x) => Number.isSafeInteger(x)) ||
          !teamStats.mapNames[m] ||
          !stats.rankGroups[b] ||
          s < 2 ||
          s > 4 ||
          a > z ||
          (a === -1 ? z !== -1 : !stats.civs[a] || !stats.civs[z]) ||
          n < 1 ||
          w < 0 ||
          recent < 0 ||
          rw < 0 ||
          recent > n ||
          w > n ||
          rw > w ||
          rw > recent ||
          recent - rw > n - w
        )
          throw Error("Inconsistent team observations.");
        if (a === -1) {
          if (w * 2 !== n || rw * 2 !== recent) throw Error("Unbalanced team results.");
          total += w;
        }
      }
      if (total !== teamStats.games) throw Error("Incomplete team statistics.");
      return rows;
    })
    .catch((error) => {
      teamLoading = undefined;
      throw error;
    });
  return teamLoading;
}
