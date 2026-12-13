import { describe, expect, it } from "vitest";
import { patch, civs } from "./catalog";
import { releases, releasesAbout, newsChecked, latestRelease } from "./news";
import { searchCatalog } from "./client";

describe("official patch index", () => {
  it("uses publisher metadata, unique identifiers and known civilizations", () => {
    expect(releases.length).toBeGreaterThan(60);
    expect(new Set(releases.map((row) => row.version)).size).toBe(releases.length);
    const names = new Set(civs.map((c) => c.name));
    for (const [index, row] of releases.entries()) {
      expect(row.url).toMatch(/^https:\/\/www\.ageofempires\.com\/news\/[a-zA-Z0-9_-]+\/$/);
      expect(row.date <= (releases[index - 1]?.date ?? newsChecked)).toBe(true);
      expect(row.civilizations.every((name) => names.has(name))).toBe(true);
    }
    expect(releases.some((item) => item.version === String(patch))).toBe(true);
    expect(Number(latestRelease.version)).toBeGreaterThanOrEqual(Number(patch));
    expect(releasesAbout("Mapuche").some((row) => row.version === "188329")).toBe(true);
  });
  it("finds builds in the global search without looking up article content", () => {
    const list = searchCatalog(
      { asOf: newsChecked, releases, events: [], players: [], civs: [] },
      "patch 188329",
    );
    expect(list[0]?.href).toBe("/games/aoe2/updates?q=188329");
  });
});
