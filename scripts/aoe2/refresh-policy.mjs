import { lostMeetings, slotsFor } from "../../src/lib/aoe2/score-policy.mjs";
const hour = 3600_000;
const day = 24 * hour;
const utcDay = (ms) => Math.floor(ms / day);

// A list change can bring a final forward. A check on the last day is
// insufficient even after a long break between local data refreshes.
export function refreshPriority(event, old, checked, now = Date.now()) {
  const starts = event.start_timestamp * 1000;
  const ends = event.end_timestamp * 1000;
  const recent = utcDay(starts) <= utcDay(now) + 7 && utcDay(ends) >= utcDay(now) - 7;
  const afterFinal = checked && utcDay(ends) < utcDay(now) && utcDay(checked) <= utcDay(ends);
  const updated =
    old &&
    (event.data_status !== old.state ||
      event.name.trim() !== old.name ||
      (old.listedEnd || old.end) !== new Date(ends).toISOString().slice(0, 10) ||
      old.start !== new Date(starts).toISOString().slice(0, 10) ||
      (old.recorded != null && old.series != null && old.recorded !== old.series));
  if (afterFinal || updated || (recent && !checked)) return 0;
  if (recent && (now - checked >= 6 * hour || utcDay(checked) < utcDay(now))) return 1;
  if (!checked) return 2;
  if (now - checked >= 90 * day) return 3;
  // Spread the 90-day archive review over a month. A daily refresh with
  // room for 30 old events covers 900 tables before the deadline.
  if (!recent && now - checked >= 60 * day) return 4;
  return null;
}

export function refreshBatch(tasks, limit) {
  const compare = (a, b) =>
    a.priority - b.priority ||
    a.checked - b.checked ||
    b.event.end_timestamp - a.event.end_timestamp ||
    b.event.id - a.event.id;
  const due = tasks.filter((row) => row.priority != null);
  const fresh = due.filter((row) => row.priority <= 1).sort(compare);
  const archive = due.filter((row) => row.priority > 1).sort(compare);
  const reserve = Math.min(archive.length, Math.floor(limit / 5));
  const first = fresh.slice(0, limit - reserve);
  return [...first, ...archive.slice(0, limit - first.length)].map((t) => t.event);
}

export function missingPairings(previous, next) {
  const after = next.map((m) => [m.a, m.b, Number(Boolean(m.scoreA || m.scoreB || m.winner || m.decision))]);
  return lostMeetings(slotsFor(previous), after);
}
