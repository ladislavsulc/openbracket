import { lostMeetings, slotsFor, type ScoreSlot } from "./score-policy.mjs";
import type { Competitor } from "./catalog";
import {
  describeSeries,
  hasResult,
  recentFirst,
  type Match,
  type ScoreSheet,
  type SeriesRow,
  type TournamentResults,
} from "./series";

export type ScoreUpdate = Pick<ScoreSheet, "id" | "checked" | "rows"> & {
  people?: [number, string][];
};
export type ActiveSource = {
  id: number;
  name: string;
  checked: string;
  count: number;
  slots?: ScoreSlot[];
  end: string;
  people: Pick<Competitor, "id" | "name">[];
};
const score = (n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 99;
const validId = (id: unknown) => Number.isSafeInteger(id) && Number(id) > 0;
function validRow(r: SeriesRow) {
  return (
    Array.isArray(r) &&
    r.length === 13 &&
    (r[0] === null ||
      (typeof r[0] === "string" && /^\d{4}-\d\d-\d\d$/.test(r[0]) && Number.isFinite(Date.parse(r[0])))) &&
    (r[1] === null || (typeof r[1] === "string" && r[1].length <= 250 && !/[<>]/.test(r[1]))) &&
    (r[2] === null || validId(r[2])) &&
    validId(r[3]) &&
    validId(r[4]) &&
    r[3] !== r[4] &&
    score(r[5]) &&
    score(r[6]) &&
    (r[7] === null || r[7] === r[3] || r[7] === r[4]) &&
    r.slice(8, 12).every((n) => n === null || Number.isSafeInteger(n)) &&
    (r[12] === null || ["forfeit", "admin", "other"].includes(r[12]))
  );
}
export function readScoreUpdates(value: unknown, now = Date.now()): ScoreUpdate[] {
  if (!Array.isArray(value) || value.length > 64) return [];
  const ids = new Set<number>();
  for (const e of value) {
    if (
      !e ||
      !validId(e.id) ||
      ids.has(e.id) ||
      typeof e.checked !== "string" ||
      !Number.isFinite(Date.parse(e.checked)) ||
      Date.parse(e.checked) > now + 300000 ||
      !Array.isArray(e.rows) ||
      e.rows.length > 128 ||
      !e.rows.every(validRow) ||
      (e.people !== undefined &&
        (!Array.isArray(e.people) ||
          e.people.length > 256 ||
          !e.people.every(
            (entry: unknown) =>
              Array.isArray(entry) &&
              entry.length === 2 &&
              validId(entry[0]) &&
              typeof entry[1] === "string" &&
              entry[1].length >= 1 &&
              entry[1].length <= 120 &&
              !/[<>]/.test(entry[1]),
          )))
    )
      return [];
    ids.add(e.id);
  }
  return value;
}

export function refreshArchive(base: TournamentResults, changes: ScoreUpdate[]) {
  if (!changes.length) return base;
  const byId = new Map(changes.map((item) => [item.id, item]));
  let changed = false;
  const events = base.events.map((sheet) => {
    const next = byId.get(sheet.id);
    if (
      !next ||
      sheet.placement ||
      sheet.checked >= next.checked ||
      next.rows.length < sheet.rows.length ||
      lostMeetings(slotsFor(sheet.rows), slotsFor(next.rows)).length
    )
      return sheet;
    changed = true;
    return {
      ...sheet,
      rows: next.rows,
      checked: next.checked,
      games: next.rows.reduce((n, r) => n + r[5] + r[6], 0),
    };
  });
  return changed ? { ...base, events } : base;
}

export function refreshMatches(
  base: Match[],
  sources: ActiveSource[],
  changes: ScoreUpdate[],
  player?: number,
) {
  let matches = base;
  let checked = "";
  for (const source of sources) {
    const next = changes.find((row) => row.id === source.id);
    if (!next || next.checked <= source.checked || next.rows.length < source.count) continue;
    const people = new Map(source.people.map((person) => [person.id, person]));
    for (const [id, name] of next.people ?? []) {
      if (!people.has(id)) people.set(id, { id, name });
    }
    if (next.rows.some((r) => !people.has(r[3]) || !people.has(r[4]))) continue;
    const current = matches.filter((m) => m.eventId === source.id);
    const previous = source.slots ?? current.map((m): ScoreSlot => [m.left.id, m.right.id, m.unscored ? 0 : 1]);
    if (lostMeetings(previous, slotsFor(next.rows)).length) continue;
    const rows = next.rows
      .filter((r) => !player || ((r[3] === player || r[4] === player) && hasResult(r)))
      .map((row) => describeSeries(row, source, people, player));
    matches = [...matches.filter((m) => m.eventId !== source.id), ...rows];
    checked = checked > next.checked ? checked : next.checked;
  }
  return { matches: matches === base ? base : matches.sort(recentFirst), checked };
}
