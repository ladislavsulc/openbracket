import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import type { TournamentRecord } from "@/lib/types";
import { localIndex } from "./local";
import { fixtureFollowed, fixtureLive, scheduledFixtures, scheduleCalendar, timeInZone } from "./fixtures";
import { asNative } from "./calendar";
import { eventFixtures } from "./fixture-index";

const event = () =>
  structuredClone(SEED_TOURNAMENTS.find((t) => t.slug === "king-of-europe-2027")!) as TournamentRecord;
const all = (t: TournamentRecord) =>
  scheduledFixtures(localIndex([t])).filter((row) => row.tournament.slug === t.slug);

describe("published match times", () => {
  it("keeps all simultaneous draw matches, consolidates their coverage and retains unrelated broadcasts", () => {
    const t = event();
    const rows = all(t);
    expect(rows).toHaveLength(15);
    expect(rows.filter((f) => f.startsAt === "2027-01-08T12:00:00.000Z")).toHaveLength(2);
    expect(rows.find((f) => f.title === "DauT vs Hera")).toMatchObject({
      matchId: "R16-8",
      channel: "https://twitch.tv/twestaoe",
      players: [1, 28],
      href: "/tournaments/king-of-europe-2027#results/R16-8",
    });
    t.schedule.push({ ...t.schedule[0], id: "preview", title: "Interviews", streamChannel: "@otherfeed" });
    expect(all(t)).toHaveLength(16);
    expect(all(t).find((f) => f.id === "slot:preview")).toMatchObject({
      title: "Interviews",
      channel: "https://twitch.tv/otherfeed",
    });
  });
  it("omits byes, missing or ambiguous times and cancellations, and respects explicit offsets", () => {
    const t = event();
    t.bracket = [];
    t.schedule = ["2027-01-10T10:00:00-03:00", "2027-01-10T12:00", "2027-02-31T12:00:00Z", "not a date"].map(
      (startsAt, i) => ({ ...t.schedule[0], id: "s" + i, startsAt, streamChannel: "javascript:foo" }),
    );
    expect(eventFixtures(t, asNative(t))).toMatchObject([
      { startsAt: "2027-01-10T13:00:00.000Z", channel: undefined },
    ]);
    t.status = "cancelled";
    expect(all(t)).toEqual([]);
    const draw = event();
    draw.schedule = [];
    draw.bracket[0].matches[0].entrantA.label = "BYE";
    draw.bracket[0].matches[1].scheduledAt = undefined;
    expect(all(draw)).toHaveLength(13);
    expect(scheduledFixtures().every((f) => !!f.startsAt && !f.startsAt.includes("T00:00:00"))).toBe(true);
  });
  it("uses scorer status for live matches even with no timetable, withholding old and completed signals", () => {
    const t = event();
    t.status = "live";
    t.updatedAt = "2027-01-08T12:12:00Z";
    const now = Date.parse(t.updatedAt);
    const m = t.bracket[0].matches[0];
    expect(all(t).some((row) => fixtureLive(row, now))).toBe(false);
    m.scheduledAt = undefined;
    m.status = "live";
    const item = all(t).find((f) => f.matchId === m.id)!;
    expect(fixtureLive(item, now)).toBe(true);
    expect(fixtureLive(item, now + 86400000)).toBe(false);
    expect(scheduleCalendar([item])).not.toContain("BEGIN:VEVENT");
    t.status = "completed";
    expect(all(t).some((row) => fixtureLive(row, now))).toBe(false);
  });
  it("limits player follows to their own matches and never follows an event-only namesake", () => {
    const t = event();
    const byPerson = (id: number) =>
      all(t).filter((row) => fixtureFollowed(row, new Set(["player:" + id]), new Set()));
    expect(byPerson(28).map((row) => row.title)).toEqual(["DauT vs Hera"]);
    expect(all(t).filter((row) => fixtureFollowed(row, new Set(["event:" + t.slug]), new Set()))).toHaveLength(
      15,
    );
    const entrant = t.participants.find((p) => p.name === "Hera")!;
    entrant.eventOnly = true;
    delete entrant.profileUrl;
    expect(byPerson(28)).toHaveLength(0);
    t.teamSize = 2;
    entrant.members = [
      { name: "Hera", role: "captain" },
      { name: "A", role: "player", eventOnly: true },
    ];
    expect(byPerson(28)).toHaveLength(1);
  });
  it("regroups days in the selected zone including daylight saving transitions", () => {
    const prague = timeInZone("Europe/Prague");
    expect(prague("2027-03-28T00:30:00Z")).toEqual({ day: "2027-03-28", time: "01:30" });
    expect(prague("2027-03-28T01:30:00Z")).toEqual({ day: "2027-03-28", time: "03:30" });
    expect(prague("2027-07-14T22:04:00Z")).toEqual({ day: "2027-07-15", time: "00:04" });
    expect(timeInZone("America/Los_Angeles")("2027-01-01T04:30:00Z")).toEqual({
      day: "2026-12-31",
      time: "20:30",
    });
  });
  it("shares the organizer calendar UID, exports UTC times and no pairing spoilers when hidden", () => {
    const t = event();
    const m = t.bracket[0].matches[0];
    m.broadcastMinutes = 75;
    const item = all(t).find((f) => f.matchId === m.id)!;
    const file = scheduleCalendar([item], false).replaceAll("\r\n ", "");
    expect(file).toContain("UID:" + t.slug + "-match:" + m.id + "@openbrackets.org");
    expect(file).toContain("DTSTART:20270108T153000Z");
    expect(file).toContain("DTEND:20270108T164500Z");
    expect(file).toContain("URL:https://openbrackets.org/tournaments/" + t.slug + "#results/" + m.id);
    expect(file).toContain("Liereyy vs Nicov");
    const hidden = scheduleCalendar([item], true);
    expect(hidden).toContain("SUMMARY:King of Europe 2027");
    expect(hidden).not.toMatch(/Liereyy|Nicov|twitch\.tv/);
  });
});
