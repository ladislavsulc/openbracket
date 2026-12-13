import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MAP_CATALOG } from "@/lib/maps";
import pairs from "@/content/aoe2/matchups.json";
import {
  stats,
  aggregateStats,
  aggregateTeams,
  type TeamCell,
  teamStats,
  type GameCell,
  type RecentForm,
} from "./stats";
import { civs } from "./catalog";

const initial = { map: "", band: "", window: "28", civ: "" };
const load = (name: string, hash: string) => {
  const file = readFileSync("public/aoe2/stats/" + name + ".bin");
  expect(createHash("sha256").update(file).digest("hex").slice(0, 16)).toBe(hash);
  const decoded = JSON.parse(gunzipSync(file).toString("utf8"));
  expect(decoded.end).toBe(stats.end);
  return decoded;
};

describe("ranked statistics", () => {
  it("counts usage in both slots, excludes mirrors from win rates and reverses the selected side correctly", () => {
    const rows: GameCell[] = [
      [0, 0, 0, 1, 10, 7, 5, 4],
      [1, 1, 0, 0, 5, 5, 3, 3],
      [0, 0, 1, 2, 12, 8, 7, 3],
    ];
    const recent = aggregateStats(rows, { ...initial, window: "7" })!;
    expect(recent.total).toBe(15);
    expect(recent.scores[0]).toMatchObject({ picks: 11, wins: 4, losses: 1, games: 5 });
    const focused = aggregateStats(rows, { ...initial, civ: stats.civs[1] })!;
    expect(focused.total).toBe(22);
    expect(focused.scores[0]).toMatchObject({ wins: 3, losses: 7, picks: 10 });
    expect(focused.scores[1]).toMatchObject({ wins: 8, losses: 4 });
    expect(aggregateStats(rows, { ...initial, band: stats.rankGroups[0] })!.total).toBe(22);
    expect(aggregateStats(rows, { ...initial, map: stats.mapNames[1] })!.total).toBe(5);
    expect(aggregateStats(undefined, { ...initial, map: stats.mapNames[0] })).toBeUndefined();
  });

  it("reconciles all daily totals, map and civilization pages, and two-way comparisons", () => {
    const rows = load("matches", stats.grid).rows as GameCell[];
    expect(stats.samples.length).toBe(stats.periodDays);
    expect(stats.civs).toEqual(civs.map((c) => c.name));
    expect(pairs.end).toBe(stats.end);
    expect(
      stats.mapNames.filter((name) => !MAP_CATALOG.some((m) => m.game === "aoe2" && m.name === name)),
    ).toEqual([]);
    const sum = (data: number[]) => data.reduce((a, b) => a + b, 0);
    expect(sum(stats.mapTotals)).toBe(stats.games);
    expect(sum(stats.samples.map((x) => x.games))).toBe(stats.games);
    expect(sum(stats.samples.slice(-7).map((x) => x.games))).toBe(
      aggregateStats(rows, { ...initial, window: "7" })!.total,
    );
    expect(sum(stats.summaries.map((r) => r[2]))).toBe(stats.games * 2);
    expect(sum(rows.map((r) => r[4]))).toBe(stats.games);
    const tallied = stats.civs.map(() => stats.civs.map(() => 0));
    const picks = stats.civs.map(() => 0);
    for (const [, , a, b, n, w] of rows) {
      picks[a] += n;
      picks[b] += n;
      if (a !== b) {
        tallied[a][b] += w;
        tallied[b][a] += n - w;
      }
    }
    expect(tallied).toEqual(pairs.pairTotals);
    expect(tallied.map((row, i) => [sum(row), sum(tallied.map((r) => r[i])), picks[i]])).toEqual(
      stats.summaries,
    );
    for (const [i, map] of stats.mapNames.entries()) {
      const byMap = aggregateStats(rows, { ...initial, map })!;
      expect(byMap.total).toBe(stats.mapTotals[i]);
      const top = byMap.scores.sort((a, b) => b.picks - a.picks).slice(0, 3);
      expect(top.map((x) => [stats.civs.indexOf(x.name), x.wins, x.losses, x.picks])).toEqual(
        stats.mapLeaders[i],
      );
    }
  });

  it.each(["rm_1v1", "rm_team"])(
    "publishes only aggregate rows for accounts with a current %s rank",
    (mode) => {
      const team = mode === "rm_team";
      const { profilesDigest, active: expected, mapNames } = team ? teamStats : stats;
      const board = JSON.parse(gunzipSync(readFileSync("public/aoe2/ladder/" + mode + ".bin")).toString());
      const active = new Set(board.rows.map((r: number[]) => r[1]));
      const all = new Set<number>();
      for (const [i, digest] of profilesDigest.entries()) {
        const profiles = load((team ? "team-" : "") + "form-" + i, digest).profiles as RecentForm[];
        for (const [id, played, wins, civs, maps] of profiles) {
          if (
            all.has(id) ||
            !active.has(id) ||
            id % profilesDigest.length !== i ||
            wins > played ||
            played <= 0 ||
            [civs, maps].some(
              (rows, which) =>
                rows.length > 3 ||
                rows.some(
                  ([key, n, w]) => w > wins || w > n || n > played || !(which ? mapNames : stats.civs)[key],
                ),
            )
          )
            throw Error("Inconsistent form shard");
          all.add(id);
        }
      }
      expect(all.size).toBe(expected);
    },
  );
});

describe("ranked team statistics", () => {
  const base = { ...initial, size: "" };
  it("reconciles all public grids, game sizes, time windows, maps and team totals", () => {
    const rows = load("teams", teamStats.grid).rows as TeamCell[];
    const sum = (arr: number[]) => arr.reduce((n, r) => n + r, 0);
    expect(teamStats.start).toBe(stats.start);
    expect(teamStats.end).toBe(stats.end);
    expect(sum(teamStats.samples.map((s) => s.games))).toBe(teamStats.games);
    expect(sum(teamStats.mapTotals)).toBe(teamStats.games);
    expect(sum(teamStats.sizeTotals)).toBe(teamStats.games);
    expect(aggregateTeams(rows, { ...base, window: "7" })?.total).toBe(
      sum(teamStats.samples.slice(-7).map((r) => r.games)),
    );
    expect(
      teamStats.mapNames.filter((name) => !MAP_CATALOG.some((m) => m.name === name && m.game === "aoe2")),
    ).toEqual([]);
    const totals = stats.civs.map(() => [0, 0]);
    for (const [i, n] of teamStats.sizeTotals.entries()) {
      const bySize = aggregateTeams(rows, { ...base, size: String(i + 2) })!;
      expect(bySize.total).toBe(n);
      for (const row of bySize.scores) {
        const a = totals[stats.civs.indexOf(row.name)];
        a[0] += row.games;
        a[1] += row.wins;
      }
    }
    expect(totals).toEqual(teamStats.summaries);
    expect(aggregateTeams(undefined, base)?.scores.map((s) => [s.games, s.wins])).toEqual(totals);
    for (const [i, map] of teamStats.mapNames.entries())
      expect(aggregateTeams(rows, { ...base, map })!.total).toBe(teamStats.mapTotals[i]);
    const pairs = stats.civs.map((civ, i) => {
      const state = aggregateTeams(rows, { ...base, civ })!;
      expect([state.total, state.wins]).toEqual(totals[i]);
      const scores = new Map(state.scores.map((r) => [r.name, r]));
      return stats.civs.map((name) => [scores.get(name)?.games, scores.get(name)?.wins]);
    });
    for (let i = 0; i < stats.civs.length; i++) {
      expect(pairs[i][i]).toEqual([undefined, undefined]);
      expect(pairs.map((r) => r[i])).toEqual(pairs[i]);
    }
  });
});
