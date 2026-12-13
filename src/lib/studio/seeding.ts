import type { Participant } from "../types";
import { rankedId } from "../aoe2/identity";
import { ordered } from "./bracket";
import { profileId } from "./roster";

export type SeedBasis = "list" | "shuffle" | "elo" | "ladder";

// Use rejection sampling to give every remaining index the same chance.
export function randomBelow(limit: number, draw = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const size = 2 ** 32;
  if (!Number.isInteger(limit) || limit < 1 || limit > 512) throw Error("Invalid draw size.");
  const end = size - (size % limit);
  let sample: number;
  do {
    sample = draw();
  } while (sample >= end);
  return sample % limit;
}

export function shuffledOrder(size: number) {
  const items = Array.from({ length: size }, (_, i) => i);
  for (let i = size - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export type SeedInput = {
  basis: SeedBasis;
  protectedCount: number;
  teamSize?: number;
  ratings?: ReadonlyMap<number, number>;
  permutation?: number[];
};
function score(p: Participant, { basis, ratings, teamSize = 1 }: SeedInput) {
  if (!ratings || (basis !== "elo" && basis !== "ladder")) return;
  const players = teamSize === 1 ? [p] : (p.members ?? []).filter((m) => m.role !== "substitute");
  if (players.length !== teamSize) return;
  const ids = players.map((item) => (basis === "elo" ? profileId(item) : rankedId(item.profileUrl)));
  if (new Set(ids).size !== players.length) return;
  let total = 0;
  for (const id of ids) {
    const number = id && ratings.get(id);
    if (number == null || !Number.isFinite(number)) return;
    total += number;
  }
  return total / teamSize;
}

export function seedPreview(roster: Participant[], config: SeedInput) {
  const { basis, protectedCount, permutation } = config;
  if (protectedCount < 0 || protectedCount > roster.length || !Number.isInteger(protectedCount))
    throw Error("Invalid protected seed count.");
  const current = ordered(roster);
  const position = new Map(current.map((p, i) => [p, i]));
  const locked = current.slice(0, protectedCount);
  let entries = (
    basis === "list" ? roster.filter((p) => position.get(p)! >= protectedCount) : current.slice(protectedCount)
  ).map((p) => ({ p, rating: score(p, config) }));
  if (basis === "shuffle") {
    if (
      !permutation ||
      permutation.length !== roster.length ||
      new Set(permutation).size !== roster.length ||
      permutation.some((i) => i < 0 || i >= roster.length || !Number.isInteger(i))
    )
      throw Error("Shuffle the field first.");
    // Removing protected places from an unbiased shuffle leaves an unbiased order for the rest.
    entries = permutation.filter((i) => i >= protectedCount).map((i) => entries[i - protectedCount]);
  } else if (basis !== "list") {
    entries.sort((a, b) => (b.rating ?? -Infinity) - (a.rating ?? -Infinity));
  }
  return [...locked.map((p) => ({ p, rating: score(p, config) })), ...entries].map(({ p, rating }, i) => ({
    entry: { ...p, seed: String(i + 1) },
    previous: p.seed,
    rating,
    locked: i < protectedCount,
  }));
}
