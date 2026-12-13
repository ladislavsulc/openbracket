import { validStart } from "./utc";
import type { BracketMatch, ScheduleSlot, TournamentInput } from "./types";
import { formatSeries, recordingLink } from "./series-details";
import { byes } from "./studio/bracket";
import { dayLabel } from "./studio/schedule";

export type Timetable = Pick<TournamentInput, "bracket" | "schedule">;
export type Broadcast = ScheduleSlot & { matchId?: string };

export function matchTimingProblem(m: BracketMatch) {
  if (m.broadcastMinutes == null) return;
  if (!validStart(m.scheduledAt)) return "Choose a valid UTC start time for this broadcast.";
  if (!Number.isInteger(m.broadcastMinutes) || m.broadcastMinutes < 5 || m.broadcastMinutes > 1440)
    return "Choose a broadcast length between 5 and 1,440 minutes.";
}

export function matchTitle(m: BracketMatch) {
  return (m.entrantA.label || "TBD") + " vs " + (m.entrantB.label || "TBD");
}

// A broadcast stays on the match so changing its time, stream, game count or
// opponents automatically updates the schedule and calendar. Manual blocks
// retain their own order, identifiers and content when there is no linked draw.
export function matchBroadcasts({ bracket }: Pick<Timetable, "bracket">): Broadcast[] {
  return bracket.flatMap((r) =>
    r.matches.flatMap((m) => {
      if (!m.broadcastMinutes || !m.scheduledAt || byes(m) || matchTimingProblem(m)) return [];
      return [
        {
          id: "match:" + m.id,
          matchId: m.id,
          startsAt: m.scheduledAt,
          dayLabel: dayLabel(m.scheduledAt),
          endsAt: new Date(Date.parse(m.scheduledAt) + 60000 * m.broadcastMinutes).toISOString(),
          title: matchTitle(m),
          stage: [r.title, m.group].filter(Boolean).join(" · "),
          bestOf: formatSeries(m),
          streamChannel: recordingLink(m.streamUrl),
        },
      ];
    }),
  );
}

export function broadcastSchedule(t: Timetable): Broadcast[] {
  const linked = matchBroadcasts(t);
  if (!linked.length) return t.schedule;
  return [...t.schedule, ...linked].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function hasBroadcast(t: Timetable) {
  return (
    t.schedule.length > 0 ||
    t.bracket.some((r) => r.matches.some((m) => m.broadcastMinutes && m.scheduledAt && !byes(m)))
  );
}

export function channelLink(value?: string) {
  const name = value?.trim();
  if (!name) return;
  if (/^@?[A-Za-z0-9_]{1,25}$/.test(name)) return "https://twitch.tv/" + name.replace(/^@/, "").toLowerCase();
  return name.length <= 2000 ? recordingLink(name) : undefined;
}
