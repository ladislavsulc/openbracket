import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { lookupSlots, shardCount } from "../../src/lib/aoe2/ranked-keys.mjs";

const hash = (data) => createHash("sha256").update(data).digest("hex").slice(0, 16);
const manifestFile = "src/content/aoe2/ranked-search.json";
const folder = "public/aoe2/search";

export function searchFiles(boards, total, date) {
  const members = new Map();
  for (const [mode, board] of boards.entries()) {
    if (board.date !== date) throw Error("Mismatched date for " + board.mode);
    for (const [rank, id, name, country, rating] of board.rows) {
      const other = members.get(id);
      if (other) {
        if (name !== other[1] || country !== other[2] || other[3].some((r) => r[0] === mode))
          throw Error("Conflicting DE ladder entries for " + id);
        other[3].push([mode, rank, rating]);
      } else members.set(id, [id, name, country, [[mode, rank, rating]]]);
    }
  }
  if (members.size !== total) throw Error("Incomplete ladder search index");
  const groups = Array.from({ length: shardCount }, () => []);
  for (const row of members.values()) {
    for (const slot of lookupSlots(row[0], row[1])) groups[slot].push(row);
  }
  const parts = groups.map((rows, index) => gzipSync(JSON.stringify({ date, index, rows }), { level: 9 }));
  const manifest = { date, total, modes: boards.map((b) => b.mode), parts: parts.map(hash) };
  return { manifest, parts };
}
function write(file, bytes) {
  if (existsSync(file) && readFileSync(file).equals(bytes)) return;
  writeFileSync(file + ".tmp", bytes);
  renameSync(file + ".tmp", file);
}
export function writeSearchIndex(manifest, tables) {
  const { manifest: index, parts } = searchFiles(tables, manifest.profiles, manifest.date);
  mkdirSync(folder, { recursive: true });
  for (const [i, bytes] of parts.entries()) write(folder + "/" + i + ".bin", bytes);
  write(manifestFile, Buffer.from(JSON.stringify(index) + "\n"));
  const sizes = parts.map((b) => b.length).sort((a, b) => a - b);
  console.log(
    index.total,
    "accounts searchable across",
    tables.length,
    "ladders · median",
    sizes[sizes.length / 2],
    "bytes · max",
    sizes.at(-1),
  );
}
if (import.meta.main) {
  const manifest = JSON.parse(readFileSync("src/content/aoe2/ladder.json"));
  const boards = manifest.modes.map(({ mode, digest }) => {
    const data = readFileSync("public/aoe2/ladder/" + mode + ".bin");
    if (hash(data) !== digest) throw Error("Invalid ladder " + mode);
    const board = JSON.parse(gunzipSync(data));
    if (board.mode !== mode) throw Error("Unexpected mode " + board.mode);
    return board;
  });
  writeSearchIndex(manifest, boards);
}
