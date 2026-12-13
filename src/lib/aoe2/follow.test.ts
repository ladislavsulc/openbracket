import { describe, expect, it } from "vitest";
import { events, players, byEvent, byPlayer } from "./catalog";
import { gameCalendar } from "./listings";
import { archiveEntry } from "./calendar";
import {
  changeFollow,
  eventKeys,
  followedEvents,
  followedPlayers,
  initialPreferences,
  playerRef,
  readPreferences,
  teamKey,
} from "./follow";
import { indexMatches, matchFeed, finalStage } from "./timeline";
import { readLocalArchive } from "./results.server";
import { localIndex } from "./local";
import { tournamentInputSchema, type TournamentRecord } from "../types";
import { SEED_TOURNAMENTS } from "@/db/seed-data";

const { archive, scoreSheets } = readLocalArchive();

describe("private following list", () => {
  it("only accepts public references and deduplicates aliases for a linked event", () => {
    const keys = eventKeys({ slug: "the-garrison-2026", eloId: 915, listing: "garrison" });
    const data = changeFollow(initialPreferences, ["event:the-garrison-2026"], true);
    const next = changeFollow(data, keys, true);
    expect(next.follows).toEqual(["elo:915"]);
    expect(changeFollow(next, keys, false)).toEqual(initialPreferences);
    expect(readPreferences(JSON.stringify({ ...next, editKey: "never", draft: {} }))).toEqual(next);
    for (const bad of [
      "player:0",
      "player:-1",
      "event:../studio",
      "https://example.org",
      "team:a?secret",
      "player:99999999999",
    ])
      expect(() => changeFollow(data, [bad], true)).toThrow();
    expect(() => readPreferences(JSON.stringify({ ...next, follows: Array(501).fill("elo:915") }))).toThrow();
  });

  it("links current team members, individual players and dated tournaments", () => {
    const team = players.find((p) => !!p.team)!.team!;
    const follows = new Set([teamKey(team), playerRef(28), "listing:duo-competition-2027"]);
    const selected = followedPlayers(players, follows);
    expect([...selected]).toContain(28);
    expect(players.filter((p) => p.team === team).every((p) => selected.has(p.id))).toBe(true);
    const calendar = gameCalendar(events, []);
    const rows = followedEvents(calendar, follows, selected);
    expect(rows.some((e) => e.eloId === 915)).toBe(true);
    expect(rows.some((e) => e.listing === "duo-competition-2027")).toBe(true);
    expect(new Set(rows.map((e) => e.href)).size).toBe(rows.length);
  });
});

describe("results feed", () => {
  it("combines sources without duplicating organizer scores or displaying unplayed 0–0 rows", () => {
    const event = byEvent.get(915)!;
    const localEvent = {
      ...archiveEntry(event),
      href: "/tournaments/the-garrison-2026",
      slug: "the-garrison-2026",
    };
    const matches = matchFeed(
      [event],
      players,
      { ...archive, events: [scoreSheets.get(915)!] },
      {
        events: [localEvent],
        matches: [{ event: localEvent.href, a: 936, b: 28, scoreA: 4, scoreB: 5, round: "Final" }],
      },
    );
    expect(matches).toHaveLength(14);
    const indexed = indexMatches(matches, players);
    expect(indexed.filter((m) => m.terms.includes("hera") && m.terms.includes("sebastian"))).toHaveLength(2);
    expect(matches.filter((m) => finalStage(m.stage))).toHaveLength(1);
    expect(finalStage("Semi-Finals")).toBe(false);
    expect(finalStage("WB Final")).toBe(false);
    expect(
      matchFeed(events, players, archive).every(
        (m) => m.left.id !== m.right.id && (m.winner || m.left.score || m.right.score || m.decision),
      ),
    ).toBe(true);
  });

  it("keeps local players and ranked namesakes out of tournament Elo results", () => {
    const input = tournamentInputSchema.parse(SEED_TOURNAMENTS.find((t) => t.game === "aoe2"));
    const tournament = {
      ...input,
      slug: "new",
      links: {},
      participants: [
        { id: "x", name: "Hera", profileUrl: "/games/aoe2/ladder?mode=rm_1v1&profile=123", confirmed: true },
        { id: "y", name: "New Team", confirmed: true },
      ],
      bracket: [
        {
          id: "F",
          title: "Final",
          matches: [
            {
              id: "m",
              status: "completed",
              bestOf: 3,
              entrantA: { label: "Hera", score: 2, winner: true },
              entrantB: { label: "New Team", score: 1 },
            },
          ],
        },
      ],
    } as TournamentRecord;
    const local = localIndex([tournament]);
    const [match] = matchFeed([], players, null, local);
    expect(local.matches).toHaveLength(0);
    expect(match.left.id).not.toBe(byPlayer.get(28)!.id);
    expect(match.left.href).toContain("profile=123");
    expect(match.winner).toBe(match.left.id);
    expect(match.date).toBeNull();
    expect(match.season).toBe(tournament.endDate.slice(0, 4));
  });
});
