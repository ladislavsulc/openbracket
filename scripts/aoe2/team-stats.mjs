import { rankGroups, shortDays, utcDay } from "./ranked.mjs";

// A side contributes at most once to each civilization and unordered pair.
// A duplicated pick matters for player activity but must not double the wins.
export function teamSummary(days, civId, prettify, onPlayer) {
  const end = days.at(-1).date;
  const identifiers = new Set();
  for (const { teams } of days) {
    for (const [, map] of teams.scores) {
      if (!/^(?:cm|rm)_[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(map)) throw Error("Review team map " + map);
      identifiers.add(map);
    }
  }
  const mapNames = [...identifiers].map(prettify).sort();
  if (new Set(mapNames).size !== identifiers.size) throw Error("Duplicate team maps");
  const mapId = new Map([...identifiers].map((key) => [key, mapNames.indexOf(prettify(key))]));
  const mapTotals = mapNames.map(() => 0);
  const sizeTotals = [0, 0, 0];
  const summaries = Array.from({ length: civId.size }, () => [0, 0]);
  const rows = new Map();
  const maps = new Map();
  let games = 0;
  const samples = [];
  for (const { date, teams } of days) {
    const { scores, short, incomplete, outside } = teams;
    const recent = date > utcDay(end, -shortDays);
    samples.push({ date, games: scores.length, short, incomplete, outside });
    for (const [key, n] of Object.entries(teams.unranked)) {
      if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid map activity");
      const map = key.replace(/^rm_qs_/, "rm_");
      if (map.startsWith("p_") || map.startsWith("rm_ctr_")) continue;
      maps.set(map, (maps.get(map) || 0) + n);
    }
    for (const [, arena, band, winners, losers] of scores) {
      const map = mapId.get(arena),
        size = winners.length;
      const ids = new Set([...winners, ...losers].map((p) => p[1]));
      if (
        map == null ||
        !rankGroups[band] ||
        ![2, 3, 4].includes(size) ||
        losers.length !== size ||
        ids.size !== size * 2 ||
        [...ids].some((n) => !Number.isSafeInteger(n) || n <= 0)
      )
        throw Error("Invalid team result");
      games++;
      mapTotals[map]++;
      sizeTotals[size - 2]++;
      function record(first, second, won) {
        const base = civId.size + 1;
        const key = (((map * rankGroups.length + band) * 3 + size - 2) * base + first + 1) * base + second + 1;
        let row = rows.get(key);
        if (!row) rows.set(key, (row = [map, band, size, first, second, 0, 0, 0, 0]));
        row[5]++;
        row[6] += won;
        if (recent) {
          row[7]++;
          row[8] += won;
        }
      }
      for (const [members, won] of [
        [winners, 1],
        [losers, 0],
      ]) {
        const lineup = new Set();
        for (const [name, id] of members) {
          const civ = civId.get(name);
          if (civ == null) throw Error("Review team civilization " + name);
          lineup.add(civ);
          onPlayer(id, civ, map, won);
        }
        record(-1, -1, won);
        const distinct = [...lineup].sort((a, b) => a - b);
        for (let i = 0; i < distinct.length; i++) {
          const a = distinct[i];
          summaries[a][0]++;
          summaries[a][1] += won;
          for (let j = i; j < distinct.length; j++) record(a, distinct[j], won);
        }
      }
    }
  }
  return {
    summary: { games, mapNames, mapTotals, sizeTotals, samples, summaries },
    cells: [...rows].sort(([a], [b]) => a - b).map(([, row]) => row),
    lobbyCounts: Object.fromEntries([...maps].sort(([a], [b]) => a.localeCompare(b, "en"))),
  };
}
