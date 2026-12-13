import info from "@/content/aoe2/ladder.json";
import { getCountryName } from "../countries";
import { HUB, searchText } from "./calendar";

// IDs belong to the DE game service. Tournament Elo has a separate ID space.
export type LadderRow = [
  rank: number,
  profileId: number,
  handle: string,
  country: string,
  rating: number,
  peak: number,
  wins: number,
  losses: number,
  streak: number,
  lastMatch: string,
];
export type Board = {
  mode: string;
  label: string;
  count: number;
  digest: string;
  countries: string[];
  first: LadderRow[];
};
export const ladderDate = info.date;
export const ladderProfiles = info.profiles;
export const boards = info.modes as Board[];
export const boardFor = (mode: string) => boards.find((b) => b.mode === mode) ?? boards[0];
export const boardLink = (mode: string, profileId: number) =>
  HUB + "/ladder?mode=" + mode + "&profile=" + profileId;
export const modeChoices = boards.map(({ mode, label }) => [mode, label] as [string, string]);
export const rankedSource = "https://www.aoe2companion.com/more/api";
export const profileLink = (profileId: number) => "https://www.aoe2companion.com/players/" + profileId;
export const publicName = (row: LadderRow) => row[2] || "Player #" + row[1];
export const games = (row: LadderRow) => row[6] + row[7];
export const winRate = (row: LadderRow) => (games(row) ? row[6] / games(row) : 0);
export const percentage = (n: number) => (n * 100).toFixed(1) + "%";

const cache = new Map<string, Promise<LadderRow[]>>();
export async function fetchBoard(board: Board): Promise<LadderRow[]> {
  const available = cache.get(board.mode);
  if (available) return available;
  const loading = (async () => {
    const response = await fetch("/aoe2/ladder/" + board.mode + ".bin?v=" + board.digest, {
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok || !response.body) throw Error("Cannot load this leaderboard.");
    const decoded = response.body.pipeThrough(new DecompressionStream("gzip"));
    const data = await new Response(decoded).json();
    if (
      data.mode !== board.mode ||
      data.date !== ladderDate ||
      !Array.isArray(data.rows) ||
      data.rows.length !== board.count ||
      !data.rows.every(
        (row: LadderRow, i: number) =>
          Array.isArray(row) &&
          row.length === 10 &&
          row[0] === i + 1 &&
          Number.isSafeInteger(row[1]) &&
          row[1] > 0 &&
          typeof row[2] === "string" &&
          typeof row[3] === "string" &&
          /^\d{4}-\d\d-\d\d$/.test(row[9]),
      )
    )
      throw Error("This leaderboard changed. Reload the page.");
    return data.rows as LadderRow[];
  })();
  cache.set(board.mode, loading);
  try {
    return await loading;
  } catch (error) {
    cache.delete(board.mode);
    throw error;
  }
}

const names = new WeakMap<LadderRow, string>();
function handle(row: LadderRow) {
  const old = names.get(row);
  if (old !== undefined) return old;
  const value = searchText(row[2]);
  names.set(row, value);
  return value;
}

export type LadderFilters = { q?: string; country?: string; sort?: string; recent?: string };
export function filterBoard(
  rows: LadderRow[],
  filters: LadderFilters,
  linkedName?: (id: number) => string | undefined,
) {
  const raw = filters.q?.trim() ?? "";
  const needle = searchText(raw);
  const id = Number(raw.match(/^(?:(?:de|profile)\s*)?#?([1-9]\d{0,9})$/i)?.[1] ?? 0);
  const country = filters.country?.toUpperCase();
  const after =
    filters.recent && ["7", "30"].includes(filters.recent)
      ? new Date(Date.parse(ladderDate) - (Number(filters.recent) - 1) * 86400000).toISOString().slice(0, 10)
      : "";
  if (!raw && !country && !after && !filters.sort) return rows;
  const matched = rows.filter(
    (row) =>
      (!country || row[3] === country) &&
      (!after || row[9] >= after) &&
      (!raw ||
        row[1] === id ||
        (needle
          ? handle(row).includes(needle) ||
            (linkedName && searchText(linkedName(row[1]) ?? "").includes(needle))
          : row[2].includes(raw))),
  );
  const selectors: Record<string, (a: LadderRow, b: LadderRow) => number> = {
    games: (a, b) => games(b) - games(a),
    peak: (a, b) => b[5] - a[5],
    streak: (a, b) => b[8] - a[8],
    win: (a, b) => winRate(b) - winRate(a) || games(b) - games(a),
    last: (a, b) => b[9].localeCompare(a[9]),
  };
  if (filters.sort && Object.hasOwn(selectors, filters.sort)) return matched.sort(selectors[filters.sort]);
  if (needle) {
    const weight = new Map<LadderRow, number>();
    for (const row of matched) {
      // "VIT | Hera" should appear above a prefix such as "Herald".
      const exactWord = row[2].split(/[^\p{L}\p{N}]+/u).some((word) => searchText(word) === needle);
      weight.set(
        row,
        row[1] === id ? 4 : handle(row) === needle ? 3 : exactWord ? 2 : handle(row).startsWith(needle) ? 1 : 0,
      );
    }
    matched.sort((a, b) => weight.get(b)! - weight.get(a)!);
  }
  return matched;
}

export function countryOptions(board: Board): [string, string][] {
  return board.countries
    .map((code) => [code, getCountryName(code) || code] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1], "en"));
}
