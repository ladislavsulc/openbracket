import { describe, it, expect } from "vitest";
import { checkCups, cupsUrl } from "./cups";

const today = "2026-12-13";
const url = (id: number) => cupsUrl + "/rusaoc-cup-" + id + "-" + (id + 7100);
const known = [
  { source: url(196), start: "2026-12-19" },
  { source: url(198), start: "2027-01-16" },
];
const link = (id: number, date: string, style = "cup-title") =>
  `<a href="${new URL(url(id)).pathname}"><span class="${style}">RUSAOC CUP ${id} | Classic</span><div class="date">${date} <span>в</span> 18:10</div></a>`;
describe("registration checks", () => {
  it("uses only the given calendar dates and combines promo and listing links", () => {
    const page = link(196, "19 декабря") + link(196, "19.12.2026", "tourney-name") + link(198, "16.01.2027");
    expect(checkCups(page, known, today)).toEqual([
      { source: url(196), expected: "2026-12-19", dates: ["12-19", "2026-12-19"], reason: null },
      { source: url(198), expected: "2027-01-16", dates: ["2027-01-16"], reason: null },
    ]);
  });
  it("reports new, moved, unclear and missing registrations without treating absence as a cancellation", () => {
    const page = link(196, "18 декабря") + link(200, "30.01.2027");
    expect(checkCups(page, known, today).map((r) => r.reason)).toEqual([
      "different date",
      "not shown",
      "new registration",
    ]);
    expect(checkCups(link(198, "сегодня"), known, "2027-01-10").map((r) => r.reason)).toEqual(["date unclear"]);
    expect(checkCups(link(198, "29.02.2027"), known, "2027-01-10")[0].dates).toEqual([]);
    expect(checkCups(link(198, "16.01.2028"), known, "2027-01-10")[0].reason).toBe("different date");
  });
  it("never follows arbitrary links and detects unrelated or damaged data", () => {
    expect(() => checkCups("<p>Login</p>", known, today)).toThrow(/unavailable/);
    const page =
      link(196, "19 декабря").replace("RUSAOC CUP 196", "RUSAOC CUP 175") +
      link(200, "31 декабря").replace('href="/cups', 'href="https://invalid.example/cups');
    expect(checkCups(page, known, today).map((r) => r.reason)).toEqual(["check title", "not shown"]);
  });
});
