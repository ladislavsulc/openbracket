import { describe, expect, it } from "vitest";
import { describeSeries, type SeriesRow, type TournamentResults } from "./series";
import { readScoreUpdates, refreshArchive, refreshMatches, type ActiveSource } from "./live-scores";

const previous = "2026-11-29T11:00:00.000Z";
const checked = "2026-11-29T12:15:00.000Z";
const now = Date.parse(checked);
const source: ActiveSource = {
  id: 25,
  name: "Open",
  checked: previous,
  count: 2,
  end: "2026-12-12",
  people: [
    { id: 1, name: "A" },
    { id: 2, name: "B" },
    { id: 3, name: "C" },
  ],
};
const row: SeriesRow = ["2026-11-29", "Round 1", 3, 1, 2, 2, 1, 1, 1970, 2010, 5, -5, null];
const another: SeriesRow = ["2026-11-29", "Round 2", 3, 3, 1, 2, 0, 3, 1970, 1975, 2, -2, null];
const edit: SeriesRow = ["2026-11-29", "Round 2", 3, 2, 1, 0, 2, 1, 2010, 1970, -5, 5, null];
const live = { id: 25, checked, rows: [another, row, edit] };
const table = { id: 25, checked: previous, rows: [row, row], prize: 1200, podium: [], games: 6 };
const base: TournamentResults = { weeklyChecked: null, weekly: [], events: [table] };
const people = new Map(source.people.map((p) => [p.id, p]));
const original = table.rows.map((r) => describeSeries(r, source, people, 1));

describe("active tournament updates", () => {
  it("accepts a newer complete table without changing stored scores, placements or prizes", () => {
    expect(readScoreUpdates([live], now)).toEqual([live]);
    const next = refreshArchive(base, [live]);
    expect(next.events[0]).toMatchObject({ checked, prize: 1200, games: 7, rows: live.rows, podium: [] });
    expect(table.rows).toHaveLength(2);
    const changed = refreshMatches(original, [source], [live], 1);
    expect(changed.checked).toBe(checked);
    expect(changed.matches.map((m) => m.left.id)).toEqual([1, 1, 1]);
    expect(changed.matches.map((m) => m.right.id)).toEqual([3, 2, 2]);
    expect(refreshMatches(original, [source], [live]).matches[0].left.name).toBe("C");
  });

  it("will not replace a decided rematch with an unscored row on a results page or profile", () => {
    const blank: SeriesRow = [null, "Round 3", 3, 2, 1, 0, 0, null, null, null, null, null, null];
    const loss = { ...live, rows: [row, blank, another] };
    expect(refreshArchive(base, [loss])).toBe(base);
    expect(refreshMatches(original, [source], [loss], 1).matches).toBe(original);
    const held: ActiveSource = {
      ...source,
      slots: [
        [1, 2, 1],
        [1, 2, 1],
      ],
    };
    expect(refreshMatches([original[0]], [held], [loss], 1).checked).toBe("");
    expect(refreshMatches([original[0]], [held], [live], 1).checked).toBe(checked);
  });

  it("preserves repeated meetings and all entries on partial, stale or unrecognized data", () => {
    for (const update of [
      { ...live, rows: [another, row] },
      { ...live, rows: [row] },
      { ...live, checked: previous },
      { ...live, id: 26 },
    ]) {
      expect(refreshArchive(base, [update])).toBe(base);
      expect(refreshMatches(original, [source], [update]).matches).toBe(original);
    }
    const strangers = { ...source, people: source.people.slice(0, 2) };
    expect(refreshMatches(original, [strangers], [live]).matches).toBe(original);
    const withSeeded = { ...live, people: [[3, "C"]] as [number, string][] };
    expect(readScoreUpdates([withSeeded], now)).toEqual([withSeeded]);
    expect(refreshMatches(original, [strangers], [withSeeded]).matches[0].left.name).toBe("C");
    for (const invalid of [
      "bad",
      null,
      {},
      [live, live],
      [{ ...live, checked: "2034-01-01" }],
      [{ ...live, rows: [[1]] }],
      [{ ...live, rows: [[...row.slice(0, 7), 999, ...row.slice(8)]] }],
      [{ ...live, rows: [[row[0], "<b>Final</b>", ...row.slice(2)]] }],
      [{ ...live, people: [[3, "<b>C</b>"]] }],
      [{ ...live, people: [[0, "C"]] }],
      [{ ...live, people: [[3, ""]] }],
    ]) {
      expect(readScoreUpdates(invalid, now)).toEqual([]);
    }
  });
});
