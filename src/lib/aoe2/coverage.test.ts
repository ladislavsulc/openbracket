import { describe, expect, it } from "vitest";
import { deCoverage, compareHosted, ageDays, competitionCoverage, reviewReason } from "./coverage";
import { byPlayer, type Competition } from "./catalog";

const entry: Competition = {
  id: 1,
  name: "Open",
  start: "2026-10-10",
  end: "2026-10-15",
  state: "incomplete",
  path: "/tournament/1/Open",
  recorded: 2,
  series: 2,
  roster: [2, 3],
  checked: "2026-10-12",
  resultsChecked: "2026-10-12",
};

describe("editorial review queue", () => {
  it("uses UTC days and distinguishes absent dates from today", () => {
    expect(ageDays("2026-01-01", "2025-12-31T23:59:59Z")).toBe(1);
    expect(ageDays("2026-01-01", null)).toBe(Infinity);
    expect(ageDays("2026-01-01", "not a date")).toBe(Infinity);
    expect(reviewReason(entry, "2026-10-12")).toBeNull();
    expect(reviewReason(entry, "2026-10-13")).toBe("Daily check due");
    expect(reviewReason(entry, "2026-10-16")).toBe("Recheck after final");
    expect(reviewReason({ ...entry, resultsChecked: entry.end }, "2026-12-01")).toBe("Recheck after final");
    expect(reviewReason({ ...entry, resultsChecked: "2026-10-16" }, "2026-12-01")).toBeNull();
    expect(reviewReason({ ...entry, resultsChecked: "2026-10-16" }, "2027-03-01")).toBe("Archive check due");
  });
  it("preserves empty score tables without fabricating a missing result", () => {
    const empty = { ...entry, id: 2, roster: [3, 4], recorded: 0, series: 0 };
    const stats = competitionCoverage([entry, empty], "2026-10-12");
    expect(stats).toMatchObject({
      rosterPlayers: 3,
      total: 2,
      tables: 2,
      empty: 1,
      scored: 1,
      partial: 2,
      review: [],
    });
    expect(competitionCoverage([{ ...entry, outcomes: 1 }, empty], "2026-10-12")).toMatchObject({
      pairings: 2,
      total: 1,
      scored: 1,
    });
    expect(reviewReason({ ...empty, series: 1 }, "2026-10-12")).toBe("Series count changed");
    expect(reviewReason({ ...empty, resultsChecked: undefined }, "2026-10-12")).toBe("Results unchecked");
    expect(reviewReason({ ...empty, checked: null }, "2026-10-12")).toBe("Roster missing");
  });
  it("compares linked pages and all completed scores without matching events by title", () => {
    const event = {
      slug: "open",
      href: "/tournaments/open",
      name: entry.name,
      start: entry.start,
      end: entry.end,
      entrants: [],
      participants: 4,
      series: null,
      prize: 5000,
    };
    const endpoint = { event: event.href, a: 1, b: 2, round: "Final", scoreA: 3, scoreB: 1 };
    const local = { events: [{ ...event, eloId: entry.id }], matches: [endpoint], other: [] };
    const [row] = compareHosted(local, [entry], []);
    expect(row).toMatchObject({ hosted: 1, reported: 2, scoreGap: true, datesOrPrize: false, different: true });
    const details = [{ ...entry, prize: 4500, recorded: 1 }];
    expect(compareHosted(local, details, [])[0]).toMatchObject({
      scoreGap: false,
      datesOrPrize: true,
      different: true,
    });
    expect(compareHosted({ ...local, events: [event] }, [entry], [])).toEqual([]);
    expect(compareHosted({ ...local, events: [{ ...event, eloId: entry.id, size: 2 }] }, [entry], [])).toEqual(
      [],
    );
    const other = { ...endpoint, left: { name: "One", href: "/" }, right: { name: "Two", href: "/" } };
    expect(compareHosted({ ...local, other: [other] }, [entry], [])[0]).toMatchObject({
      hosted: 2,
      scoreGap: false,
    });
    expect(compareHosted(local, [{ ...entry, recorded: undefined }], [])[0]).toMatchObject({
      reported: null,
      scoreGap: false,
    });
    const notice = {
      ...event,
      source: "https://example.org",
      sourceName: "Organizer",
      kind: "official" as const,
      checked: "2026-10-10",
      end: "2026-10",
      native: event.slug,
    };
    expect(compareHosted({ ...local, events: [event] }, [entry], [notice])[0]).toMatchObject({
      datesOrPrize: false,
    });
  });
  it("does not request future results", () => {
    expect(
      reviewReason(
        { ...entry, resultsChecked: undefined, recorded: undefined, checked: "2026-09-10" },
        "2026-09-10",
      ),
    ).toBeNull();
  });
});

it("matches DE identities, dates and score checks independently of equal counts and placeholders", () => {
  const results = [
    entry,
    { ...entry, id: 2, start: "2019-11-13", roster: [28] },
    { ...entry, id: 3, start: "2028-01-02", roster: [28] },
    { ...entry, id: 4, roster: [28], placement: "standings", recorded: 0 },
    { ...entry, id: 5, roster: [], emptyRecord: { checked: "2026-10-12" }, recorded: 0 },
  ];
  const people = [2, 28].map((id) => ({ ...byPlayer.get(id)!, lastPlayed: "2026-10-11" }));
  const stats = deCoverage(results, people, "2026-10-14");
  expect(stats).toMatchObject({
    entries: 3,
    checked: 3,
    visible: 2,
    scored: 1,
    people: 2,
    matched: 1,
    missing: [28],
  });
  expect(stats.standings).toHaveLength(1);
  expect(stats.blanks).toHaveLength(1);
  expect(reviewReason({ ...entry, pendingDates: 1 }, "2026-10-12")).toBe("Series date outside event window");
});
