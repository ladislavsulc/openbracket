import index from "@/content/aoe2/ranked-search.json";
import { boards, boardLink, ladderDate, type Board } from "./ladder";
import { lookupKeys, lookupQuery } from "./ranked-keys.mjs";

type Standing = [mode: number, rank: number, rating: number];
export type IndexRow = [id: number, name: string, country: string, ranks: Standing[]];
export type AccountRank = { board: Board; rank: number; rating: number };
export type RankedHit = { id: number; handle: string; country: string; ranks: AccountRank[]; href: string };

const cache = new Map<number, Promise<IndexRow[]>>();
async function read(indexNumber: number): Promise<IndexRow[]> {
  const part = index.parts[indexNumber];
  if (!part || ladderDate !== index.date || index.modes.some((mode, i) => boards[i]?.mode !== mode))
    throw Error("Ranked index out of date.");
  const response = await fetch("/aoe2/search/" + indexNumber + ".bin?v=" + part, {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || !response.body) throw Error("Couldn’t load the ranked index.");
  const output = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json();
  if (
    output.index !== indexNumber ||
    output.date !== ladderDate ||
    !Array.isArray(output.rows) ||
    !output.rows.every(
      (row: IndexRow) =>
        Array.isArray(row) &&
        row.length === 4 &&
        Number.isSafeInteger(row[0]) &&
        row[0] > 0 &&
        typeof row[1] === "string" &&
        typeof row[2] === "string" &&
        Array.isArray(row[3]) &&
        row[3].length &&
        row[3].every(
          ([i, rank, rating]: Standing) =>
            Number.isInteger(i) &&
            boards[i] &&
            Number.isInteger(rank) &&
            rank > 0 &&
            rank <= boards[i].count &&
            Number.isInteger(rating),
        ),
    )
  )
    throw Error("Ranked index changed. Reload to continue.");
  return output.rows;
}

function load(slot: number) {
  const cached = cache.get(slot);
  if (cached) return cached;
  const pending = read(slot);
  if (cache.size >= 8) cache.delete(cache.keys().next().value!);
  cache.set(slot, pending);
  pending.catch(() => {
    if (cache.get(slot) === pending) cache.delete(slot);
  });
  return pending;
}

function account([id, name, country, standings]: IndexRow): RankedHit {
  const ranks = standings.map(([i, rank, rating]) => ({ board: boards[i], rank, rating }));
  return { id, handle: name || "Player #" + id, country, ranks, href: boardLink(ranks[0].board.mode, id) };
}

export function matchAccounts(value: string, rows: IndexRow[], limit = 6) {
  const { id, needle } = lookupQuery(value);
  const single = [...needle].length === 1;
  const hits = new Map<number, { score: number; row: IndexRow }>();
  for (const row of rows) {
    if (hits.has(row[0])) continue;
    if (id === row[0]) {
      hits.set(row[0], { score: 0, row });
      continue;
    }
    if (!needle) continue;
    const keys = lookupKeys(row[1]);
    const score =
      keys[0] === needle
        ? 1
        : keys.includes(needle)
          ? 2
          : single
            ? null
            : keys[0]?.startsWith(needle)
              ? 3
              : keys.some((key) => key.startsWith(needle))
                ? 4
                : null;
    if (score !== null) hits.set(row[0], { score, row });
  }
  return [...hits.values()]
    .sort(
      (a, b) =>
        a.score - b.score ||
        a.row[3][0][0] - b.row[3][0][0] ||
        a.row[3][0][1] - b.row[3][0][1] ||
        a.row[0] - b.row[0],
    )
    .slice(0, limit)
    .map((hit) => account(hit.row));
}

export async function searchRanked(value: string, limit = 6) {
  const { slots } = lookupQuery(value);
  if (!slots.length) return [];
  return matchAccounts(value, (await Promise.all(slots.map(load))).flat(), limit);
}

export async function accountRanks(profile: number) {
  const [hit] = await searchRanked("#" + profile, 1);
  if (hit?.id !== profile) throw Error("Account missing from this index.");
  return hit.ranks;
}
