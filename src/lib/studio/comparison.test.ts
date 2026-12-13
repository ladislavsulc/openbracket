import { describe, expect, it } from "vitest";
import { compareRows, valueText } from "./comparison";
import { blank } from "./draft";
import { applyChanges } from "./changes";
import type { BracketRound, TournamentInput } from "../types";

const current: TournamentInput = {
  ...blank("aoe2"),
  participants: [
    { id: "a", name: "A", confirmed: true },
    { id: "b", name: "B", confirmed: false },
  ],
  links: { website: "https://example.org", discord: "https://example.org/join" },
};
const round: BracketRound = {
  id: "r",
  title: "Final",
  bestOf: 3,
  matches: [
    {
      id: "m",
      order: 1,
      roundId: "r",
      bestOf: 3,
      status: "pending",
      entrantA: { label: "A", seed: "1" },
      entrantB: { label: "B", seed: "2" },
    },
  ],
};

describe("fields shown to a reviewer", () => {
  it("isolates individual roster changes and preserves reordering", () => {
    const [a, b] = current.participants;
    const edited = { ...current, participants: [a, { ...b, confirmed: true }] };
    expect(compareRows("participants", current, edited)).toEqual([
      { title: "B", before: { confirmed: false }, after: { confirmed: true } },
    ]);
    const reordered = { ...current, participants: [b, a] };
    expect(compareRows("participants", current, reordered).map((change) => change.after)).toEqual([
      { position: 2 },
      { position: 1 },
    ]);
  });
  it("makes deleted links, cleared optional fields and nested members visible", () => {
    const edited = applyChanges(
      { ...current, gameVersion: "old" },
      { links: { website: current.links.website }, gameVersion: null },
    );
    expect(edited.gameVersion).toBeUndefined();
    expect(compareRows("links", current, edited)).toEqual([
      { title: "Removed · Discord", before: current.links.discord, after: undefined },
    ]);
    expect(valueText({ members: [{ name: "A", role: "captain" }] })).toContain("Role · captain");
  });
  it("shows a structural edit even when scores stayed the same", () => {
    const base = { ...current, bracket: [round] };
    const updated = {
      ...round,
      title: "Grand Final",
      matches: [{ ...round.matches[0], nextMatchId: "reset" }],
    };
    const rows = compareRows("bracket", base, { ...base, bracket: [updated] });
    expect(rows.map((row) => row.after)).toEqual([{ title: "Grand Final" }, { nextMatchId: "reset" }]);
  });
});
