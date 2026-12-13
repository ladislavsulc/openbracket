import { describe, it, expect } from "vitest";
import { deLaunch, eventPeriod, inEra, seriesPeriod, playersInEra } from "./eras";

describe("DE date filters", () => {
  it("uses the publisher's UTC launch day and retains multi-year searches", () => {
    const archived = { start: "2019-11-13", end: "2020-03-04" };
    expect(eventPeriod("2019", archived)).toBe(true);
    expect(eventPeriod("2020", archived)).toBe(true);
    expect(eventPeriod("2021", archived)).toBe(false);
    expect(eventPeriod("classic", archived)).toBe(true);
    expect(eventPeriod("de", archived)).toBe(false);
    expect(eventPeriod("de", { ...archived, start: deLaunch })).toBe(true);
    expect(inEra("classic", deLaunch)).toBe(false);
  });

  it("keeps an ambiguous 2019 series in its season, without assigning an era", () => {
    const match = { date: null, season: "2019" };
    expect(seriesPeriod("2019", match)).toBe(true);
    for (const period of ["classic", "de"]) expect(seriesPeriod(period, match)).toBe(false);
    expect(seriesPeriod("de", { date: deLaunch })).toBe(true);
    expect(seriesPeriod("classic", { date: null, season: "2002" })).toBe(true);
    expect(seriesPeriod("de", { date: null, season: "2026" })).toBe(true);
    expect(seriesPeriod("de", { date: null })).toBe(false);
  });

  it("keeps players who competed in both eras visible in each", () => {
    const history = [
      { start: "2019-01-03", entrants: [11, 12] },
      { start: "2026-04-04", entrants: [12, 13, 13] },
    ];
    expect([...playersInEra("classic", history)]).toEqual([11, 12]);
    expect([...playersInEra("de", history)]).toEqual([12, 13]);
  });
});
