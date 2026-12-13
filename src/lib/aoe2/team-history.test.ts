import { describe, expect, it } from "vitest";
import { events, byEvent, byPlayer, teams } from "./catalog";
import { gameCalendar } from "./listings";
import {
  teamEditions,
  teamArchived,
  teamEvents,
  teamResultPath,
  leagueSeries,
  league,
  leagueFinal,
} from "./team-history";
import {
  finishesByClub,
  finishesByMember,
  finishesByNation,
  oldClubs,
  squadMember,
  squadPath,
  teamSearch,
} from "./team-history.server";
import { followsEvent, seriesKey } from "./follow";
import { editions, seriesSummary } from "./editions.server";
import { seriesBySlug, seriesByNotice, tournamentSeries } from "./tournament-series";
import { searchCatalog } from "./client";

describe("team competition history", () => {
  it("allows explicit ranges and substitutes, and links only known identities", () => {
    expect(new Set(teamEvents.map(teamResultPath)).size).toBe(teamEvents.length);
    for (const e of teamEvents) {
      expect(e.source).toMatch(/^https:\/\/www\.esportsearnings\.com\/tournaments\/[0-9]+-/);
      expect(e.start <= e.end && e.end <= e.checked).toBe(true);
      const participants = e.placements.flatMap((row) => row[2]);
      expect(new Set(participants).size).toBe(participants.length);
      expect(e.placements.length).toBeLessThanOrEqual(e.field ?? Infinity);
      e.placements.forEach((row, i) => {
        const [place, team, roster, code] = row;
        const [from, to] = String(place).split("–").map(Number);
        expect(from <= i + 1 && (to ?? from) >= i + 1).toBe(true);
        expect(roster.length).toBeGreaterThanOrEqual(e.size ?? 3);
        if (code)
          expect(finishesByNation.get(code)?.some((f) => f.row[1] === team && f.event === e)).toBe(true);
        for (const member of roster) {
          if (typeof member === "number") {
            expect(byPlayer.has(member)).toBe(true);
            expect(squadMember(member).href).toBe("/games/aoe2/players/" + member);
          } else expect(squadMember(member).href).toBeUndefined();
        }
      });
    }
  });

  it("keeps historical squads distinct from affiliations and includes both divisions in search", async () => {
    expect(squadPath([2, "Team Vitality", [28]])).toBe("/games/aoe2/teams/vitality");
    expect(squadPath([1, "Team Valas", [853]])).toBeUndefined();
    expect(squadPath([1, "China A", [21, 19], "CN"])).toBe("/games/aoe2/countries/cn");
    expect(oldClubs.has("gamerlegion")).toBe(true);
    for (const slug of oldClubs.keys()) {
      expect(teams.has(slug)).toBe(false);
      expect(finishesByClub.get(slug)?.length).toBeGreaterThan(0);
    }
    const { GET } = await import("@/app/api/v1/aoe2/catalog/route");
    expect(searchCatalog(await GET().json(), "GamerLegion")[0]?.href).toBe("/games/aoe2/teams/gamerlegion");
    const divisions = teamEditions.get(league)!;
    expect(divisions.map((d) => d.placements.length)).toEqual([9, 12]);
    expect(teamSearch(divisions[0])).toContain("mryo");
    expect(finishesByMember.get(28)?.find((f) => f.event.slug === "battle-of-africa-3")?.row[1]).toBe(
      "Aftermath",
    );
    const calendar = gameCalendar(events, []);
    const calendarLeague = calendar.find((e) => e.listing === league)!;
    expect(calendarLeague.entrantNames).toContain("DarkSidE L");
    expect(calendarLeague.entrants).toEqual(expect.arrayContaining([28, 32, 55, 1208]));
    const final = calendar.find((e) => e.listing === leagueFinal)!;
    expect(final.entrants).toContain(28);
    expect(final.entrants).not.toContain(32);
    expect(leagueSeries.filter((g) => g[2] === 0)).toHaveLength(5);
    expect(leagueSeries.filter((g) => g[2] === 1)).toHaveLength(4);
  });

  it("keeps team-only editions and independent 1v1 contests in the appropriate families", () => {
    const calendar = gameCalendar(events, []);
    const attached = tournamentSeries.flatMap((s) => [...(s.teamMains ?? []), ...(s.teamOther ?? [])]);
    expect(new Set(attached).size).toBe(attached.length);
    for (const slug of attached) {
      expect(teamEditions.get(slug)).toHaveLength(1);
      const group = seriesByNotice.get(slug)!;
      expect(group).toBeTruthy();
      const entry = calendar.find((e) => e.listing === slug)!;
      expect(entry).toBeDefined();
      expect(followsEvent(entry, new Set([seriesKey(group.slug)]))).toBe(true);
      expect(seriesSummary(group).latest).toMatch(/^\d{4}-/);
    }
    const games = editions(seriesBySlug.get("aoelympics")!);
    expect(games.winners.size).toBe(0);
    expect(games.related).toHaveLength(26);
    expect(games.teamMains[0].placements[0][1]).toBe("Brazil");
    expect(finishesByMember.get(1703)?.some((e) => e.event.slug === "the-transatlantic-cup")).toBe(true);
    expect(finishesByMember.get(1031)?.some((e) => e.event.slug === "the-transatlantic-cup")).toBeFalsy();
    expect(seriesSummary(seriesBySlug.get("battle-of-africa")!)).toMatchObject({
      main: 3,
      other: 1,
      solo: false,
    });
  });
  it("counts regional stages once and preserves separate squads from a single club", () => {
    expect(editions(seriesBySlug.get("ecl")!).teamOther).toHaveLength(10);
    expect(seriesSummary(seriesBySlug.get("world-clan-league")!)).toMatchObject({
      main: 7,
      lineups: 28,
      solo: false,
    });
    expect(editions(seriesBySlug.get("world-clan-league")!).winners.size).toBe(0);
    const tyrant = finishesByClub.get("tyrant")!.filter((f) => f.event.archive === 103);
    expect(tyrant.map((f) => f.row[1]).sort()).toEqual(["TyRanT Legends", "TyRanT Warlords"]);
    for (const { row } of tyrant) expect(squadPath(row)).toBe("/games/aoe2/teams/tyrant");
  });
  it("merges mixed events without assigning individual titles to their 1v1 entrants", () => {
    const calendar = gameCalendar(events, []);
    for (const [id, event] of teamArchived) {
      const row = calendar.filter((e) => e.eloId === id);
      expect(row).toHaveLength(1);
      expect(row[0]).toMatchObject({ listing: event.slug, kind: "team", name: event.name, prize: event.prize });
      expect(byEvent.get(id)?.podium ?? []).toEqual([]);
      for (const player of event.placements.flatMap((p) => p[2]))
        if (typeof player === "number") expect(row[0].entrants).toContain(player);
    }
    expect(editions(seriesBySlug.get("world-desert-championship")!).winners.size).toBe(0);
    expect(calendar.find((e) => e.eloId === 743)?.entrantNames).toContain("France");
    expect(calendar.find((e) => e.eloId === 743)?.participants).toBe(0);
  });
});
