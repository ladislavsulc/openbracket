import type { Competition, Competitor } from "./catalog";
import { hasResult, type ScoreSheet } from "./series";

export const playerChecks = {
  missing: "Missing roster",
  dates: "Different dates",
  blank: "Unscored pairing",
  scores: "No recorded result",
  undated: "Results without dates",
  profile: "Name only",
};
export type PlayerCheck = keyof typeof playerChecks;
export type HistoryCheck = {
  id: number;
  name: string;
  aliases?: string[];
  reason: PlayerCheck;
  activity: string | null;
  result?: string;
  source: string;
  event?: { id: number; name: string };
};

// A player's latest source activity may be a blank row, a match whose date
// is held for review, or a tournament outside our current set of score sheets.
export function playerCoverage(
  players: readonly Competitor[],
  events: readonly Competition[],
  sheets: readonly ScoreSheet[],
) {
  const issues: HistoryCheck[] = [];
  const roster = new Map<number, Competition>();
  for (const e of events)
    for (const id of e.roster) {
      const previous = roster.get(id);
      if (!previous || previous.end < e.end) roster.set(id, e);
    }
  type Entry = { day: string | null; event: number };
  const results = new Map<number, Entry>();
  const empty = new Map<number, Entry>();
  const held = new Map<number, Entry>();
  const lookup = new Map(events.map((e) => [e.id, e]));
  for (const sheet of sheets) {
    const rawDates = new Map(sheet.heldFields?.map((f) => [f.row, f.date]));
    sheet.rows.forEach((row, index) => {
      const map = hasResult(row) ? results : empty;
      for (const id of [row[3], row[4]]) {
        const previous = map.get(id);
        if (!previous || (row[0] ?? "") > (previous.day ?? "")) map.set(id, { day: row[0], event: sheet.id });
        const original = rawDates.get(index);
        if (original && original > (held.get(id)?.day ?? "")) held.set(id, { day: original, event: sheet.id });
      }
    });
  }
  for (const p of players) {
    const record = results.get(p.id);
    const latest = record?.day ?? undefined;
    const listed = roster.get(p.id);
    const pending = empty.get(p.id);
    const activity = p.lastPlayed;
    if (listed && latest && latest === activity) continue;
    const unknown = held.get(p.id);
    const unresolved = pending?.day && pending.day === activity && (!latest || latest < activity);
    const reason: PlayerCheck = !listed
      ? activity || record
        ? "missing"
        : "profile"
      : unknown && unknown.day === activity
        ? "dates"
        : !record
          ? "scores"
          : !latest
            ? "undated"
            : unresolved
              ? "blank"
              : "dates";
    const source = unknown && unknown.day === activity ? unknown : unresolved || !record ? pending : record;
    const event = (source && lookup.get(source.event)) || listed;
    issues.push({
      id: p.id,
      name: p.name,
      aliases: p.aliases,
      reason,
      activity,
      result: latest,
      source: p.path,
      event: event && { id: event.id, name: event.name },
    });
  }
  const counts = Object.fromEntries(Object.keys(playerChecks).map((key) => [key, 0])) as Record<
    PlayerCheck,
    number
  >;
  for (const row of issues) counts[row.reason]++;
  const byRecent = (row: HistoryCheck) => row.activity ?? row.result ?? "";
  issues.sort((a, b) => byRecent(b).localeCompare(byRecent(a)) || a.id - b.id);
  return {
    total: players.length,
    rostered: players.filter((p) => roster.has(p.id)).length,
    withResults: players.filter((p) => results.has(p.id)).length,
    dated: players.filter((p) => results.get(p.id)?.day).length,
    matched: players.length - issues.length,
    counts,
    issues,
  };
}
