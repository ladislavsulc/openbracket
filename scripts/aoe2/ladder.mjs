import { parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, statSync } from "node:fs";
import { parseArgs } from "node:util";

import { writeSearchIndex } from "./ranked-search.mjs";

const source = "https://dump.cdn.aoe2companion.com/leaderboard.parquet";
const target = "src/content/aoe2/ladder.json";
const folder = "public/aoe2/ladder";
const previous = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : undefined;
const { values } = parseArgs({
  options: {
    file: { type: "string" },
    date: { type: "string" },
    refresh: { type: "boolean" },
  },
});
if (values.date && !values.file) throw Error("--date is only for a local copy with a known Last-Modified date");
if (values.file && values.refresh) throw Error("Use a local file or refresh the published dump");
const safeDate = (value) => {
  const stamp = new Date(value);
  if (!Number.isFinite(stamp.getTime()) || stamp.getTime() > Date.now() + 300000)
    throw Error("Missing or invalid source timestamp");
  return stamp.toISOString().slice(0, 10);
};

// Use the daily bulk file requested by the provider. Never crawl the API,
// write the raw download to the project, or read the Steam identifier column.
async function get() {
  const maxBytes = 250 * 1024 * 1024;
  if (values.file) {
    const stat = statSync(values.file);
    if (stat.size > maxBytes) throw Error("Unexpectedly large leaderboard");
    return {
      file: new Uint8Array(readFileSync(values.file)).buffer,
      date: safeDate(values.date || stat.mtime),
    };
  }
  if (!values.refresh && previous && previous.date === safeDate(Date.now())) return;
  const response = await fetch(source, {
    signal: AbortSignal.timeout(180000),
    redirect: "error",
    headers: {
      "User-Agent": "https://openbrackets.org",
      ...(previous?.modified && !values.refresh ? { "If-Modified-Since": previous.modified } : {}),
    },
  });
  if (response.status === 304) return;
  if (
    !response.ok ||
    Number(response.headers.get("content-length")) > maxBytes ||
    !response.headers.get("last-modified")
  )
    throw Error("Unexpected leaderboard response " + response.status);
  const modified = response.headers.get("last-modified");
  const file = await response.arrayBuffer();
  if (file.byteLength > maxBytes) throw Error("Unexpectedly large leaderboard");
  return { file, date: safeDate(modified), modified };
}

const modes = new Map([
  ["rm_1v1", "Random Map · 1v1"],
  ["rm_team", "Random Map · Team"],
  ["ew_1v1", "Empire Wars · 1v1"],
  ["ew_team", "Empire Wars · Team"],
  ["dm_1v1", "Death Match · 1v1"],
  ["dm_team", "Death Match · Team"],
  ["rm_1v1_console", "Console · Random Map 1v1"],
  ["rm_team_console", "Console · Random Map team"],
  ["ew_1v1_console", "Console · Empire Wars 1v1"],
  ["ew_team_console", "Console · Empire Wars team"],
]);
const dump = await get();
if (!dump) {
  console.log("The latest reported ladder is already published.");
  process.exit(0);
}
const { date, file, modified } = dump;
if (previous && date < previous.date) throw Error("Source would move the ladder backwards");
const metadata = await parquetMetadataAsync(file);
const rows = new Map([...modes.keys()].map((mode) => [mode, []]));
const columns = [
  "leaderboard",
  "active",
  "profileId",
  "name",
  "country",
  "rank",
  "rating",
  "maxRating",
  "wins",
  "losses",
  "streak",
  "lastMatchTime",
];
function publicHandle(raw) {
  const name = raw?.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, "").trim();
  if (!name || name.length > 100 || /(?:\S+@\S+\.\S+|https?:\/\/|(?:\d[ -]?){10})/i.test(name)) return "";
  return name;
}
let start = 0;
// Bound memory to one row group plus the ranked rows we keep.
for (const group of metadata.row_groups) {
  const end = start + Number(group.num_rows);
  const records = await parquetReadObjects({
    file,
    metadata,
    columns,
    rowStart: start,
    rowEnd: end,
    compressors: { GZIP: gunzipSync },
  });
  for (const r of records) {
    const table = rows.get(r.leaderboard);
    if (!table || r.active !== true) continue;
    if (
      ![r.rank, r.profileId, r.rating, r.maxRating, r.wins, r.losses, r.streak].every(Number.isSafeInteger) ||
      r.profileId < 1 ||
      r.rank < 1 ||
      r.wins < 0 ||
      r.losses < 0 ||
      r.maxRating < r.rating ||
      !Number.isFinite(r.lastMatchTime?.getTime())
    )
      throw Error("Invalid active row in " + r.leaderboard);
    const country = /^[A-Za-z]{2}$/.test(r.country) ? r.country.toUpperCase() : "";
    table.push([
      r.rank,
      r.profileId,
      publicHandle(r.name),
      country,
      r.rating,
      r.maxRating,
      r.wins,
      r.losses,
      r.streak,
      safeDate(r.lastMatchTime),
    ]);
  }
  start = end;
}
if (start !== Number(metadata.num_rows)) throw Error("Incomplete download");
const profiles = new Set();
const tables = [];
const regions = new Map(),
  countryById = new Map();
const files = new Map();
for (const [mode, data] of rows) {
  const prior = previous?.modes.find((item) => item.mode === mode);
  if (
    (mode.startsWith("rm_") && !mode.includes("console") && data.length < 20000) ||
    (prior?.count >= 1000 && data.length < prior.count * 0.8)
  )
    throw Error("Unusual coverage drop in " + mode);
  if (!data.length) continue;
  data.sort((a, b) => a[0] - b[0]);
  const ids = new Set(),
    countries = new Set();
  for (const row of data) {
    const [rank, id, , country] = row;
    if (ids.has(id) || rank !== ids.size + 1)
      throw Error("Duplicate or missing rank in " + mode + " at " + rank);
    ids.add(id);
    profiles.add(id);
    if (!country) continue;
    countries.add(country);
    // Multiple accounts can have the same handle. Deduplicate only a
    // repeated numeric DE ID, including across keyboard and console boards.
    if (countryById.has(id) && countryById.get(id) !== country) throw Error("Country conflict for DE ID " + id);
    let region = regions.get(country);
    if (!region) {
      region = { code: country, profiles: 0, boards: [] };
      regions.set(country, region);
    }
    if (!countryById.has(id)) region.profiles++;
    countryById.set(id, country);
    const table = region.boards.at(-1);
    if (table?.mode !== mode) region.boards.push({ mode, count: 1, first: [row] });
    else {
      table.count++;
      if (table.first.length < 5) table.first.push(row);
    }
  }
  // Serve compressed, read-only assets directly from the CDN. Only load a
  // complete board after the visitor filters, pages or opens a profile.
  const bytes = gzipSync(JSON.stringify({ date, mode, rows: data }), { level: 9 });
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  files.set(folder + "/" + mode + ".bin", bytes);
  tables.push({
    mode,
    label: modes.get(mode),
    count: data.length,
    countries: [...countries].sort(),
    digest,
    first: data.slice(0, 25),
  });
  console.log(mode, data.length, "ranks,", Math.ceil(bytes.byteLength / 1024), "KiB");
}
const manifest = { date, modified, source, profiles: profiles.size, modes: tables };
writeSearchIndex(
  manifest,
  tables.map(({ mode }) => ({ mode, date, rows: rows.get(mode) })),
);
mkdirSync(folder, { recursive: true });
files.set(
  "src/content/aoe2/countries.json",
  JSON.stringify({
    date,
    countries: [...regions.values()].sort((a, b) => a.code.localeCompare(b.code, "en")),
  }) + "\n",
);
files.set(target, JSON.stringify(manifest) + "\n");
for (const [path, content] of files) {
  if (existsSync(path) && readFileSync(path).equals(Buffer.from(content))) continue;
  writeFileSync(path + ".tmp", content);
  renameSync(path + ".tmp", path);
}
console.log(
  "As of",
  date,
  "·",
  profiles.size,
  "distinct public profiles across",
  tables.length,
  "ranked ladders.",
);
