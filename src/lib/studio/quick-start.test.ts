import { describe, expect, it } from "vitest";
import { tournamentInputSchema } from "../types";
import { byes } from "./bracket";
import { emptySetup, quickDraft, quickFormats, quickPools, setupSchema, type QuickSetup } from "./quick-start";
const base = { ...emptySetup, name: "Valley Cup", host: "Rivers", day: "2027-11-28" };
const run = (options: Partial<QuickSetup> = {}) =>
  quickDraft({ ...base, ...options }, Date.parse("2027-10-12T14:00:00Z"));

describe("quick setup", () => {
  it("creates an editable announcement without inventing prizes, times, a roster or signups", () => {
    const { draft, errors } = run();
    expect(errors).toEqual({});
    expect(tournamentInputSchema.parse(draft)).toMatchObject({
      name: "Valley Cup",
      organizerSlug: "rivers",
      slug: "valley-cup",
      schedule: [],
      participants: [],
      bracket: [],
      prizePoolUsd: 0,
      verifiedOrganizer: false,
      startDate: base.day,
      endDate: base.day,
    });
    expect(draft.registration).toBeUndefined();
    expect(draft.summary).toContain("16 players");
    expect(run({ day: "2020-01-03" }).draft.status).toBe("completed");
    expect(setupSchema.safeParse({ ...base, verifiedOrganizer: true }).success).toBe(false);
  });
  it("builds a draw in seed order without inventing player links", () => {
    const { draft, errors, estimate } = run({ entries: "roster", roster: "Delta\nEcho\nFoxtrot\nIndia\nKilo" });
    expect(errors).toEqual({});
    expect(estimate?.matches).toBe(4);
    expect(draft.bracket.flatMap((r) => r.matches).filter((m) => !byes(m))).toHaveLength(4);
    expect(draft.participants.map((e) => e.seed)).toEqual(["1", "2", "3", "4", "5"]);
    expect(draft.participants.some((e) => e.profileUrl)).toBe(false);
    expect(draft.bracket.at(-1)?.bestOf).toBe(5);
    expect(draft.bracket[0].matches[0].entrantA.label).toBe("Delta");
  });
  it("can seed doubles with starting teams and reserves", () => {
    const { draft, errors } = run({
      team: "2",
      entries: "roster",
      roster: "South,Abel,Bea,Chen\nEast,Dai,Enid",
    });
    expect(errors).toEqual({});
    expect(draft.bracket[0].matches[0].entrantA.label).toBe("South");
    expect(draft.participants[0].members?.map((m) => m.role)).toEqual(["player", "player", "substitute"]);
    expect(draft.summary).toContain("2 teams of 2");
    expect(
      run({ team: "2", entries: "roster", roster: "South,Abel,Bea\nEast,Bea,Enid" }).errors.roster,
    ).toBeTruthy();
  });
  it("will not silently drop duplicate rows, invalid fields or impossible formats", () => {
    expect(run({ entries: "roster", roster: "Leo\nLily\nleo" }).errors.roster).toContain("leo");
    expect(run({ entries: "roster", roster: "TBD\nLily" }).errors.roster).toBeTruthy();
    expect(run({ format: "round-robin", count: 17 }).errors.count).toBeTruthy();
    expect(run({ end: "2003-01-01" }).errors.end).toBeTruthy();
    expect(run({ name: "部落杯", host: "部落" }).errors).toMatchObject({
      slug: expect.any(String),
      hostSlug: expect.any(String),
    });
    expect(run({ name: "部落杯", host: "部落", slug: "open-cup", hostSlug: "open" }).errors).toEqual({});
  });
  it("uses only the selected entry mode, validates the deadline and handles UTC", () => {
    const options: Partial<QuickSetup> = {
      entries: "signup",
      opening: "18:00",
      deadline: "2027-11-28T15:00",
      roster: "A\nB",
    };
    const { draft, errors } = run(options);
    expect(errors).toEqual({});
    expect(draft.participants).toHaveLength(0);
    expect(draft.registration).toEqual({ mode: "openbracket", deadline: "2027-11-28T15:00:00Z" });
    expect(draft.schedule[0].startsAt).toBe("2027-11-28T18:00:00Z");
    expect(run({ ...options, deadline: "2027-11-28T19:00" }).errors.deadline).toBeTruthy();
    expect(run({ ...options, deadline: "2027-10-12T14:00" }).errors.deadline).toBeTruthy();
    expect(run({ ...options, entries: "later" }).draft.registration).toBeUndefined();
  });
  it("keeps all format and pool combinations playable and eligible for a full review", () => {
    const roster = Array.from({ length: 8 }, (_, i) => "Side " + i).join("\n");
    for (const [format] of quickFormats)
      for (const pool of Object.keys(quickPools) as QuickSetup["pool"][]) {
        const { draft, errors } = run({ format, pool, entries: "roster", roster });
        expect(errors).toEqual({});
        expect(tournamentInputSchema.safeParse(draft).success).toBe(true);
        expect(draft.mapPool).toHaveLength(pool === "later" ? 0 : 7);
        expect(Boolean(draft.matchRules)).toBe(pool !== "later");
        expect(draft.bracket.length).toBeGreaterThan(0);
      }
  });
});
