import { describe, expect, it } from "vitest";
import { initialRules, brief, rulesProblem } from "./match-rules";
import { eventDraft, fragment, mapPlan, played, practice, readSequence, turns, textSummary } from "./veto";
import { blank, forNextEdition, check, readDraft, exportDraft } from "../studio/draft";
import { tournamentInputSchema } from "../types";
import { SEED_TOURNAMENTS } from "@/db/seed-data";

const mock = () => ({
  ...blank(),
  slug: "fall-open",
  name: "Fall Open",
  summary: "Knockout online",
  organizers: ["Hosts"],
  organizerSlug: "hosts",
  startDate: "2027-01-02",
  endDate: "2027-01-03",
  matchRules: {
    ...initialRules,
    maps: "Draft" as const,
    opener: "Arabia",
    mapBans: 1,
    civilizations: "Draft" as const,
    civBans: 1,
  },
  mapPool: ["Arabia", "Arena", "Islands", "Nomad", "Hideout"].map((name) => ({ name })),
});
describe("AoE2 lobby guide and shared draft board", () => {
  it("balances vetoes, protects the opener and gives each side one civ per game in snake order", () => {
    const b = eventDraft(mock());
    const plan = turns(b);
    expect(plan.map((m) => m.side).join("")).toBe("BAABBAABBAAB");
    expect(plan.filter((m) => m.game).map((m) => m.game)).toEqual([2, 3]);
    const steps = played(b, [1, 3, 2, 4, 0, 1, 2, 3, 4, 5, 6, 7]);
    expect(mapPlan(b, steps)).toEqual(["Arabia", "Islands", "Hideout"]);
    expect(
      steps.filter((s) => s.pool === "civilizations" && s.action === "pick" && s.side === "A"),
    ).toHaveLength(3);
    expect(textSummary(b, steps)).toContain("Side A · map bans · Nomad");
    expect(() => played(b, [0])).toThrow(/repeated/);
  });
  it("round trips all valid indices and rejects unknown, stale, malformed or repeated choices", () => {
    const b = eventDraft(mock());
    const path = fragment(b, [3, 1, 2, 4, 55, 0]);
    expect(readSequence(b, path)).toEqual([3, 1, 2, 4, 55, 0]);
    expect(() => readSequence(b, fragment(b, [4, 4]))).toThrow(/repeated/);
    expect(() => readSequence(b, fragment(b, [60]))).toThrow(/unknown/);
    expect(() => readSequence(b, path + "!")).toThrow(/incomplete/);
    expect(() => readSequence({ ...b, maps: b.maps.slice().reverse() }, path)).toThrow(/changed/);
    expect(() => readSequence({ ...b, names: { ...b.names, A: "New Player" } }, path)).toThrow(/changed/);
    expect(() => readSequence(b, fragment(b, new Array(13).fill(1)))).toThrow(/more choices/);
    expect(readSequence(b, "")).toEqual([]);
  });
  it("counts the longest published series and handles fixed-length and single game draws", () => {
    const t = mock();
    const m = SEED_TOURNAMENTS.find((event) => event.bracket[0]?.matches[0])!.bracket[0].matches[0];
    t.bracket = [{ id: "A", title: "Final", bestOf: 5, matches: [{ ...m, id: "F", roundId: "A", bestOf: 5 }] }];
    expect(rulesProblem(t)).toContain("7 maps");
    t.bracket[0].matches[0] = { ...m, id: "F", roundId: "A", bestOf: 1, playAll: true };
    const b = eventDraft(t, "F");
    expect(b.all).toBe(true);
    expect(b.games).toBe(1);
    expect(turns(b).every((m) => m.pool === "civilizations")).toBe(true);
    expect(() => eventDraft(t, "BAD")).toThrow(/no longer/);
    expect(eventDraft(t).games).toBe(3);
  });
  it("blocks impossible pools and draft sizes on create and in the editor", () => {
    const t = mock();
    expect(tournamentInputSchema.safeParse(t).success).toBe(true);
    expect(rulesProblem({ ...t, game: "cs2" })).toContain("Only AoE2");
    expect(rulesProblem({ ...t, teamSize: 5 })).toContain("four");
    expect(rulesProblem({ ...t, mapPool: t.mapPool.slice(1) })).toContain("opening map");
    expect(rulesProblem({ ...t, mapPool: [...t.mapPool, { name: " arena " }] })).toContain("different");
    expect(
      rulesProblem({
        ...t,
        teamSize: 4,
        matchRules: { ...t.matchRules, maps: "See event rules", opener: undefined, mapBans: 0, games: 7 },
      }),
    ).toContain("58 civilizations");
    t.mapPool.pop();
    expect(tournamentInputSchema.safeParse(t).success).toBe(false);
    expect(check(t).errors.some((p) => p.field === "matchRules" && p.step === 1)).toBe(true);
  });
  it("keeps the guide on new editions and in private draft transfers", () => {
    const t = mock();
    expect(forNextEdition(t).matchRules).toEqual(t.matchRules);
    expect(readDraft(exportDraft(t)).matchRules).toEqual(t.matchRules);
    expect(brief(t)).toContain("Start on Arabia");
    expect(brief(t)).toContain("Population · 200");
  });
  it("keeps practice boards on catalog maps and validates share parameters", () => {
    const p = (s: string) => practice(new URLSearchParams(s));
    const b = p("");
    expect(b.maps).toHaveLength(7);
    expect(p(b.url.split("?")[1])).toEqual(b);
    expect(p("pool=arena").games).toBe(1);
    expect(() => p("pool=arena,gibberish")).toThrow(/unknown/);
    expect(() => p("team=7")).toThrow(/setup/);
    expect(() => p("pool=arena&games=3")).toThrow(/3 maps/);
    expect(() => p("maps=0&civs=0")).toThrow(/Choose/);
    expect(
      turns(p("team=2&maps=0&first=B"))
        .map((s) => s.side)
        .join(""),
    ).toBe("ABBAABBAABBAAB");
    expect(turns(p("civs=0&opener=arena"))).toHaveLength(4);
  });
});
