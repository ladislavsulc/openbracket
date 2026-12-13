import { channelLink, matchTitle } from "../broadcast";
import { formatSeries, recordingLink } from "../series-details";
import { isTeam } from "../lineups";
import { byes } from "../studio/bracket";
import { scheduledInstant } from "../utc";
import type { BracketMatch, ScheduleSlot, TournamentRecord } from "../types";
import { tournamentIdentity, type CalendarEntry } from "./calendar";
import { playerKey } from "./identity";

export type Fixture = {
  event: string;
  id: string;
  matchId?: string;
  title: string;
  stage?: string;
  format?: string;
  startsAt?: string;
  endsAt?: string;
  channel?: string;
  players?: number[];
  status?: BracketMatch["status"];
};

function slotCoversMatch(slot: ScheduleSlot, match: BracketMatch, round: string) {
  const clean = (s?: string) => (s ?? "").trim().toLowerCase();
  const title = clean(slot.title);
  const stage = clean(round);
  if (title === clean(matchTitle(match)) || title === stage) return true;
  if (!stage || clean(slot.stage) !== stage) return false;
  // Older events can publish a single broadcast block covering several
  // simultaneous bracket matches. A separate interview still gets its own row.
  const prefix = stage.endsWith("finals") ? stage.slice(0, -1) : stage;
  const numbered = title.startsWith(prefix) && /^s?\s+\d/.test(title.slice(prefix.length));
  return numbered || [match.entrantA, match.entrantB].every((p) => p.label && title.includes(clean(p.label)));
}

export function eventFixtures(t: TournamentRecord, event: CalendarEntry): Fixture[] {
  if (t.status === "cancelled") return [];
  const fixtures: Fixture[] = [];
  const named = new Map<string, number[]>();
  for (const p of t.participants) {
    const people = isTeam(t) ? (p.members ?? []) : [p];
    named.set(playerKey(p.name, "aoe2"), people.flatMap(tournamentIdentity));
  }

  const blocks = new Map<string, ScheduleSlot[]>();
  const paired = new Set<ScheduleSlot>();
  for (const slot of t.schedule ?? []) {
    const start = scheduledInstant(slot.startsAt);
    if (!start) continue;
    const existing = blocks.get(start);
    if (existing) existing.push(slot);
    else blocks.set(start, [slot]);
  }
  for (const round of t.bracket) {
    for (const match of round.matches) {
      if (byes(match)) continue;
      const start = scheduledInstant(match.scheduledAt);
      if (!start && match.status !== "live") continue;
      const block = start && blocks.get(start)?.find((slot) => slotCoversMatch(slot, match, round.title));
      if (block) paired.add(block);
      const end =
        start && match.broadcastMinutes && match.broadcastMinutes > 0 && match.broadcastMinutes <= 1440
          ? new Date(Date.parse(start) + match.broadcastMinutes * 60000).toISOString()
          : undefined;
      fixtures.push({
        event: event.href,
        id: "match:" + match.id,
        matchId: match.id,
        status: match.status,
        title: matchTitle(match),
        stage: [round.title, match.group].filter(Boolean).join(" · "),
        format: formatSeries(match),
        startsAt: start,
        endsAt: end,
        channel: recordingLink(match.streamUrl) ?? (block ? channelLink(block.streamChannel) : undefined),
        players: [match.entrantA, match.entrantB].flatMap(
          (p) => named.get(playerKey(p.label || "", "aoe2")) ?? [],
        ),
      });
    }
  }
  for (const [startsAt, slots] of blocks) {
    for (const slot of slots) {
      if (paired.has(slot)) continue;
      const end = scheduledInstant(slot.endsAt);
      fixtures.push({
        event: event.href,
        id: "slot:" + slot.id,
        title: slot.title,
        startsAt,
        endsAt: end && end > startsAt ? end : undefined,
        stage: slot.stage,
        format: slot.bestOf,
        channel: channelLink(slot.streamChannel),
      });
    }
  }
  return fixtures;
}
