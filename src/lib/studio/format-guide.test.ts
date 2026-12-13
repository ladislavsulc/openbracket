import { describe, expect, it } from "vitest";
import { formatEstimate, groupPlaces, recommendedGroups, swissPlaces, type Estimate } from "./format-guide";
import type { TournamentFormat } from "../types";

const result = (type: TournamentFormat, n: number, parallel = 2) =>
  formatEstimate(type, n, parallel, 90) as Estimate;
describe("time and draw estimates", () => {
  it("counts played series, including two lives with an unreset final", () => {
    for (const n of [4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 31, 32, 33, 45, 63, 64]) {
      expect(result("single-elimination", n).matches).toBe(n - 1);
      expect(result("double-elimination", n).matches).toBe(2 * n - 2);
      expect(result("double-elimination", n, 1).minutes).toBe((2 * n - 2) * 90);
    }
    expect(result("single-elimination", 512).matches).toBe(511);
    expect(result("single-elimination", 8)).toMatchObject({ matches: 7, slots: 4, minutes: 360 });
    expect(result("single-elimination", 5)).toMatchObject({ matches: 4, slots: 3 });
  });
  it("includes the exact pool fixtures and knockout places for uneven groups", () => {
    expect(result("groups-playoffs", 16)).toMatchObject({
      matches: 31,
      slots: 16,
      minutes: 1440,
      firstStage: 3,
    });
    expect(result("groups-playoffs", 4)).toMatchObject({ matches: 3, slots: 2 });
    for (const n of [4, 5, 7, 8, 9, 10, 12, 16, 24, 32, 39, 48, 64, 76, 80, 91, 100, 128, 255, 256]) {
      const g = recommendedGroups(n),
        small = Math.floor(n / g),
        extra = n % g;
      const series = (g * small * (small - 1)) / 2 + extra * small + groupPlaces(small) * g - 1;
      expect(result("groups-playoffs", n).matches).toBe(series);
      expect(result("groups-playoffs", n, 1).slots).toBe(series);
    }
  });
  it("allows for byes in league and Swiss rounds and projects a playoff", () => {
    expect(result("round-robin", 5)).toMatchObject({ matches: 10, slots: 5, firstStage: 5 });
    for (const n of [4, 5, 8, 11, 16, 33, 64, 127, 128])
      expect(result("swiss-playoffs", n).matches).toBe(
        Math.floor(n / 2) * Math.ceil(Math.log2(n)) + swissPlaces(n) - 1,
      );
  });
  it("explains unsupported sizes before the host starts a draw", () => {
    for (const [type, n] of [
      ["groups-playoffs", 257],
      ["double-elimination", 3],
      ["single-elimination", 513],
      ["swiss-playoffs", 129],
      ["round-robin", 17],
    ] as const)
      expect(result(type, n)).toMatch(/entrants/);
    expect(result("round-robin", 12, 0)).toMatch(/simultaneous/);
    expect(formatEstimate("round-robin", 12, 1, 1)).toMatch(/minutes/);
  });
});
