import { describe, expect, it } from "vitest";
import { events, byEvent } from "./catalog";
import { byListing, gameCalendar } from "./listings";
import { seriesByEvent, seriesBySlug, tournamentSeries } from "./tournament-series";
import { appearancesInFinals, editions, playerAppearance } from "./editions.server";
import { followedEvents, readPreferences, seriesKey } from "./follow";
import { readLocalArchive } from "./results.server";
import { bySeason, rivals, ratingSeries, ratingScale } from "./career";
import { seriesTotals } from "./series";
import { finalStage } from "./timeline";
import { searchCatalog } from "./client";

const { playerMatches } = readLocalArchive();

describe("Tournament series", () => {
  it("only links real event IDs with one parent and canonical search results", () => {
    const ids = tournamentSeries.flatMap((s) => [...s.main, ...(s.other ?? [])]);
    expect(ids.filter((id) => !byEvent.has(id))).toEqual([]);
    expect(seriesByEvent.size).toBe(ids.length);
    expect(seriesBySlug.size).toBe(tournamentSeries.length);
    for (const { notices, slug } of tournamentSeries) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
      expect(notices?.filter((name) => !byListing.has(name)) ?? []).toEqual([]);
    }
    const catalog = { asOf: "2026-12-01", players: [], events, civs: [], tournamentSeries };
    expect(searchCatalog(catalog, "RBW")[0].label).toBe("Red Bull Wololo");
    expect(searchCatalog(catalog, "T90 Titans League")[0].hint).toBe("Tournament series");
  });

  it("separates qualifiers, side events and disputed placings", () => {
    const s = seriesBySlug.get("the-garrison")!;
    const { main, related, winners } = editions(s);
    expect(main.map((e) => e.id)).toEqual([915, 798]);
    expect(related.map((e) => e.id)).toContain(799);
    expect(winners.has(28)).toBe(true);
    const example = { ...main[0], podium: [28, 936] };
    expect(
      appearancesInFinals(28, [example, { ...example, id: 799 }, { ...example, placement: "conflict" }]),
    ).toHaveLength(1);
    expect(appearancesInFinals(936, [example])[0].won).toBe(false);
    expect(appearancesInFinals(11, [{ ...example, podium: [28, 936, 11] }])).toEqual([]);
    expect(playerAppearance({ ...example, podium: [28, 936, 11] }, 11)).toMatchObject({
      scope: "main",
      place: 3,
    });
    expect(playerAppearance({ ...example, id: 799 }, 28)).toMatchObject({ scope: "other", place: 1 });
    expect(playerAppearance({ ...example, placement: "conflict" }, 28)).toMatchObject({ underReview: true });
    expect(playerAppearance({ ...example, placement: "conflict" }, 28).place).toBeUndefined();
    expect(playerAppearance({ ...example, placement: "team" }, 28).place).toBeUndefined();
    expect(finalStage("Playoffs | Grand Final")).toBe(true);
    expect(finalStage("Top 32 | Final")).toBe(true);
    expect(finalStage("Bracket A | Final")).toBe(false);
  });

  it("a series follow includes linked dates and qualifiers once", () => {
    const key = seriesKey("t90-titans-league");
    const data = readPreferences(JSON.stringify({ version: 1, follows: [key, "elo:918"], hideScores: true }));
    const list = followedEvents(gameCalendar(events, []), new Set(data.follows), new Set());
    expect(list.filter((row) => row.eloId === 918)).toHaveLength(1);
    expect(list.find((row) => row.listing === "t90s-titans-league-season-6")).toBeTruthy();
    expect(list.find((row) => row.eloId === 846)).toBeTruthy();
    expect(list.find((row) => row.eloId === 915)).toBeFalsy();
  });
});

describe("Player career summaries", () => {
  it("reconciles all recorded wins, losses and games across seasons and opponents", () => {
    const id = 28;
    const matches = playerMatches(id);
    const totals = seriesTotals(matches, id);
    for (const slices of [bySeason(matches, id), rivals(matches, id)]) {
      expect(slices.reduce((sum, row) => sum + row.count, 0)).toBe(matches.length);
      for (const field of ["wins", "losses", "unresolved", "gamesWon", "gamesLost", "decisions"] as const) {
        expect(slices.reduce((sum, row) => sum + row[field], 0)).toBe(totals[field]);
      }
    }
    expect(bySeason(matches, id).map((row) => row.year)).toContain("2026");
    expect(rivals(matches, id).some((r) => r.id === 936 && r.count >= 2)).toBe(true);
    expect(seriesTotals(matches, -1234).unresolved).toBe(0);
  });
});
describe("Tournament Elo history", () => {
  it("uses the signed change on each side and never assigns a ranking to community scores", () => {
    const match = playerMatches(28).find((m) => m.eventId === 915 && m.stage === "Grand Final")!;
    expect(ratingSeries([match], 28)[0]).toMatchObject({
      after: 2583,
      before: 2588,
      delta: -5,
      won: true,
      opponent: "Sebastian",
    });
    expect(ratingSeries([match], 936)[0]).toMatchObject({
      after: 2531,
      before: 2526,
      delta: 5,
      won: false,
      opponent: "Hera",
    });
    expect(ratingSeries([match], 1)).toEqual([]);
    expect(
      ratingSeries(
        [
          { ...match, origin: "community" },
          { ...match, date: null },
          { ...match, decision: "admin" },
          { ...match, left: { ...match.left, change: null } },
        ],
        28,
      ),
    ).toEqual([]);
  });
  it("keeps the path finite for flat ratings and orders dated sets in both directions", () => {
    const records = ratingSeries(playerMatches(28), 28);
    expect(records.length).toBeGreaterThan(100);
    expect(records.every((p, i) => !i || p.day >= records[i - 1].day)).toBe(true);
    const scale = ratingScale(records)!;
    expect(scale.points.length).toBe(records.length);
    expect(scale.points[0].x).toBe(0);
    expect(scale.points.at(-1)?.x).toBe(100);
    expect(records[scale.high].after).toBe(Math.max(...records.map((p) => p.after)));
    expect(scale.points.every((p) => p.y >= 0 && p.y <= 100)).toBe(true);
    expect(ratingScale([records[0]])!.points[0].x).toBe(50);
    expect(ratingScale([records[0], records[0]])!.line).not.toMatch(/NaN|Infinity/);
    expect(ratingScale([])).toBeNull();
  });
});
