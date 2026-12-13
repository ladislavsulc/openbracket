import { describe, it, expect } from "vitest";
import { drawSections, sectionMatches } from "./draw-sections";
import { defaults, knockout, league } from "./studio/bracket";

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: "n" + i,
    name: "Club " + (i + 1),
    confirmed: true,
    members: [{ name: "Léa " + (i + 1), role: "player" as const }],
  }));
describe("navigable tournament draws", () => {
  it("routes an accented player name to the right team and group, separate from the playoffs", () => {
    const teams = players(32);
    const rounds = [...league(teams, defaults, 8), ...knockout(teams.slice(0, 4))];
    const parts = drawSections(rounds);
    expect(parts).toHaveLength(9);
    expect(parts.at(-1)?.title).toBe("Playoffs");
    expect(parts[0].matches).toBe(6);
    const [hit] = sectionMatches(parts, teams, "lea 2");
    expect(hit.name).toBe("Léa 2 · Club 2");
    expect(hit.part.title).toBe("Group B");
    expect(hit.part.rounds.every((r) => r.matches.every((m) => m.group === "Group B"))).toBe(true);
    expect(sectionMatches(parts, teams, "tbd")).toHaveLength(0);
  });
  it("keeps all 1,920 matches, day order and group-specific standings independently addressable", () => {
    const rounds = league(players(256), defaults, 16);
    const parts = drawSections(rounds);
    expect(parts).toHaveLength(16);
    expect(parts.every((p) => p.matches === 120 && p.names.size === 16)).toBe(true);
    expect(parts[0].table).toEqual(parts[0].rounds);
    const ids = parts.flatMap((p) => p.rounds.flatMap((r) => r.matches.map((m) => m.id)));
    expect(ids).toHaveLength(1920);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("leaves a small draw intact, limits large sections and preserves cross-section links", () => {
    expect(drawSections(knockout(players(32)))).toEqual([]);
    const rounds = knockout(players(512));
    rounds[0].matches[70].status = "live";
    const parts = drawSections(rounds);
    expect(parts[2].live).toBe(1);
    expect(parts[2].title).toContain("65–96");
    expect(parts[0].rounds[0].matches[0].nextMatchId).toBe("R2-1");
    expect(parts.at(-1)?.rounds.at(-1)?.title).toBe("Grand final");
    expect(parts.flatMap((p) => p.rounds.flatMap((r) => r.matches))).toEqual(rounds.flatMap((r) => r.matches));
    expect(parts.every((p) => p.matches <= 128)).toBe(true);
  });
});
