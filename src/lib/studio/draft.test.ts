import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { byEvent, players } from "@/lib/aoe2/catalog";
import { tournamentInputSchema } from "../types";
import { diff, rebase } from "./changes";
import { blank, check, exportDraft, forNextEdition, fromArchive, readDraft } from "./draft";
import { entrantIndex, previewRoster } from "./roster";
import { clockValue, copySlot, dayLabel, newSlot, utcTime } from "./schedule";

describe("portable drafts", () => {
  it.each(SEED_TOURNAMENTS.map((t) => [t.slug, t] as const))(
    "round trips %s without losing optional fields",
    (_, event) => {
      const base = tournamentInputSchema.parse(event);
      const { draft, errors } = check(base);
      expect(errors).toEqual([]);
      expect(diff(base, draft)).toEqual({});
      const imported = readDraft(exportDraft(base));
      expect(diff(base, imported)).toEqual({});
      expect(imported.verifiedOrganizer).toBe(false);
    },
  );

  it("can restore unfinished fields without serializing public keys or server metadata", () => {
    const input = {
      ...blank(),
      startDate: "",
      participants: [{ id: "1", name: "", confirmed: false }],
      schedule: [newSlot("")],
      prizeDistribution: [{ placement: "", players: 1, amountUsd: 0 }],
      editKey: "never include",
      updatedAt: "later",
    };
    const text = exportDraft(input);
    expect(text).not.toContain("never include");
    expect(text).not.toContain("updatedAt");
    expect(readDraft(text)).toMatchObject({
      name: "",
      slug: "",
      startDate: "",
      participants: input.participants,
    });
    expect(check(readDraft(text)).errors.length).toBeGreaterThan(0);
    expect(() => readDraft("not json")).toThrow();
    expect(() => readDraft('{"unknown":"shape"}')).toThrow();
    expect(() => readDraft('{"game":"aoe2","name":"Tournament","participants":[false]}')).toThrow();
  });

  it("copies reusable rules while leaving dates, results, fundraising and verification behind", () => {
    const source = tournamentInputSchema.parse(SEED_TOURNAMENTS[0]);
    const next = forNextEdition(source);
    expect(next.mapPool).toEqual(source.mapPool);
    expect(next.organizers).toEqual(source.organizers);
    expect(next).toMatchObject({
      verifiedOrganizer: false,
      startDate: "",
      endDate: "",
      slug: "",
      name: "",
      participants: [],
      bracket: [],
      schedule: [],
      prizePoolUsd: 0,
    });
    expect(next.links.matcherinoUrl).toBeUndefined();
  });

  it("preserves source dates and links but requires review of archive entrants", () => {
    const event = byEvent.get(915)!;
    const draft = fromArchive(event, players, "2027-01-01");
    expect(draft.links.aoeEloUrl).toContain("/tournament/915/");
    expect(draft.participants).toHaveLength(event.roster.length);
    expect(draft.participants.every((p) => p.profileUrl && !p.confirmed && !p.seed && !p.team)).toBe(true);
    expect(draft.startDate).toBe(event.start);
    expect(draft.status).toBe("completed");
    expect(check(draft).errors.some((e) => e.field === "organizers")).toBe(true);
  });

  it("merges independent edits, preserves field removal, and surfaces overlapping changes", () => {
    const base = { ...blank(), summary: "Original summary", shortName: "Old" };
    const mine = { ...base, summary: "Local version", shortName: undefined };
    const remote = { ...base, prizePoolUsd: 100, summary: "Remote version" };
    expect(diff(base, mine)).toEqual({ summary: "Local version", shortName: null });
    const merged = rebase(base, mine, remote);
    expect(merged.conflicts).toEqual(["summary"]);
    expect(merged.merged.prizePoolUsd).toBe(100);
    expect(merged.merged.shortName).toBeUndefined();
    expect(rebase(base, mine, mine).conflicts).toEqual([]);
  });

  it("warns about optional items while allowing an announcement without a finished draw", () => {
    const event = {
      ...blank(),
      name: "Example Cup",
      slug: "example-cup",
      organizers: ["Club"],
      summary: "An open event.",
      startDate: "2027-01-01",
      endDate: "2027-01-02",
    };
    expect(check(event).errors).toEqual([]);
    expect(check(event).suggestions.map((x) => x.field)).toEqual(["participants", "schedule", "bracket"]);
    expect(check({ ...event, links: { website: "javascript:alert(1)" } }).errors[0].field).toBe("links");
  });

  it("parses a pasted spreadsheet with aliases, headers, quoted commas and safe unknowns", () => {
    const names = entrantIndex(players);
    const csv = 'name,seed,country,team\nMr_Yo,1,CN,"Alpha, Beta"\nYo,2,CN\nNewcomer,3,IS';
    const result = previewRoster(csv, [], "aoe2", names);
    expect(result.problems).toEqual([]);
    expect(result.pending).toHaveLength(2);
    expect(result.duplicates).toEqual(["Yo"]);
    expect(result.pending[0]).toMatchObject({
      name: "Yo",
      profileUrl: "/games/aoe2/players/19",
      team: "Alpha, Beta",
    });
    expect(result.pending[1].profileUrl).toBeUndefined();
    expect(previewRoster("Mr_Yo\tCN\t4", result.pending, "aoe2", names).pending).toHaveLength(0);
    expect(previewRoster("Yo\nMr_Yo", [], "sc2", names).pending).toHaveLength(2);
    expect(previewRoster("A,broken-country", [], "aoe2", names).problems).toHaveLength(1);
  });
  it("stores UTC, derives day labels and copies a broadcast after its previous end", () => {
    expect(utcTime("2027-04-15T12:30")).toBe("2027-04-15T12:30:00Z");
    expect(clockValue("2027-04-15T12:30:00+02:00")).toBe("2027-04-15T10:30");
    expect(dayLabel("2027-04-15T23:30:00Z")).toContain("15 April");
    const slot = { ...newSlot("2027-04-15"), startsAt: "2027-04-15T23:30:00Z", endsAt: "2027-04-16T00:30:00Z" };
    const next = copySlot(slot);
    expect(next.dayLabel).toContain("16 April");
    expect(next.startsAt).toBe(slot.endsAt);
    expect(next.endsAt).toContain("01:30");
    expect(() => utcTime("2027-02-29T12:00")).toThrow();
  });
});
