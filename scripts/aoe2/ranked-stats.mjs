import { teamSummary } from "./team-stats.mjs";
import { createHash } from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import { periodDays, shortDays, rankGroups, readDay, utcDay } from "./ranked.mjs";

const { values } = parseArgs({
  options: {
    folder: { type: "string" },
    date: { type: "string" },
    refresh: { type: "boolean" },
  },
});
const cache = "data/aoe2-cache/ranked-days";
const assets = "public/aoe2/stats";
const target = "src/content/aoe2/stats.json";
const previous = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : undefined;
const last = utcDay(new Date().toISOString().slice(0, 10), -1);
const end = values.date || last;
if (!/^\d{4}-\d\d-\d\d$/.test(end) || end > last || utcDay(end, 0) !== end || (previous && end < previous.end))
  throw Error("Choose the most recent complete UTC day without moving the published dates backwards.");
const start = utcDay(end, 1 - periodDays);
mkdirSync(cache, { recursive: true });
const pack = (data) => gzipSync(JSON.stringify(data), { level: 9 });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);
function write(path, content) {
  if (existsSync(path) && readFileSync(path).equals(Buffer.from(content))) return;
  writeFileSync(path + ".tmp", content, { mode: path.startsWith("data/") ? 0o600 : 0o644 });
  renameSync(path + ".tmp", path);
}
let requests = 0;
async function getDay(date) {
  const path = cache + "/" + date + ".json.gz";
  if (!values.refresh && existsSync(path)) {
    const data = JSON.parse(gunzipSync(readFileSync(path)));
    if (data.version === 2 && data.teams?.scores?.length > 0 && data.date === date && data.scores.length > 0)
      return data;
  }
  const offline = values.folder && join(values.folder, date + ".parquet");
  let file;
  if (offline && existsSync(offline)) {
    const bytes = readFileSync(offline);
    file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  } else {
    if (requests++) await wait(1200);
    const res = await fetch("https://dump.cdn.aoe2companion.com/match-" + date + ".parquet", {
      headers: { "User-Agent": "https://openbrackets.org" },
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    const limit = 32 * 1024 * 1024;
    if (!res.ok || Number(res.headers.get("content-length")) > limit)
      throw Error(
        "Unexpected daily match response for " + date + " (" + res.status + "). Previous release retained.",
      );
    file = await res.arrayBuffer();
    if (file.byteLength > limit) throw Error("Unexpectedly large match file");
  }
  const report = await readDay(file, date);
  write(path, pack(report));
  console.log(
    date,
    report.scores.length,
    "1v1 ·",
    report.teams.scores.length,
    "team ·",
    report.incomplete,
    "unresolved ·",
    report.short,
    "short ·",
    report.outside,
    "out of range",
  );
  return report;
}

const dates = Array.from({ length: periodDays }, (_, i) => utcDay(start, i));
const days = [];
// Read newest first. If yesterday's file has not landed yet, keep all current assets.
for (const date of dates.toReversed()) days.unshift(await getDay(date));

const civs = JSON.parse(readFileSync("src/content/aoe2/civilizations.json", "utf8")).rows.map((c) => c.name);
const civId = new Map(civs.map((c, i) => [c.toLowerCase(), i]));
const rawMaps = new Set(),
  patches = new Map();
for (const day of days)
  for (const [patch, map] of day.scores) {
    rawMaps.add(map);
    patches.set(patch, (patches.get(patch) || 0) + 1);
  }
console.log("Maps", [...rawMaps].sort().join(", "), " · provider patches", Object.fromEntries(patches));
const labels = JSON.parse(readFileSync("src/content/aoe2/map-keys.json", "utf8"));
const prettify = (key) => {
  if (!Object.hasOwn(labels, key)) throw Error("Review ranked map " + key + " before updating map-keys.json");
  return labels[key];
};
const mapNames = [...rawMaps].map(prettify).sort();
const mapId = new Map([...rawMaps].map((key) => [key, mapNames.indexOf(prettify(key))]));
if (
  new Set(mapNames).size !== rawMaps.size ||
  [...rawMaps].some((m) => !/^rm_[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(m))
)
  throw Error("Unexpected map identifier");
const rows = new Map(),
  profiles = new Map();
const summaries = civs.map(() => [0, 0, 0]);
const mapRecords = mapNames.map(() => civs.map(() => [0, 0, 0]));
const pairTotals = civs.map(() => civs.map(() => 0));
const mapTotals = mapNames.map(() => 0);
const samples = [];
function addProfile(profiles, id, civ, map, won) {
  let profile = profiles.get(id);
  if (!profile) profiles.set(id, (profile = { wins: 0, played: 0, civs: new Map(), maps: new Map() }));
  profile.wins += won;
  profile.played++;
  for (const [group, index] of [
    [profile.civs, civ],
    [profile.maps, map],
  ]) {
    let count = group.get(index);
    if (!count) group.set(index, (count = [index, 0, 0]));
    count[1]++;
    count[2] += won;
  }
}
let games = 0;
for (const { date, scores, short, incomplete, outside } of days) {
  const recent = date > utcDay(end, -shortDays);
  samples.push({ date, games: scores.length, short, incomplete, outside });
  for (const [, arena, band, winner, loser, winId, lossId] of scores) {
    const w = civId.get(winner),
      l = civId.get(loser),
      m = mapId.get(arena);
    if (w == null || l == null)
      throw Error("Update the civilization directory before importing " + winner + "/" + loser);
    if (
      m == null ||
      !rankGroups[band] ||
      ![winId, lossId].every((n) => Number.isSafeInteger(n) && n > 0) ||
      winId === lossId
    )
      throw Error("Invalid ranked game");
    // Ordered pairs keep a single row per game. Mirrors count twice in usage
    // and once on each side in profile form. Exclude them from win rates.
    const left = Math.min(w, l),
      right = Math.max(w, l);
    const key = ((m * rankGroups.length + band) * civs.length + left) * civs.length + right;
    let r = rows.get(key);
    if (!r) rows.set(key, (r = [m, band, left, right, 0, 0, 0, 0]));
    r[4]++;
    if (w === left) r[5]++;
    if (recent) {
      r[6]++;
      if (w === left) r[7]++;
    }
    for (const counts of [summaries, mapRecords[m]]) {
      counts[w][2]++;
      counts[l][2]++;
      if (w !== l) {
        counts[w][0]++;
        counts[l][1]++;
      }
    }
    if (w !== l) pairTotals[w][l]++;
    mapTotals[m]++;
    addProfile(profiles, winId, w, m, 1);
    addProfile(profiles, lossId, l, m, 0);
    games++;
  }
}
if (games < 100000 || summaries.some(([w, l]) => w + l < 1)) throw Error("Incomplete RM coverage");
const files = new Map();
const grid = pack({ end, rows: [...rows].sort(([a], [b]) => a - b).map(([, row]) => row) });
files.set(assets + "/matches.bin", grid);
const ladder = JSON.parse(readFileSync("src/content/aoe2/ladder.json", "utf8"));
function writeProfiles(profiles, mode, prefix) {
  const primary = ladder.modes.find((b) => b.mode === mode);
  const boardFile = readFileSync("public/aoe2/ladder/" + mode + ".bin");
  if (primary.digest !== digest(boardFile)) throw Error("Refresh the active leaderboard first");
  const active = new Set(JSON.parse(gunzipSync(boardFile)).rows.map((row) => row[1]));
  const shards = Array.from({ length: 64 }, () => []);
  const best = (data) => [...data.values()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3);
  let current = 0;
  for (const [id, p] of profiles)
    if (active.has(id)) {
      current++;
      shards[id % shards.length].push([id, p.played, p.wins, best(p.civs), best(p.maps)]);
    }
  const profilesDigest = shards.map((entries, index) => {
    const content = pack({ end, profiles: entries.sort((a, b) => a[0] - b[0]) });
    files.set(assets + "/" + prefix + "form-" + index + ".bin", content);
    return digest(content);
  });
  return { current, profilesDigest };
}
const { current, profilesDigest } = writeProfiles(profiles, "rm_1v1", "");
const teamProfiles = new Map();
const {
  summary: teamData,
  cells: teamCells,
  lobbyCounts,
} = teamSummary(days, civId, prettify, (...args) => addProfile(teamProfiles, ...args));
if (teamData.games < 50000 || teamData.summaries.some(([n]) => !n)) throw Error("Incomplete RM team coverage");
const teamGrid = pack({ end, rows: teamCells });
const teamForms = writeProfiles(teamProfiles, "rm_team", "team-");
const teamInfo = {
  ...teamData,
  end,
  start,
  grid: digest(teamGrid),
  active: teamForms.current,
  profilesDigest: teamForms.profilesDigest,
};
files.set(assets + "/teams.bin", teamGrid);
files.set("src/content/aoe2/team-stats.json", JSON.stringify(teamInfo) + "\n");
files.set("src/content/aoe2/lobby-counts.json", JSON.stringify({ start, end, lobbyCounts }) + "\n");
console.log(
  teamData.games,
  "team games,",
  teamInfo.active,
  "active team profiles,",
  teamData.mapNames.join(", "),
  teamGrid.length,
  "grid bytes",
);
const summary = {
  start,
  end,
  periodDays,
  shortDays,
  rankGroups,
  civs,
  mapNames,
  patches: Object.fromEntries(patches),
  games,
  active: current,
  samples,
  summaries,
  mapTotals,
  mapLeaders: mapRecords.map((records) =>
    records
      .map(([w, l, picks], i) => [i, w, l, picks])
      .filter((r) => r[3] > 0)
      .sort((a, b) => b[3] - a[3] || a[0] - b[0])
      .slice(0, 3),
  ),
  grid: digest(grid),
  profilesDigest,
};
mkdirSync(assets, { recursive: true });
files.set("src/content/aoe2/matchups.json", JSON.stringify({ end, pairTotals }) + "\n");
files.set(target, JSON.stringify(summary) + "\n");
for (const [path, content] of files) write(path, content);
console.log(
  start,
  "to",
  end,
  "·",
  games,
  "games,",
  current,
  "active ranked profiles,",
  mapNames.length,
  "maps,",
  grid.length,
  "grid bytes",
);
