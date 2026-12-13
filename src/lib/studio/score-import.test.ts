import { describe, it, expect } from "vitest";
import { readLocalArchive } from "../aoe2/results.server";
import { byEvent, players } from "../aoe2/catalog";
import { compareSheet, importSheet } from "./score-import";
import { fromArchive, check } from "./draft";
import { tournamentInputSchema } from "../types";
import { inferTournamentPlacement } from "../player-stats";
import { league, defaults, knockout } from "./bracket";

const { scoreSheets } = readLocalArchive();

const sheet = scoreSheets.get(915)!;
const draft = () => ({
  ...fromArchive(byEvent.get(915)!, players, "2026-12-12"),
  organizers: ["Example"],
  organizerSlug: "example",
  summary: "A historic LAN tournament for eight competitors.",
});
describe("source score review", () => {
  it("can reconstruct the reported Garrison rounds, leaving unreported seeding and links empty", () => {
    const event = draft();
    const before = JSON.stringify(event);
    const review = compareSheet(event, sheet);
    expect(review.notices).toEqual([]);
    expect(review.candidates).toHaveLength(14);
    const bracket = importSheet(event, sheet, new Set(review.candidates.map((c) => c.key)));
    expect(bracket.flatMap((r) => r.matches)).toHaveLength(14);
    expect(bracket.length).toBe(8);
    expect(bracket.at(-1)?.matches[0]).toMatchObject({
      playedOn: "2026-11-29",
      bestOf: 9,
      entrantA: { label: "Hera", score: 5, winner: true },
      entrantB: { score: 4 },
    });
    expect(
      bracket.every((r) => r.matches.every((m) => !m.nextMatchId && !m.scheduledAt && !m.entrantA.seed)),
    ).toBe(true);
    expect(JSON.stringify(event)).toEqual(before);
    expect(check({ ...event, bracket }).errors).toEqual([]);
    expect(tournamentInputSchema.safeParse({ ...event, bracket }).success).toBe(true);
    const recheck = compareSheet({ ...event, bracket }, sheet);
    expect(recheck.agreed).toBe(14);
    expect(recheck.candidates).toEqual([]);
  });

  it("can match a reversed pairing without overwriting a partial score or matching a ranked namesake", () => {
    const event = draft();
    const source = { ...sheet, rows: [sheet.rows[0]] };
    const bracket = importSheet(event, source, new Set([0]));
    const original = bracket[0].matches[0];
    const m = {
      ...original,
      status: "pending" as const,
      entrantA: { label: original.entrantB.label },
      entrantB: { label: original.entrantA.label },
    };
    const t = { ...event, bracket: [{ ...bracket[0], matches: [m] }] };
    const updated = importSheet(t, source, new Set([0]));
    expect(updated[0].matches[0]).toMatchObject({
      entrantA: { score: 4 },
      entrantB: { score: 5, winner: true },
    });
    expect(compareSheet(t, sheet).candidates).toHaveLength(0);
    const ranked = {
      ...t,
      participants: t.participants.map((p) =>
        p.name === "Hera" ? { ...p, profileUrl: "/games/aoe2/ladder?mode=rm_1v1&profile=199325" } : p,
      ),
    };
    expect(compareSheet(ranked, source).candidates).toHaveLength(0);
    const partial = { ...m, entrantA: { ...m.entrantA, score: 1 } };
    expect(() =>
      importSheet({ ...t, bracket: [{ ...bracket[0], matches: [partial] }] }, source, new Set([0])),
    ).toThrow();
    expect(compareSheet({ ...t, teamSize: 2 }, source).candidates).toHaveLength(0);
    expect(
      compareSheet({ ...t, bracket: [{ ...bracket[0], matches: [{ ...m, playedOn: "2026-11-25" }] }] }, source)
        .candidates,
    ).toHaveLength(0);
  });

  it("recovers earlier stages while keeping the original final and every detail intact", () => {
    const event = draft();
    const [stage] = importSheet(event, sheet, new Set([0]));
    const [m] = stage.matches;
    const final = {
      ...m,
      id: "E915-2",
      roundId: "stage-1",
      note: "Recorded in Hamburg.",
      scheduledAt: "2026-11-29T15:00:00Z",
      playedOn: undefined,
      streamUrl: "https://www.twitch.tv/example",
      entrantA: m.entrantB,
      entrantB: m.entrantA,
    };
    const original = { ...stage, id: "stage-1", dateLabel: "November 29", matches: [final] };
    const source = { ...event, bracket: [original] };
    const saved = JSON.stringify(source);
    const review = compareSheet(source, sheet);
    expect(review.retainFinal).toBe(true);
    expect(review.agreed).toBe(1);
    expect(review.candidates).toHaveLength(13);
    const bracket = importSheet(source, sheet, new Set(review.candidates.map((c) => c.key)));
    expect(bracket.at(-1)).toBe(original);
    expect(JSON.stringify(source)).toBe(saved);
    expect(new Set(bracket.map((r) => r.id)).size).toBe(8);
    expect(new Set(bracket.flatMap((r) => r.matches).map((m) => m.id)).size).toBe(14);
    expect(check({ ...source, bracket }).errors).toEqual([]);
    expect(compareSheet({ ...source, bracket }, sheet).agreed).toBe(14);
    expect(compareSheet({ ...source, bracket }, sheet).candidates).toHaveLength(0);
    expect(() => importSheet(source, sheet, new Set([0]))).toThrow();
  });

  it("requires a single matching, independent and completed final before adding any stages", () => {
    const event = draft();
    const [stage] = importSheet(event, sheet, new Set([0]));
    const [m] = stage.matches;
    const source = { ...event, bracket: [stage] };
    for (const override of [
      { playedOn: "2026-11-28" },
      { playedOn: undefined },
      { nextMatchId: "next" },
      { playAll: true },
      { entrantB: { ...m.entrantB, score: 2 } },
      { entrantB: { ...m.entrantB, winner: true } },
      { entrantA: { ...m.entrantA, label: "X" } },
    ]) {
      const t = { ...event, bracket: [{ ...stage, matches: [{ ...m, ...override }] }] };
      expect(compareSheet(t, sheet).candidates).toEqual([]);
      expect(() => importSheet(t, sheet, new Set([1]))).toThrow();
    }
    for (const alternate of [
      { ...sheet, placement: "conflict" },
      { ...sheet, rows: [sheet.rows[0], ...sheet.rows] },
    ]) {
      expect(compareSheet(source, alternate).retainFinal).toBeUndefined();
    }
    for (const alternative of [
      { ...source, status: "live" as const },
      { ...source, bracket: [{ ...stage, title: "WB Final" }] },
    ]) {
      expect(compareSheet(alternative, sheet).candidates).toEqual([]);
    }
  });

  it("does not claim medals for a partial score sheet or a league", () => {
    const event = draft();
    const bracket = importSheet(event, sheet, new Set([sheet.rows.length - 1]));
    const sample = { ...event, bracket, computedTier: "A" as const };
    for (const side of ["entrantA", "entrantB"] as const) {
      expect(inferTournamentPlacement(sample, { name: bracket[0].matches[0][side].label })).toBeNull();
    }
    const rounds = league(event.participants.slice(0, 2), defaults);
    const m = rounds[0].matches[0];
    m.status = "completed";
    m.entrantA.winner = true;
    m.entrantA.score = 2;
    m.entrantB.score = 1;
    expect(inferTournamentPlacement({ ...sample, bracket: rounds }, { name: m.entrantA.label })).toBeNull();
    expect(inferTournamentPlacement({ ...sample, bracket: rounds }, { name: m.entrantB.label })).toBeNull();
    const elimination = knockout(event.participants, defaults, true);
    const first = elimination.find((r) => r.stage === "lower")!.matches[0];
    first.status = "completed";
    first.entrantA = { label: "First", score: 1 };
    first.entrantB = { label: "Second", score: 2, winner: true };
    expect(inferTournamentPlacement({ ...sample, bracket: elimination }, { name: "First" })?.label).toBe(
      "7th–8th",
    );
  });
});
