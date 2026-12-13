import { describe, expect, it } from "vitest";
import type { Participant } from "../types";
import { randomBelow, seedPreview, shuffledOrder } from "./seeding";

const player = (id: number, seed: number): Participant => ({
  name: "P" + id,
  id: "r" + id,
  seed: String(seed),
  confirmed: true,
  profileUrl: "/games/aoe2/players/" + id,
});
const field = [player(1, 2), player(2, 1), player(3, 3), player(4, 4)];
const ladder = (id: number) => "/games/aoe2/ladder?mode=rm_team&profile=" + id;
describe("previewing seeds", () => {
  it("uses explicit identities and preserves the existing seeded order for ties or missing ratings", () => {
    const roster = [
      ...field,
      { ...player(5, 5), name: "Hera", profileUrl: undefined },
      { ...player(6, 6), profileUrl: ladder(4) },
    ];
    const ratings = new Map([
      [1, 1000],
      [2, 1000],
      [4, 2000],
      [5, 2200],
      [6, 2333],
    ]);
    const result = seedPreview(roster, { basis: "elo", protectedCount: 0, ratings });
    expect(result.map((r) => r.entry.id)).toEqual(["r4", "r2", "r1", "r3", "r5", "r6"]);
    expect(result.map((r) => r.entry.seed)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(roster[0].seed).toBe("2");
    const de = seedPreview(roster, { basis: "ladder", protectedCount: 1, ratings });
    expect(de.map((r) => r.entry.id)).toEqual(["r2", "r6", "r1", "r3", "r4", "r5"]);
  });
  it("rates only complete starting lineups on the same board", () => {
    const members = [
      { name: "A", role: "captain" as const, profileUrl: ladder(2) },
      { name: "B", role: "player" as const, profileUrl: ladder(1) },
      { name: "C", role: "substitute" as const, profileUrl: ladder(3) },
    ];
    const roster = [
      { ...player(4, 1), members },
      { ...player(5, 2), members: [members[0], members[2]] },
      { ...player(6, 3), members: [members[0], members[0]] },
      { ...player(7, 4), members: [members[0], { ...members[1], profileUrl: "/games/aoe2/players/1" }] },
    ];
    const ratings = new Map([
      [1, 1700],
      [2, 2000],
      [3, 2900],
    ]);
    const preview = seedPreview(roster, { basis: "ladder", protectedCount: 0, ratings, teamSize: 2 });
    expect(preview.map((r) => r.rating)).toEqual([1850, undefined, undefined, undefined]);
  });
  it("protects the first numeric seeds even with an out-of-order list, and rejects broken shuffles", () => {
    const r = seedPreview(field, { basis: "shuffle", protectedCount: 1, permutation: [3, 0, 2, 1] });
    expect(r.map((row) => row.entry.name)).toEqual(["P2", "P4", "P3", "P1"]);
    expect(r.map((row) => row.locked)).toEqual([true, false, false, false]);
    expect(() =>
      seedPreview(field, { basis: "shuffle", protectedCount: 0, permutation: [2, 1, 1, 3] }),
    ).toThrow();
    expect(seedPreview(field, { basis: "list", protectedCount: 0 }).map((row) => row.entry.name)).toEqual(
      field.map((p) => p.name),
    );
  });
  it("rejects out-of-band random values and preserves every seat", () => {
    const buffer = [2 ** 32 - 1, 2 ** 32 - 2];
    expect(randomBelow(3, () => buffer.shift()!)).toBe(2);
    expect(buffer).toHaveLength(0);
    const order = shuffledOrder(512);
    expect(new Set(order).size).toBe(512);
    expect(Math.max(...order)).toBe(511);
  });
});
