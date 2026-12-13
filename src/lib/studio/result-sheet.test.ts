import { describe, expect, it } from "vitest";
import { defaults, editMatch, league, knockout } from "./bracket";
import { emptyResults, previewResults, sheetBytes, sheetLimit } from "./result-sheet";
import type { BracketRound, Participant } from "@/lib/types";

const players: Participant[] = ["Hazel", "June", "Rowan", "Sage"].map((name, i) => ({
  name,
  id: "p-" + i,
  confirmed: true,
}));
const draw = () => knockout(players);
const check = (csv: string, bracket = draw()) => previewResults({ game: "aoe2", bracket }, csv);

describe("tournament score sheets", () => {
  it("reconciles opposite order and advances winners only to the next empty round", () => {
    const bracket = draw();
    const m = bracket[0].matches[0];
    m.note = "Desk 1";
    m.scheduledAt = "2027-01-02T18:00:00Z";
    const original = structuredClone(bracket);
    const {
      entries,
      count,
      bracket: next,
    } = check("SAGE\t1\t2\tHazel\nJune,0–2,Rowan\nHazel,3,2,Rowan", bracket);
    expect(count).toBe(2);
    expect(entries[0].description).toBe("Hazel 2–1 Sage");
    expect(entries[2].reason).toMatch(/No matching/);
    expect(next[0].matches[0]).toMatchObject({
      note: m.note,
      scheduledAt: m.scheduledAt,
      entrantA: { label: "Hazel", winner: true, score: 2 },
    });
    expect(next[1].matches[0]).toMatchObject({
      status: "pending",
      entrantA: { label: "Hazel", score: null },
      entrantB: { label: "Rowan" },
    });
    expect(check("Hazel,3,2,Rowan", next).count).toBe(1);
    expect(emptyResults(next).count).toBe(1);
    expect(bracket).toEqual(original);
  });
  it("round trips quoted names, unicode and spreadsheet formula prefixes", () => {
    const roster = ['="Name, 1"', "+Team", "@Handle", "-チーム", "Trénink", "'Ella", "Zed", "Ｂ"].map(
      (name, i) => ({ ...players[0], name, id: "x-" + i }),
    );
    const bracket = knockout(roster);
    const file = emptyResults(bracket);
    expect(file.count).toBe(4);
    expect(file.text).toContain(`"'=""Name, 1"""`);
    expect(file.text).toContain(`"'+Team"`);
    expect(file.text).toContain(`"'-チーム"`);
    expect(file.text).toContain(`"'@Handle"`);
    expect(file.text).toContain(`"''Ella"`);
    expect(check(file.text, bracket).error).toMatch(/no scores/);
    const filled = file.text.replaceAll(',"","",', ',"2","0",');
    expect(check(filled, bracket).count).toBe(4);
  });
  it("skips both copies of a duplicate, even if the second copy is malformed", () => {
    const rejected = check("Hazel,2,0,Sage\nSage,1,,Hazel\nJune,1,2,Rowan");
    expect(rejected.count).toBe(1);
    expect(rejected.entries.slice(0, 2).every((e) => e.reason?.includes("Repeated match"))).toBe(true);
    expect(rejected.bracket[0].matches[0].status).toBe("pending");
    expect(check("Player A;Score A;Player B;Score B\nHazel;1;Sage;2").count).toBe(1);
    expect(check("Player A,Score A,Score B,Player X\nHazel,1,2,Sage").error).toContain("header");
  });
  it("requires a specific rematch and checks names, ID, round and series length together", () => {
    const bracket = draw();
    const original = bracket[0].matches[0];
    const other = { ...original, id: "again", nextMatchId: undefined };
    const repeated = [{ ...bracket[0], matches: [original, other] }];
    expect(check("Hazel,2,0,Sage", repeated).entries[0].reason).toContain("more than once");
    const header = "Match ID,Format,Player A,Score A,Score B,Player B\n";
    const result = check(header + "again,Bo3,Hazel,1,2,Sage", repeated);
    expect(result.count).toBe(1);
    expect(result.bracket[0].matches.map((m) => m.status)).toEqual(["pending", "completed"]);
    expect(check(header + "again,Bo5,Hazel,1,2,Sage", repeated).entries[0].reason).toMatch(/changed/);
    expect(check(header + "again,Bo3,June,1,2,Rowan", repeated).count).toBe(0);
    expect(check("Round," + header + "Different,again,Bo3,Hazel,1,2,Sage", repeated).count).toBe(0);
    expect(check("Hazel,2,0,Sage", [{ ...bracket[0], matches: [original, original] }]).error).toMatch(
      /repeated match IDs/,
    );
  });
  it("leaves byes, live games, adjudications, manually entered zeroes, later scores and completed results intact", () => {
    const bracket = draw(),
      match = bracket[0].matches[0];
    expect(emptyResults(knockout(players.slice(0, 3))).count).toBe(1);
    for (const patch of [
      { status: "live" as const },
      { status: "completed" as const },
      { entrantA: { ...match.entrantA, score: 0 } },
      { ruling: { type: "forfeit" as const, winner: "A" as const } },
      { games: [{ map: "Arena", winner: "A" as const, civsA: ["Britons"], civsB: ["Mayans"] }] },
    ]) {
      const current = structuredClone(bracket);
      Object.assign(current[0].matches[0], patch);
      expect(check("Hazel,2,1,Sage", current).count).toBe(0);
      expect(emptyResults(current).count).toBe(1);
    }
    const published = editMatch(bracket, bracket[1].matches[0].id, { status: "live" });
    expect(check("Hazel,2,1,Sage", published).entries[0].reason).toMatch(/later result/);
  });
  it("accepts a fixed-length draw and skips fixtures behind later groups or Swiss rounds", () => {
    const group = league(players.slice(0, 2), { ...defaults, bestOf: 2, playAll: true });
    const result = check("June,1,1,Hazel", group);
    expect(result.count).toBe(1);
    expect(result.bracket[0].matches[0].entrantA.winner).toBeUndefined();
    const drawWithPlayoffs: BracketRound[] = [
      { ...group[0], stage: "group" },
      { id: "final", title: "Final", bestOf: 5, matches: [], stage: "playoffs" },
    ];
    expect(check("June,1,1,Hazel", drawWithPlayoffs).count).toBe(0);
    expect(check("June,1,1,Hazel", [{ ...group[0], stage: "swiss" }, drawWithPlayoffs[1]]).count).toBe(0);
    expect(check("June,1,0,Hazel", group).count).toBe(0);
  });
  it("bounds files and checks partial or impossible score lines", () => {
    expect(check("x".repeat(sheetBytes + 1)).error).toContain("512 KB");
    expect(check("a,2,0,b\n".repeat(sheetLimit + 1)).error).toContain(String(sheetLimit));
    const result = check("Hazel,0,1,Sage\nJune,2,,Rowan\nA,,,B\nJune,2,0\nHazel,2,1,Hazel");
    expect(result.count).toBe(0);
    expect(result.entries).toHaveLength(4);
    expect(result.blank).toBe(1);
    expect(result.entries.every((e) => e.reason)).toBe(true);
  });
});
