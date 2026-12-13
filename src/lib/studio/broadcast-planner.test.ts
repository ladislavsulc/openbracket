import { describe, expect, it } from "vitest";
import { broadcastSchedule, channelLink, hasBroadcast, matchBroadcasts } from "../broadcast";
import { exportTournamentIcal, exportTournamentMarkdown } from "../exporters/tournament-export";
import { tournamentInputSchema, type TournamentInput, type TournamentRecord } from "../types";
import { defaults, editMatch, knockout, league } from "./bracket";
import { blank, check, exportDraft, readDraft } from "./draft";
import { addBlocks, moveBroadcasts, pastedSchedule, planBroadcasts, type Settings } from "./broadcast-planner";

const config: Settings = {
  first: "2027-05-01T15:00:00Z",
  minutes: 90,
  pause: 15,
  daily: 4,
  parallel: 2,
  local: false,
  channels: "Left_Cast,Right_Cast",
  round: "",
};
const input = (size = 4): TournamentInput => {
  const participants = Array.from({ length: size }, (_, i) => ({
    id: "pl-" + i,
    name: "Player " + (i + 1),
    confirmed: true,
  }));
  return {
    ...blank(),
    slug: "broadcast",
    name: "Broadcast Cup",
    organizerSlug: "broadcast-club",
    organizers: ["Broadcast club"],
    summary: "Two streams, two days, one winner.",
    startDate: "2027-05-01",
    endDate: "2027-05-02",
    participantCount: size,
    participants,
    bracket: knockout(participants),
  };
};
const record = (d: TournamentInput) =>
  ({
    ...d,
    id: "abcd",
    updatedAt: "2026-12-10T12:30:00Z",
    createdAt: "2026-12-10T12:30:00Z",
    computedTier: "B",
    tierScore: 50,
  }) as TournamentRecord;

describe("broadcast schedule", () => {
  it("plans in rounds and keeps advancement, match links and calendar IDs in sync", () => {
    const event = input();
    const planned = planBroadcasts(event, config);
    expect(planned.problems).toEqual([]);
    expect(planned.warnings).toEqual([]);
    expect(planned.rows.map((r) => [r.startsAt, r.endsAt])).toEqual([
      ["2027-05-01T15:00:00Z", "2027-05-01T16:30:00.000Z"],
      ["2027-05-01T15:00:00Z", "2027-05-01T16:30:00.000Z"],
      ["2027-05-01T16:45:00Z", "2027-05-01T18:15:00.000Z"],
    ]);
    expect(hasBroadcast(event)).toBe(false);
    const next = { ...event, ...planned.changes };
    expect(hasBroadcast(next)).toBe(true);
    expect(next.schedule).toHaveLength(0);
    expect(readDraft(exportDraft(next)).bracket).toEqual(next.bracket);
    const winner = next.bracket[0].matches[0];
    const updated = {
      ...next,
      bracket: editMatch(next.bracket, "R1-1", {
        entrantA: { ...winner.entrantA, score: 2 },
        entrantB: { ...winner.entrantB, score: 0 },
        status: "completed",
      }),
    };
    expect(broadcastSchedule(updated)[2].title).toContain("Player 1");
    expect(check(updated).errors).toEqual([]);
    expect(check(updated).suggestions.some((item) => item.field === "schedule")).toBe(false);
    const file = exportTournamentIcal(record(updated)).replace(/\r\n /g, "");
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(file).toContain("DTEND:20270501T181500Z");
    expect(file).toContain("UID:broadcast-match:R2-1@openbrackets.org");
    expect(file).toContain("URL:https://openbrackets.org/tournaments/broadcast#results/R2-1");
    expect(file).toContain("LOCATION:https://twitch.tv/right_cast");
    expect(exportTournamentMarkdown(record(updated))).toContain("https://twitch.tv/right_cast");
    expect(planBroadcasts(updated, config).rows).toHaveLength(0);
  });

  it("respects manual times, byes, a multi-day limit and existing streams", () => {
    const event = input(7);
    const matches = event.bracket[0].matches;
    matches[1].scheduledAt = "2027-05-01T10:00:00Z";
    matches[2].streamUrl = "https://example.org/cast";
    const planned = planBroadcasts(event, { ...config, daily: 1 });
    expect(planned.rows).toHaveLength(5);
    expect(planned.warnings.join(" ")).toContain("outside");
    expect(planned.problems).toEqual([]);
    expect(planned.rows.some((s) => s.title.includes("BYE"))).toBe(false);
    expect(planned.rows[0].streamChannel).toBe(matches[2].streamUrl);
    expect(planned.rows.at(-1)?.startsAt).toBe("2027-05-03T15:00:00Z");
    expect(planned.changes.bracket![0].matches[1]).toEqual(matches[1]);
    expect(event.bracket[0].matches[2].scheduledAt).toBeUndefined();
  });

  it("checks stream assignments, overlapping channels, time ranges and dependencies", () => {
    const event = input();
    const options = [
      { channels: "same,https://www.twitch.tv/same" },
      { channels: "bad?channel,ok" },
      { minutes: 0 },
      { parallel: 0 },
      { pause: -5 },
      { daily: 0 },
      { first: "2027-02-31T12:00:00Z" },
      { minutes: 1440, pause: 15, daily: 1, parallel: 1, channels: "" },
    ];
    for (const patch of options)
      expect(
        planBroadcasts(event, { ...config, ...patch }).problems.length,
        JSON.stringify(patch),
      ).toBeGreaterThan(0);
    event.bracket[1].matches[0].scheduledAt = "2027-05-01T16:00:00Z";
    expect(planBroadcasts(event, config).problems.join(" ")).toContain("finish before");
    event.bracket[0].matches[1].streamUrl = "https://twitch.tv/left_cast";
    expect(planBroadcasts(event, config).problems.join(" ")).toContain("same stream");
    expect(channelLink("javascript:alert(0)")).toBeUndefined();
    expect(channelLink("https://user:pass@example.org/channel")).toBeUndefined();
  });

  it("shifts pending starts only and never moves a result, a live game or an unrelated manual block", () => {
    const event = input();
    const next = { ...event, ...planBroadcasts(event, config).changes };
    next.bracket[0].matches[0].status = "live";
    next.bracket[0].matches[1].status = "completed";
    next.schedule = [{ id: "s", title: "Opening show", startsAt: config.first, dayLabel: "Saturday" }];
    const after = moveBroadcasts(next, config.first, 30);
    expect(after.rows.map((r) => r.matchId)).toEqual(["R2-1"]);
    expect(after.rows[0].startsAt).toBe("2027-05-01T17:15:00Z");
    expect(after.changes.schedule).toBeUndefined();
    expect(after.changes.bracket![0]).toEqual(next.bracket[0]);
    const both = moveBroadcasts(next, config.first, 1440, true);
    expect(both.warnings.join(" ")).toContain("custom day label");
    expect(both.changes.schedule![0].dayLabel).toBe("Saturday");
    expect(moveBroadcasts(next, config.first, -90).problems.join(" ")).toContain("finish before");
    expect(moveBroadcasts(next, config.first, 0).problems.length).toBe(1);
  });

  it("handles leagues without double-booking a player", () => {
    const event = input(6);
    event.bracket = league(event.participants, defaults);
    const planned = planBroadcasts(event, { ...config, parallel: 3, channels: "" });
    expect(planned.problems).toEqual([]);
    expect(planned.rows).toHaveLength(15);
    const start = planned.rows[0].startsAt;
    expect(planned.rows.filter((r) => r.startsAt === start)).toHaveLength(3);
    const moved = { ...event, ...planned.changes };
    expect(moveBroadcasts(moved, start, -105, false, "1").problems.join(" ")).toContain("same entrant");
  });

  it("rejects an invalid broadcast date but preserves legacy bracket-only times", () => {
    const event = input();
    const game = event.bracket[0].matches[0];
    game.scheduledAt = "2027-02-31T12:00:00Z";
    expect(tournamentInputSchema.safeParse(event).success).toBe(true);
    game.broadcastMinutes = 30;
    expect(tournamentInputSchema.safeParse(event).success).toBe(false);
    expect(matchBroadcasts(event)).toEqual([]);
  });
});

describe("paste schedule", () => {
  it("parses CSV quotes, reordered spreadsheet columns, offsets and duplicate rows", () => {
    const event = input();
    const rows = pastedSchedule(
      event,
      [
        "Start,Title,Channel,End,Best of,Stage",
        '2027-05-01 15:00+02:00,"Day 1, Opening",@DayCast,16:30,Bo3,Pool A',
        '2027-05-01T13:00Z,"Day 1, Opening",daycast,14:30,Bo3,Pool A',
      ].join("\n"),
    );
    expect(rows.problems).toEqual([]);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({
      title: "Day 1, Opening",
      startsAt: "2027-05-01T13:00:00Z",
      endsAt: "2027-05-01T14:30:00Z",
      stage: "Pool A",
      bestOf: "Bo3",
      streamChannel: "DayCast",
    });
    const schedule = addBlocks(event, rows.rows);
    expect(schedule[0].id).not.toEqual(rows.rows[0].id);
    const again = pastedSchedule(
      { ...event, schedule },
      "Day 1, Opening\t2027-05-01 13:00\t14:30\tPool A\tBo3\tDayCast",
    );
    expect(again.rows).toHaveLength(0);
    expect(again.warnings.join(" ")).toContain("duplicate");
  });
  it("flags bad input, implicit overnight events and dates outside the tournament", () => {
    const event = input();
    for (const text of [
      "t,2027-02-31 16:00",
      "t,2027-05-01 23:30,00:30",
      "name",
      "t,2027-05-01T18:00Z,,,,javascript:test",
      "Start,Title,Invalid\n2027-05-01 10:00,First,a",
    ]) {
      expect(pastedSchedule(event, text).problems.length).toBeGreaterThan(0);
    }
    const result = pastedSchedule(event, "Late,2027-05-04 23:30,2027-05-05 00:30");
    expect(result.problems).toEqual([]);
    expect(result.warnings[0]).toContain("outside");
    expect(
      pastedSchedule(event, "a,2027-05-01 18:00,,,,alpha\nb,2027-05-01 18:00,,,,ALPHA").warnings.join(" "),
    ).toContain("same stream");
    expect(event.schedule).toEqual([]);
  });
});
