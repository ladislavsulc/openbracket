import { describe, expect, it } from "vitest";
import { events, players, type Competitor, type Competition } from "./catalog";
import { readLocalArchive } from "./results.server";
import { playerCoverage } from "./player-coverage";
import type { ScoreSheet, SeriesRow } from "./series";

describe("player coverage", () => {
  it("counts blanks, undated decisions and held dates without inventing match results", () => {
    const day = "2026-03-08",
      before = "2026-03-01";
    const people = Array.from(
      { length: 7 },
      (_, i) => ({ id: i + 1, name: "Guest", lastPlayed: i === 6 ? null : day, path: "/guest" }) as Competitor,
    );
    const roster = [1, 2, 3, 4, 5];
    const event = { id: 88, name: "Open", roster, end: day } as Competition;
    const pair = (a: number, b: number, date: string | null, blank = false): SeriesRow => [
      date,
      null,
      null,
      a,
      b,
      blank ? 0 : 1,
      0,
      blank ? null : a,
      null,
      null,
      null,
      null,
      null,
    ];
    const sheet = {
      id: 88,
      rows: [
        pair(1, 2, before),
        pair(1, 3, day, true),
        pair(3, 4, null),
        pair(2, 5, day, true),
        pair(1, 2, day),
      ],
      heldFields: [{ row: 2, date: day }],
    } as ScoreSheet;
    const audit = playerCoverage(people, [event], [sheet]);
    expect(audit).toMatchObject({
      total: 7,
      rostered: 5,
      withResults: 4,
      dated: 2,
      matched: 2,
      counts: { missing: 1, profile: 1, scores: 1, dates: 2, blank: 0, undated: 0 },
    });
    const recent = playerCoverage(
      people,
      [event],
      [{ ...sheet, rows: sheet.rows.slice(0, -1), heldFields: [] }],
    );
    expect(recent.counts).toMatchObject({ blank: 2, undated: 2 });
    expect(recent.issues.find((i) => i.id === 1)).toMatchObject({ result: before, event: { id: 88 } });
  });
  it("checks each player ID once and keeps real evidence for every linked sheet", () => {
    const { archive, playerMatches } = readLocalArchive();
    const audit = playerCoverage(players, events, archive.events);
    expect(audit.counts.missing).toBeLessThanOrEqual(players.length);
    expect(audit.matched + Object.values(audit.counts).reduce((a, b) => a + b, 0)).toBe(players.length);
    expect(new Set(audit.issues.map((p) => p.id)).size).toBe(audit.issues.length);
    const rosters = new Map(events.map((e) => [e.id, new Set(e.roster)]));
    for (const row of audit.issues) {
      expect(row.result).toBe(playerMatches(row.id).find((m) => m.date)?.date);
      if (row.event) expect(rosters.get(row.event.id)?.has(row.id)).toBe(true);
    }
    expect(audit.withResults).toBe(players.filter((p) => playerMatches(p.id).length > 0).length);
  });
});
