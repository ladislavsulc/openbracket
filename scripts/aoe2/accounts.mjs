import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";

// Only editor-reviewed numeric pairs are eligible. Never join on a name or
// emit secondary accounts, social handles, Steam identifiers or contact data.
const base = "src/content/aoe2/";
const read = (name) => JSON.parse(readFileSync(base + name + ".json", "utf8"));
const mark = (handle, country) =>
  createHash("sha256")
    .update(handle.normalize("NFC") + "|" + country)
    .digest("hex")
    .slice(0, 12);

export function accountRows(reviews, people, modes) {
  const links = new Map();
  const profiles = new Set();
  for (const [id, profile, line, checked] of reviews) {
    if (
      ![id, profile, line].every((n) => Number.isSafeInteger(n) && n > 0) ||
      !/^[0-9a-f]{12}$/.test(checked) ||
      links.has(id) ||
      profiles.has(profile) ||
      !people.has(id)
    )
      throw Error("Invalid or ambiguous account review for Elo " + id);
    links.set(id, { id, profile, line, checked, boards: [] });
    profiles.add(profile);
  }
  const byProfile = new Map(Array.from(links.values(), (entry) => [entry.profile, entry]));
  for (const { mode, rows } of modes) {
    for (const [rank, profile, name, country, rating, peak, wins, losses, streak, last] of rows) {
      const row = byProfile.get(profile);
      if (!row) continue;
      const player = people.get(row.id);
      if (row.checked !== mark(name, country) || country !== player.country) row.changed = true;
      row.boards.push({ mode, rank, rating, peak, wins, losses, streak, last });
      row.name = name;
    }
  }
  return [...links.values()].map(({ id, profile, line, boards, changed, name }) => {
    const active = boards.length > 0;
    return {
      id,
      profile,
      line,
      state: changed ? "review" : active ? "active" : "inactive",
      ...(!changed && active && { name, boards, country: people.get(id).country, player: people.get(id).name }),
    };
  });
}

// Read the pinned public ID reference only on explicit request. No download
// is stored. Validate the source line and reject IDs appearing on two records.
async function verifyReference({ revision, rows }) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error("Invalid reference revision");
  const url =
    "https://raw.githubusercontent.com/SiegeEngineers/aoc-reference-data/" + revision + "/data/players.yaml";
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: "error" });
  if (!res.ok) throw Error("Cannot verify reference (" + res.status + ")");
  const { LineCounter, parseDocument } = await import("yaml");
  const lines = new LineCounter();
  const doc = parseDocument(await res.text(), { lineCounter: lines });
  if (doc.errors.length || !Array.isArray(doc.contents?.items)) throw Error("Unexpected ID source");
  const pairs = doc.contents.items.map((entry) => {
    const row = entry.toJSON();
    return {
      id: row.aoeelo,
      line: lines.linePos(entry.range[0]).line,
      profiles: (row.platforms?.rl ?? []).map(Number),
    };
  });
  for (const [id, profile, line] of rows) {
    const matches = pairs.filter((entry) => entry.id === id || entry.profiles.includes(profile));
    if (
      matches.length !== 1 ||
      matches[0].line !== line ||
      matches[0].id !== id ||
      matches[0].profiles[0] !== profile
    )
      throw Error("Recheck public identifiers for Elo " + id);
  }
  console.log("Verified", rows.length, "one-to-one references at", revision.slice(0, 8));
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { verify: { type: "boolean" } } });
  const reviews = read("account-links");
  if (values.verify) await verifyReference(reviews);
  const ladder = read("ladder");
  const players = read("competition").players;
  const modes = ladder.modes.map(({ mode }) => {
    const board = JSON.parse(gunzipSync(readFileSync("public/aoe2/ladder/" + mode + ".bin")));
    if (board.date !== ladder.date || board.mode !== mode) throw Error("Mismatched ladder " + mode);
    return board;
  });
  const rows = accountRows(reviews.rows, new Map(players.map((p) => [p.id, p])), modes);
  const output = JSON.stringify({ date: ladder.date, rows }) + "\n";
  const path = base + "linked-ladders.json";
  writeFileSync(path + ".tmp", output);
  renameSync(path + ".tmp", path);
  console.log(
    rows.filter((r) => r.state === "active").length,
    "active links,",
    rows.filter((r) => r.state === "inactive").length,
    "unranked,",
    rows.filter((r) => r.state === "review").length,
    "changes to review",
  );
}
