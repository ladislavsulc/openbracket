import { describe, expect, it } from "vitest";
import { findLineupNames, lineupNames, lineupLink, suggestLineupProfile } from "./lineup-names";
import { gauntletStages, guestNames, guestStandings } from "./guest-events";
import { searchCatalog } from "./client";
import { byListing, gameCalendar } from "./listings";
import { profileTarget, profileBase } from "../studio/profile-draft";

describe("event-only appearances", () => {
  it("finds event handles without claiming a profile, attachment or Elo rating", () => {
    const entries = findLineupNames("Grubby", "de").filter((e) => e.handle === "Grubby");
    expect(entries).toHaveLength(3);
    expect(new Set(entries.map((e) => e.ref)).size).toBe(3);
    expect(findLineupNames("Grubby", "classic")).toHaveLength(0);
    const profiles = entries.map((e) =>
      profileBase(profileTarget(suggestLineupProfile(e).split("?")[1]), null),
    );
    expect(new Set(profiles.map((v) => v.key)).size).toBe(3);
    profiles.forEach((v, i) => {
      expect(v.original.evidence).toBe(entries[i].source);
      expect(v.original.name).toBe("Grubby");
      expect(v.archived).toBeUndefined();
      expect(v.original.rankedId).toBe("");
      expect(v.original.team).toBe("");
    });
    const data = { asOf: "2026-12-13", players: [], events: [], civs: [] };
    expect(searchCatalog(data, "Grubby").map((r) => r.href)).toEqual([lineupLink("Grubby")]);
    expect(() => profileTarget("?name=Hera&lineup=kings-gauntlet")).toThrow();
    expect(() => profileTarget("?name=Grubby&lineup=kings-gauntlet&elo=28")).toThrow();
  });
  it("links each listed appearance to its exact event and keeps dated stages independent", () => {
    const calendar = gameCalendar([], []);
    for (const [slug] of gauntletStages) {
      expect(byListing.get(slug)?.host).toBe("Hera");
      expect(calendar.filter((e) => e.listing === slug)).toHaveLength(1);
    }
    for (const [slug, rows] of guestNames) {
      const row = calendar.find((e) => e.listing === slug)!;
      expect(row.entrants).toEqual([]);
      expect(row.entrantNames).toEqual(rows);
      expect(new Set(rows).size).toBe(row.participants);
      const data = guestStandings.get(slug)!;
      if (data.final) {
        const { sides, scores } = data.final;
        expect(data.places[0][1]).toBe(sides[scores[0] > scores[1] ? 0 : 1]);
      }
    }
    for (const entry of lineupNames) {
      expect(entry.source).toMatch(/^https:\/\/www\.esportsearnings\.com\/tournaments\//);
      expect(entry.href).toMatch(/^\/games\/aoe2\/tournaments\/.+#(standings|division-[1-9])$/);
    }
  });
});
