import { describe, expect, it } from "vitest";
import { lineupProblem, ordinal, individuals } from "./lineups";
import { previewTeams, entrantIndex } from "./studio/roster";
import { players } from "./aoe2/catalog";
import { byListing } from "./aoe2/listings";
import { fromListing, forNextEdition } from "./studio/draft";

describe("competitive team fields", () => {
  const options = fromListing(byListing.get("duo-competition-2027")!, "2026-12-12");
  const index = entrantIndex(players);
  it("links only real people in spreadsheet rows and assigns extra players to the bench", () => {
    const roster = previewTeams(
      'Team,Player 1,Player 2,Sub\n"Hera",Yo,Liereyy,Newcomer\nSecond team',
      [],
      "aoe2",
      2,
      index,
    );
    expect(roster.problems).toEqual([]);
    expect(roster.pending[0].profileUrl).toBeUndefined();
    expect(roster.pending[0].members?.[0].profileUrl).toBe("/games/aoe2/players/19");
    expect(roster.pending[0].members?.[2].role).toBe("substitute");
    expect(individuals({ ...options, participants: roster.pending }).map((p) => p.name)).toEqual([
      "Yo",
      "Liereyy",
      "Newcomer",
    ]);
    expect(forNextEdition({ ...options, participants: roster.pending })).toMatchObject({
      teamSize: 2,
      participants: [],
    });
    expect(previewTeams("Black Forest,Mr_Yo", roster.pending, "aoe2", 2, index).problems[0]).toContain(
      "already listed",
    );
  });
  it("keeps a ranked ID unique across modes and rejects ambiguous captains", () => {
    const team = { id: "a", name: "A", confirmed: true };
    const member = (mode: string) => ({
      name: mode,
      profileUrl: "/games/aoe2/ladder?mode=" + mode + "&profile=199325",
    });
    expect(
      lineupProblem({
        ...options,
        participants: [{ ...team, members: [member("rm_team"), member("rm_1v1")] }],
      }),
    ).toContain("already listed");
    expect(
      lineupProblem({
        ...options,
        participants: [
          {
            ...team,
            members: [
              { name: "A", role: "captain" },
              { name: "B", role: "captain" },
            ],
          },
        ],
      }),
    ).toContain("captain");
  });
  it("numbers awards beyond third place", () => {
    expect([1, 2, 3, 11, 12, 13, 22, 23, 101, 111].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "11th",
      "12th",
      "13th",
      "22nd",
      "23rd",
      "101st",
      "111th",
    ]);
  });
});
