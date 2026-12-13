import { describe, expect, it } from "vitest";
import { asOf, byEvent, byPlayer, civs, events, players } from "./catalog";
import { readLocalArchive } from "./results.server";
import { archiveEntry } from "./calendar";
import { hasResult, meetingsFor, seriesTotals, type TournamentResults } from "./series";
import { mergeDirectory, profileHref } from "./directory";
import { aliasesOf, countryOf } from "./identity";
import { entrantIndex, previewRoster } from "../studio/roster";
import { fromArchive } from "../studio/draft";

const { archive, eventMatches, playerMatches, scoreSheets } = readLocalArchive();

describe("published score tables", () => {
  it("only exposes linked series, explicit winners and known finalists", () => {
    expect(archive.events.length).toBe(scoreSheets.size);
    expect(archive.weekly.length).toBeGreaterThan(150);
    expect(
      archive.weekly.every(
        (row) => byPlayer.has(row.id) && row.wins <= row.series && row.eloByWeek.length === 26,
      ),
    ).toBe(true);
    for (const sheet of archive.events) {
      const event = byEvent.get(sheet.id);
      expect(event?.recorded).toBe(sheet.rows.length);
      expect(event?.outcomes).toBe(sheet.rows.filter(hasResult).length);
      expect(event?.resultsChecked).toBe(sheet.checked.slice(0, 10));
      expect(sheet.podium.every((p) => p === null || byPlayer.has(p))).toBe(true);
      expect(
        sheet.rows.every(
          ([, , , a, b, scoreA, scoreB, winner]) =>
            a !== b &&
            byPlayer.has(a) &&
            byPlayer.has(b) &&
            scoreA >= 0 &&
            scoreB >= 0 &&
            (winner === null || winner === a || winner === b),
        ),
      ).toBe(true);
    }
  });

  it("records the Garrison final and keeps both meetings in their real order when sides swap", () => {
    const event = byEvent.get(915)!;
    const matches = eventMatches(event.id);
    expect(matches).toHaveLength(14);
    expect(matches[0]).toMatchObject({
      left: { id: 28, score: 5, change: -5 },
      right: { id: 936, score: 4, change: 5 },
      stage: "Grand Final",
      bestOf: 9,
      winner: 28,
    });
    const data: TournamentResults = { ...archive, events: [scoreSheets.get(event.id)!] };
    const localEvent = { ...archiveEntry(event), href: "/tournaments/garrison" };
    const pair = meetingsFor(byPlayer.get(936)!, byPlayer.get(28)!, [event], data, {
      events: [localEvent],
      matches: [{ event: localEvent.href, a: 28, b: 936, scoreA: 5, scoreB: 4, round: "Final" }],
    });
    expect(pair).toHaveLength(2);
    expect(pair[0].left).toMatchObject({ name: "Sebastian", score: 4 });
    expect(seriesTotals(pair, 936)).toMatchObject({ wins: 0, losses: 2, gamesWon: 5, gamesLost: 8 });
    expect(playerMatches(28).some((m) => m.winner === 28 && m.stage === "Grand Final")).toBe(true);
  });

  it("preserves decisions without counting an unplayed game", () => {
    const match = eventMatches(918).find((m) => m.left.id === 1295 && m.right.id === 1822)!;
    expect(match).toMatchObject({ winner: 1295, decision: "forfeit" });
    expect(seriesTotals([match], 1295)).toEqual({
      wins: 1,
      losses: 0,
      gamesWon: 0,
      gamesLost: 0,
      decisions: 1,
      unresolved: 0,
    });
  });
});

describe("multi-game directory and roster links", () => {
  it("does not collapse a different game into a matching AoE2 name or count an event twice", () => {
    const base = {
      name: "Hera",
      slug: "hera",
      country: "CA",
      countryName: "Canada",
      region: "Americas",
      achievements: [],
    };
    const one = { player: { ...base, game: "aoe2" as const }, activeTournamentCount: 0, tournamentCount: 1 };
    const two = { ...one, player: { ...base, game: "sc2" as const, slug: "sc2-hera" } };
    const garrison = byEvent.get(915)!;
    const local = { ...archiveEntry(garrison), href: "/tournaments/the-garrison-2026" };
    const merged = mergeDirectory(
      [one, two],
      { players, events: [garrison], asOf, civs },
      [local],
      "2026-11-29",
    );
    expect(merged).toHaveLength(players.length + 1);
    const hera = merged.find((entry) => entry.archive?.id === 28)!;
    expect(hera).toMatchObject({ tournamentCount: 1, activeTournamentCount: 1 });
    expect(profileHref(hera)).toBe("/games/aoe2/players/28");
    expect(merged.find((entry) => entry.player.game === "sc2")).toEqual(two);
  });

  it("attaches an alias only when unambiguous and never promotes a date interval to live", () => {
    const daut = byPlayer.get(1)!;
    const alias = aliasesOf(daut)[0];
    const index = entrantIndex([daut]);
    const paste = previewRoster(alias + "\nDauT", [], "aoe2", index);
    expect(paste.pending).toHaveLength(1);
    expect(paste.pending[0].profileUrl).toBe("/games/aoe2/players/1");
    expect(paste.duplicates).toContain("DauT");
    expect(countryOf(daut)).toBe("RS");
    const ambiguous = entrantIndex([daut, { ...byPlayer.get(19)!, aliases: [alias] }]);
    expect(ambiguous.get(alias.toLowerCase())).toBeNull();
    expect(previewRoster(alias, [], "aoe2", ambiguous).pending[0].profileUrl).toBeUndefined();
    const draft = fromArchive(byEvent.get(915)!, players, "2026-11-27");
    expect(draft.status).not.toBe("live");
    expect(draft.prizePoolUsd).toBe(46000);
  });
});

describe("organizer scores", () => {
  const event = byEvent.get(915)!;
  const e = { ...archiveEntry(event), verified: true, href: "/tournaments/garrison" };
  const a = byPlayer.get(28)!,
    b = byPlayer.get(936)!;
  const sheet = scoreSheets.get(915)!;
  const local = { event: e.href, a: b.id, b: a.id, scoreA: 4, scoreB: 5, round: "Grand Final", day: e.end };
  const meets = (rows: typeof sheet.rows, games = [local], verified = true) =>
    meetingsFor(
      a,
      b,
      [event],
      { ...archive, events: [{ ...sheet, rows }] },
      { events: [{ ...e, verified }], matches: games },
    );

  it("adds a verified final after an earlier meeting, once, then defers to the rating source", () => {
    const earlier: (typeof sheet.rows)[number] = [
      event.start,
      "Group A",
      5,
      a.id,
      b.id,
      3,
      1,
      a.id,
      null,
      null,
      null,
      null,
      null,
    ];
    const final: (typeof sheet.rows)[number] = [
      event.end,
      "Grand Finale",
      9,
      a.id,
      b.id,
      5,
      4,
      a.id,
      null,
      null,
      null,
      null,
      null,
    ];
    expect(meets([earlier])).toHaveLength(2);
    expect(meets([earlier])[0]).toMatchObject({
      left: { name: a.name, score: 5 },
      winner: a.id,
      origin: "organizer",
    });
    expect(meets([earlier, final])).toHaveLength(2);
    expect(meets([earlier, final]).some((m) => m.origin)).toBe(false);
    expect(meets([earlier], [{ ...local, round: "R1" }])).toHaveLength(1);
    expect(meets([earlier], [{ ...local, day: "2001-01-01" }])).toHaveLength(1);
    expect(meets([], [local], false)[0].origin).toBe("community");
  });

  it("does not turn a zero-score placeholder into a recorded meeting", () => {
    const placeholder: (typeof sheet.rows)[number] = [
      event.end,
      "Grand Final",
      9,
      a.id,
      b.id,
      0,
      0,
      null,
      null,
      null,
      null,
      null,
      null,
    ];
    expect(meets([placeholder], [])).toHaveLength(0);
    expect(meets([placeholder])[0].origin).toBe("organizer");
    placeholder[12] = "forfeit";
    placeholder[7] = a.id;
    expect(meets([placeholder])).toHaveLength(1);
    expect(meets([placeholder])[0].decision).toBe("forfeit");
  });
});
