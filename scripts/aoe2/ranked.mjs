import { parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { gunzipSync } from "node:zlib";

export const rankGroups = ["Under 1000", "1000–1199", "1200–1599", "1600+", "Unrated"];
export const periodDays = 28;
export const shortDays = 7;

export function byRating(a, b) {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return 4;
  const average = (a + b) / 2;
  return average < 1000 ? 0 : average < 1200 ? 1 : average < 1600 ? 2 : 3;
}

export const utcDay = (date, offset) =>
  new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10);

// Day files are partitioned by *finish* time. Read only the fields needed
// for public ranked games, and discard names, timestamps and match IDs.
export function rankedGames(rows, date) {
  const games = new Map();
  for (const row of rows) {
    if (row.privacy !== "public" || row.leaderboard !== "rm_1v1" || row.gameMode !== "random_map") continue;
    if (!Number.isSafeInteger(row.matchId) || row.matchId <= 0) throw Error("Unexpected match identity");
    const list = games.get(row.matchId) ?? [];
    list.push(row);
    games.set(row.matchId, list);
  }
  const scores = [];
  let incomplete = 0,
    short = 0,
    outside = 0;
  for (const game of games.values()) {
    if (
      game.length !== 2 ||
      !game.every(
        (r) =>
          r.status === "player" &&
          typeof r.won === "boolean" &&
          r.started instanceof Date &&
          r.finished instanceof Date &&
          r.civ &&
          r.map &&
          r.map !== "unknown" &&
          Number.isSafeInteger(r.profileId) &&
          r.profileId > 0 &&
          Number.isSafeInteger(r.patch),
      )
    ) {
      incomplete++;
      continue;
    }
    const [a, b] = game;
    if (
      a.won === b.won ||
      a.profileId === b.profileId ||
      a.map !== b.map ||
      a.patch !== b.patch ||
      +a.finished !== +b.finished ||
      +a.started !== +b.started
    ) {
      incomplete++;
      continue;
    }
    if (a.finished.toISOString().slice(0, 10) !== date) {
      outside++;
      continue;
    }
    if (a.finished - a.started < 120000) {
      short++;
      continue;
    }
    const [winner, loser] = a.won ? game : [b, a];
    scores.push([
      a.patch,
      a.map,
      byRating(a.rating, b.rating),
      winner.civ,
      loser.civ,
      winner.profileId,
      loser.profileId,
    ]);
  }
  return { version: 1, date, total: games.size, short, incomplete, outside, scores };
}

// Team games have their own population, ratings and inclusion rules. Each
// game must have two equal, disjoint sides with a consistent winner.
export function teamGames(rows, date) {
  const games = new Map(),
    lobbies = new Map();
  for (const row of rows) {
    if (row.privacy !== "public" || row.gameMode !== "random_map") continue;
    const series = row.leaderboard === "rm_team" ? games : row.leaderboard === "unranked" ? lobbies : null;
    if (!series) continue;
    if (!Number.isSafeInteger(row.matchId) || row.matchId <= 0) throw Error("Unexpected game identity");
    const list = series.get(row.matchId) ?? [];
    list.push(row);
    series.set(row.matchId, list);
  }
  // Map totals are separate from competitive statistics. No lobby names,
  // account details, unranked results or free-form scenario names survive.
  const unranked = Object.create(null);
  for (const game of lobbies.values()) {
    const { map, finished, started } = game[0];
    if (
      !/^(?:rm|rwm|cm|sm|p)_[a-z0-9][a-z0-9_-]{1,60}$/.test(map) ||
      !(finished instanceof Date && started instanceof Date) ||
      finished.toISOString().slice(0, 10) !== date ||
      finished - started < 120000
    )
      continue;
    if (
      game.some((r) => r.map !== map) ||
      game.filter((r) => r.status === "player" && r.profileId > 0).length < 2
    )
      continue;
    unranked[map] = (unranked[map] || 0) + 1;
  }
  const scores = [];
  let incomplete = 0,
    short = 0,
    outside = 0;
  for (const game of games.values()) {
    const first = game[0];
    if (
      ![4, 6, 8].includes(game.length) ||
      !game.every(
        (r) =>
          r.status === "player" &&
          typeof r.won === "boolean" &&
          r.started instanceof Date &&
          r.finished instanceof Date &&
          r.civ &&
          r.map &&
          r.map !== "unknown" &&
          Number.isSafeInteger(r.profileId) &&
          r.profileId > 0 &&
          Number.isSafeInteger(r.patch) &&
          r.map === first.map &&
          r.patch === first.patch &&
          +r.finished === +first.finished &&
          +r.started === +first.started &&
          (r.team === 1 || r.team === 2) &&
          (r.team === first.team) === (r.won === first.won),
      ) ||
      new Set(game.map((r) => r.profileId)).size !== game.length ||
      game.filter((r) => r.won).length !== game.length / 2
    ) {
      incomplete++;
      continue;
    }
    if (first.finished.toISOString().slice(0, 10) !== date) {
      outside++;
      continue;
    }
    if (first.finished - first.started < 120000) {
      short++;
      continue;
    }
    const average = game.every((r) => Number.isFinite(r.rating))
      ? game.reduce((n, r) => n + r.rating, 0) / game.length
      : null;
    const side = (won) => game.filter((p) => p.won === won).map((r) => [r.civ, r.profileId]);
    scores.push([first.patch, first.map, byRating(average, average), side(true), side(false)]);
  }
  return { total: games.size, short, incomplete, outside, scores, unranked };
}

export async function readDay(file, date) {
  const metadata = await parquetMetadataAsync(file);
  const columns = [
    "matchId",
    "started",
    "finished",
    "leaderboard",
    "privacy",
    "map",
    "patch",
    "rating",
    "gameMode",
    "status",
    "won",
    "civ",
    "profileId",
    "team",
  ];
  const rows = await parquetReadObjects({ file, metadata, columns, compressors: { GZIP: gunzipSync } });
  if (rows.length !== Number(metadata.num_rows)) throw Error("Incomplete daily file");
  const report = rankedGames(rows, date);
  if (
    report.scores.length < 5000 ||
    report.scores.length < report.total * 0.8 ||
    report.outside > report.total * 0.01
  )
    throw Error("Unusual match coverage for " + date + ". Check the source before publishing.");
  const teams = teamGames(rows, date);
  if (
    teams.scores.length < 2000 ||
    teams.scores.length < teams.total * 0.75 ||
    teams.outside > teams.total * 0.01
  )
    throw Error("Unusual team match coverage for " + date + ". Check the source before publishing.");
  return { ...report, version: 2, teams };
}
