import { channelLink, broadcastSchedule, matchBroadcasts, type Broadcast } from "../broadcast";
import { validStart } from "../utc";
import type { BracketMatch, BracketRound, ScheduleSlot, TournamentInput } from "../types";
import { byes, pending, sides } from "./bracket";
import { clockValue, dayLabel, utcTime } from "./schedule";
import { columns } from "./columns";

export type Window = Pick<TournamentInput, "bracket" | "schedule" | "startDate" | "endDate">;
export type Settings = {
  first: string;
  minutes: number;
  pause: number;
  parallel: number;
  daily: number;
  channels: string;
  round: string;
  local: boolean;
};
type Preview = {
  rows: Broadcast[];
  changes: Partial<Window>;
  problems: string[];
  warnings: string[];
};
const blank = (): Preview => ({ rows: [], changes: {}, problems: [], warnings: [] });
const minute = 60000;
const full = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
const iso = (value: number) => new Date(value).toISOString().replace(".000Z", "Z");

function channelKey(input?: string) {
  const link = channelLink(input);
  if (!link) return;
  const url = new URL(link);
  if (/^(?:www\.)?twitch\.tv$/.test(url.hostname)) return "twitch:" + url.pathname.split("/")[1].toLowerCase();
  return url.href;
}

function startDay(first: string, offset: number, local: boolean) {
  const visible = clockValue(first, local);
  const date = new Date(visible.slice(0, 10) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  const value = date.toISOString().slice(0, 10) + visible.slice(10);
  return Date.parse(utcTime(value, local));
}

export function assignable(m: BracketMatch) {
  return (
    !byes(m) &&
    !m.scheduledAt &&
    m.status === "pending" &&
    !m.playedOn &&
    !m.games?.length &&
    !m.entrantA.score &&
    !m.entrantB.score
  );
}

const people = (m: BracketMatch) =>
  sides.map((s) => m[s].label.trim().toLowerCase()).filter((x) => x !== "bye" && !pending(x));
function checkTimings(d: Window, rows: Broadcast[], output: Preview) {
  const affected = new Set(rows.map((s) => s.id));
  const warnings = new Set<string>(),
    conflicts = new Set<string>();
  const series = new Map(d.bracket.flatMap((r) => r.matches).map((m) => [m.id, m]));
  const slots = [...broadcastSchedule(d)];
  // A timed match without a published duration still occupies its start.
  for (const m of series.values()) {
    if (m.scheduledAt && !m.broadcastMinutes && !byes(m) && validStart(m.scheduledAt)) {
      slots.push({
        id: "match:" + m.id,
        title: m.id,
        dayLabel: "",
        matchId: m.id,
        startsAt: m.scheduledAt,
        streamChannel: m.streamUrl,
      });
    }
  }
  const byTime = new Map(slots.filter((s) => s.matchId).map((s) => [s.matchId!, s]));
  const end = (s: Broadcast) => (s.endsAt ? Date.parse(s.endsAt) : Date.parse(s.startsAt) + minute);
  const busy = new Map<string, Broadcast>();
  for (const slot of [...slots].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))) {
    const m = slot.matchId && series.get(slot.matchId);
    const start = Date.parse(slot.startsAt);
    if (!Number.isFinite(start)) continue;
    const touched = affected.has(slot.id);
    const date = slot.startsAt.slice(0, 10);
    if (touched && ((d.startDate && date < d.startDate) || (d.endDate && date > d.endDate)))
      warnings.add(
        "Some starts fall outside the tournament dates in UTC. Check the event dates before publishing.",
      );
    const channel = channelKey(slot.streamChannel);
    const resources = m ? people(m) : [];
    if (channel) resources.push("stream:" + channel);
    for (const resource of resources) {
      const prev = busy.get(resource);
      if (prev && end(prev) > start && (touched || affected.has(prev.id))) {
        const label = resource.startsWith("stream:") ? "The same stream" : "The same entrant";
        const text =
          label + " is scheduled for “" + prev.title + "” and “" + slot.title + "” at overlapping times.";
        // A broadcast block can legitimately contain several matches on its channel.
        if (m && prev.matchId) conflicts.add(text);
        else warnings.add(text);
      }
      if (!prev || end(prev) <= end(slot)) busy.set(resource, slot);
    }
    if (!m) continue;
    const checkBefore = (before: Broadcast | undefined, after: Broadcast | undefined) => {
      if (!before || !after || !(affected.has(before.id) || affected.has(after.id))) return;
      if (end(before) > Date.parse(after.startsAt))
        conflicts.add(before.matchId + " must finish before " + after.matchId + " starts.");
    };
    for (const side of sides) {
      const from = m[side].from?.id;
      if (from) checkBefore(byTime.get(from), slot);
    }
    if (m.nextMatchId) checkBefore(slot, byTime.get(m.nextMatchId));
  }
  output.problems.push(...conflicts);
  output.warnings.push(...warnings);
}

export function planBroadcasts(event: Window, options: Settings): Preview {
  const out = blank();
  const { first, minutes, pause, parallel, daily, round, local } = options;
  if (!validStart(first)) out.problems.push("Choose the first match time.");
  if (!full(minutes, 5, 1440) || !full(pause, 0, 1440))
    out.problems.push("Use 5–1,440 minutes per match and up to 1,440 minutes between starts.");
  if (!full(parallel, 1, 16) || !full(daily, 1, 96))
    out.problems.push("Choose 1–16 concurrent matches and 1–96 start times per day.");
  const streams = options.channels
    .split(/[\n,]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  if (
    streams.length &&
    (streams.length !== parallel ||
      streams.some((x) => !channelLink(x)) ||
      new Set(streams.map(channelKey)).size !== parallel)
  )
    out.problems.push(
      "Enter one different Twitch channel or HTTPS link per concurrent match, or leave all streams blank.",
    );
  if (out.problems.length) return out;
  const planned = new Map<string, Partial<BracketMatch>>();
  let wave = 0,
    previousEnd = 0;
  try {
    for (const [i, r] of event.bracket.entries()) {
      if (round && String(i) !== round) continue;
      const available = r.matches.filter(assignable).sort((a, b) => a.order - b.order);
      while (available.length) {
        const base = startDay(first, Math.floor(wave / daily), local);
        const start = base + (wave % daily) * (minutes + pause) * minute;
        if (wave && previousEnd + pause * minute > start)
          throw Error(
            "There’s no time for the break before the next start. Use fewer starts per day or shorter matches.",
          );
        previousEnd = start + minutes * minute;
        const reserved = new Set<string>();
        // Keep one entrant out of simultaneous series, even for hand-built rounds.
        for (let lane = 0; lane < parallel && available.length; lane++) {
          const index = available.findIndex((m) => !people(m).some((name) => reserved.has(name)));
          if (index < 0) break;
          const [m] = available.splice(index, 1);
          for (const name of people(m)) reserved.add(name);
          if (planned.has(m.id)) throw Error("Check duplicate match IDs in the draw.");
          planned.set(m.id, {
            scheduledAt: iso(start),
            broadcastMinutes: minutes,
            ...(!m.streamUrl && streams[lane] && { streamUrl: channelLink(streams[lane]) }),
          });
        }
        wave++;
      }
    }
  } catch (error) {
    out.problems.push((error as Error).message);
    return out;
  }
  if (!planned.size) {
    out.problems.push("There are no untimed pending matches in this selection.");
    return out;
  }
  const bracket = patchMatches(event.bracket, planned);
  out.rows = matchBroadcasts({ bracket })
    .filter((s) => planned.has(s.matchId!))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  out.changes = { bracket };
  checkTimings({ ...event, bracket }, out.rows, out);
  return out;
}

function patchMatches(rounds: BracketRound[], plans: Map<string, Partial<BracketMatch>>) {
  return rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => (plans.has(m.id) ? { ...m, ...plans.get(m.id) } : m)),
  }));
}

// No result, stream or published schedule entry is replaced by a paste.
const fields = ["title", "start", "end", "stage", "bestof", "channel"];
function parseTime(value: string, local: boolean) {
  const text = value
    .trim()
    .replace(/\s+UTC$/i, "Z")
    .replace(" ", "T");
  const m = text.match(/^(\d{4}-\d\d-\d\dT\d\d:\d\d)(?::00)?(Z|[+-]\d\d:\d\d)?$/i);
  if (!m || !validStart(m[1] + ":00Z")) throw Error("Use YYYY-MM-DD HH:MM for start and end times.");
  if (!m[2]) return utcTime(m[1], local);
  const time = Date.parse(m[1] + ":00" + m[2]);
  if (!Number.isFinite(time)) throw Error("Check the time zone offset.");
  return iso(time);
}

export function pastedSchedule(event: Window, text: string, local = false): Preview {
  const out = blank();
  const lines = text.trim().split(/\r?\n/);
  if (!text.trim()) return out;
  if (lines.length > 257) {
    out.problems.push("Paste up to 256 schedule rows at once.");
    return out;
  }
  let order = fields;
  const key = (slot: ScheduleSlot) =>
    JSON.stringify([
      Date.parse(slot.startsAt),
      slot.title.trim().toLowerCase(),
      channelKey(slot.streamChannel),
    ]);
  const seen = new Set(broadcastSchedule(event).map(key));
  const duplicates: number[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const values = columns(line);
    if (!i && values.some((v) => /^title$/i.test(v)) && values.some((v) => /^start$/i.test(v))) {
      order = values.map((v) => v.toLowerCase().replace(/\s/g, ""));
      if (new Set(order).size !== order.length || order.some((k) => !fields.includes(k))) {
        out.problems.push("Check the column names. Use Title, Start, End, Stage, Best of and Channel.");
        return out;
      }
      continue;
    }
    try {
      const [title, start, end, stage, bestOf, streamChannel] = fields.map(
        (k) => values[order.indexOf(k)] || "",
      );
      if (
        !title ||
        !start ||
        values.length > order.length ||
        title.length > 300 ||
        stage.length > 120 ||
        bestOf.length > 16 ||
        streamChannel.length > 200 ||
        (streamChannel && !channelLink(streamChannel))
      )
        throw Error("Check the title, start, optional fields and channel.");
      const startsAt = parseTime(start, local);
      const fullEnd =
        end && /^\d\d:\d\d$/.test(end)
          ? start.slice(0, 10) + "T" + end + (start.match(/Z$|[+-]\d\d:\d\d$| UTC$/i)?.[0] ?? "")
          : end;
      const endsAt = fullEnd ? parseTime(fullEnd, local) : undefined;
      if (endsAt && Date.parse(endsAt) <= Date.parse(startsAt))
        throw Error("The end must follow the start. Give the full date for an overnight finish.");
      const row = {
        id: "paste-" + i,
        title,
        startsAt,
        endsAt,
        dayLabel: dayLabel(startsAt),
        stage: stage || undefined,
        bestOf: bestOf || undefined,
        streamChannel: streamChannel?.replace(/^@/, "") || undefined,
      };
      if (seen.has(key(row))) {
        duplicates.push(i + 1);
        continue;
      }
      seen.add(key(row));
      out.rows.push(row);
    } catch (error) {
      out.problems.push("Row " + (i + 1) + " · " + (error as Error).message);
    }
  }
  if (duplicates.length) out.warnings.push("Skipped duplicate rows " + duplicates.join(", ") + ".");
  if (out.rows.length + event.schedule.length > 256)
    out.problems.push("Keep the full schedule to 256 manual blocks.");
  // Temporary IDs keep the preview pure. Only allocate persistent IDs on apply.
  const schedule = [...event.schedule, ...out.rows];
  checkTimings({ ...event, schedule }, out.rows, out);
  return out;
}

export function addBlocks(event: Window, rows: Broadcast[]): ScheduleSlot[] {
  return [...event.schedule, ...rows.map((row) => ({ ...row, id: crypto.randomUUID() }))];
}

// Delays affect linked pending matches only. Completed and live time records
// are retained, even if an operator has set an earlier cutoff.
export function moveBroadcasts(
  event: Window,
  from: string,
  delta: number,
  includeBlocks = false,
  round = "",
): Preview {
  const out = blank();
  if (!validStart(from)) out.problems.push("Choose which broadcasts to move.");
  if (!full(Math.abs(delta), 1, 10080)) out.problems.push("Shift by 1 minute to 7 days, earlier or later.");
  if (out.problems.length) return out;
  const cutoff = Date.parse(from);
  const move = (stamp: string) => iso(Date.parse(stamp) + delta * minute);
  const plans = new Map<string, Partial<BracketMatch>>();
  for (const [i, r] of event.bracket.entries()) {
    if (round && String(i) !== round) continue;
    for (const m of r.matches) {
      if (
        !m.broadcastMinutes ||
        !m.scheduledAt ||
        !validStart(m.scheduledAt) ||
        byes(m) ||
        m.status !== "pending" ||
        m.playedOn ||
        m.games?.length ||
        m.entrantA.score ||
        m.entrantB.score ||
        Date.parse(m.scheduledAt) < cutoff
      )
        continue;
      plans.set(m.id, { scheduledAt: move(m.scheduledAt) });
    }
  }
  const bracket = patchMatches(event.bracket, plans);
  const shifted = new Set<string>();
  const schedule = event.schedule.map((s) => {
    if (
      !includeBlocks ||
      !Number.isFinite(Date.parse(s.startsAt)) ||
      Date.parse(s.startsAt) < cutoff ||
      (s.endsAt && !Number.isFinite(Date.parse(s.endsAt)))
    )
      return s;
    const startsAt = move(s.startsAt);
    const auto = s.dayLabel === dayLabel(s.startsAt);
    const crosses = s.startsAt.slice(0, 10) !== startsAt.slice(0, 10);
    if (!auto && crosses) out.warnings.push("The custom day label on “" + s.title + "” will stay as written.");
    shifted.add(s.id);
    return {
      ...s,
      startsAt,
      endsAt: s.endsAt ? move(s.endsAt) : undefined,
      dayLabel: auto ? dayLabel(startsAt) : s.dayLabel,
    };
  });
  out.changes = { ...(plans.size && { bracket }), ...(shifted.size && { schedule }) };
  out.rows = broadcastSchedule({ bracket, schedule }).filter((s) =>
    s.matchId ? plans.has(s.matchId) : shifted.has(s.id),
  );
  if (!out.rows.length) out.problems.push("No pending broadcasts match this selection.");
  else checkTimings({ ...event, bracket, schedule }, out.rows, out);
  return out;
}
