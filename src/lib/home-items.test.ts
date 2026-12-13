import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { asNative } from "./aoe2/calendar";
import { calendarCount, calendarKeys, gameCalendar } from "./aoe2/listings";
import { events } from "./aoe2/catalog";
import { homeItems } from "./home-items";
import { emptySetup, quickDraft } from "./studio/quick-start";
import type { TournamentRecord } from "./types";

describe("homepage data", () => {
  it("preserves event identity and calendar counts with only the fields needed for matching", () => {
    const source = SEED_TOURNAMENTS.map((t, i) => ({
      ...t,
      id: String(i),
      updatedAt: "2026-12-13T04:30:00Z",
    })) as TournamentRecord[];
    const subset = source.filter((t) => t.game === "aoe2").map(asNative);
    const slim = homeItems(source, "2026-12-13").flatMap((item) => item.calendar ?? []);
    const rows = (list: typeof slim) => gameCalendar(events, list).map((e) => [e.href, e.eloId, e.listing]);
    expect(rows(slim)).toEqual(rows(subset));
    expect(slim.every((e) => !e.entrants.length && !e.entrantNames)).toBe(true);
  });
  it("matches the archive after hosting, verifying or deleting an event without a live catalog", () => {
    const keys = calendarKeys(events);
    expect(keys.every((item) => item.length === 4)).toBe(true);
    expect(JSON.stringify(keys).length).toBeLessThan(JSON.stringify(events).length / 4);
    const [eloId, name, start, end] = keys.find(([id]) => id === 915)!;
    const hosted = {
      slug: "the-garrison-2026",
      href: "/tournaments/the-garrison-2026",
      name,
      start,
      end,
      eloId,
      entrants: [],
      participants: 16,
      series: null,
    };
    const verified = { ...hosted, verified: true };
    const newEvent = {
      ...hosted,
      slug: "open-cup",
      href: "/tournaments/open-cup",
      eloId: undefined,
      name: "Open Cup example",
    };
    const total = gameCalendar(events, []).length;
    expect(calendarCount(keys, [])).toBe(total);
    expect(calendarCount(keys, [hosted])).toBe(total + 1);
    expect(calendarCount(keys, [verified])).toBe(total);
    expect(calendarCount(keys, [verified, newEvent])).toBe(total + 1);
    for (const entry of [
      verified,
      { ...verified, size: 2 },
      { ...verified, eloId: undefined },
      { ...verified, slug: "different-host" },
    ]) {
      expect(calendarCount(keys, [entry])).toBe(gameCalendar(events, [entry]).length);
    }
  });
  it("supports searching every team and member without sending match history or the full roster", () => {
    const roster = Array.from({ length: 256 }, (_, i) =>
      ["Club " + i, "P" + i, "Q" + i, "R" + i, "S" + i].join(","),
    ).join("\n");
    const { draft, errors } = quickDraft(
      {
        ...emptySetup,
        day: "2027-01-30",
        name: "Team invitation",
        host: "River Club",
        team: "4",
        format: "groups-playoffs",
        entries: "roster",
        roster,
      },
      Date.parse("2026-12-13"),
    );
    expect(errors).toEqual({});
    const event = {
      ...draft,
      id: "event",
      updatedAt: "2027-01-30T12:00:00Z",
      status: "live",
    } as TournamentRecord;
    expect(event.bracket.flatMap((r) => r.matches)).toHaveLength(1920);
    const [item] = homeItems([event], "2027-01-30");
    expect(item.tournament.names).toEqual(expect.arrayContaining(["Club 0", "P0", "S255"]));
    expect(item.tournament.hasBracket).toBe(true);
    expect(item.pairing?.kind).toBe("Draw");
    expect(item.tournament).not.toHaveProperty("bracket");
    expect(item.tournament).not.toHaveProperty("participants");
    expect(JSON.stringify(item).length).toBeLessThan(20000);
  });
});
