import YAML from "yaml";
import { describe, expect, it } from "vitest";
import { SEED_TOURNAMENTS } from "@/db/seed-data";
import { TIER_FORMULA_VERSION, calculateTier } from "@/lib/rules/tier-calculator";
import type { TournamentInput, TournamentRecord } from "@/lib/types";
import {
  escapeIcalText,
  exportCalendarIcal,
  exportTournamentIcal,
  exportTournamentJson,
  exportTournamentMarkdown,
  exportTournamentYaml,
  foldIcalLine,
  icalOctetLength,
  toIcalUtc,
} from "./tournament-export";

function toRecord(
  input: TournamentInput,
  overrides: Partial<TournamentRecord> = {}
): TournamentRecord {
  const evaluation = calculateTier(input);
  return {
    ...input,
    id: `rec-${input.slug}`,
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function requireSeed(slug: string): TournamentInput {
  const match = SEED_TOURNAMENTS.find((entry) => entry.slug === slug);
  if (!match) {
    throw new Error(`Missing seed tournament ${slug}`);
  }
  return match;
}

const EXPORTED_AT = "2026-12-08T00:00:00.000Z";
const koe = toRecord(requireSeed("king-of-europe-2027"));
const kungFuCup = toRecord(requireSeed("kung-fu-cup-2026-grand-finals"));
const dreamLeagueInput = requireSeed("dreamleague-season-30");
const dreamLeagueAllDay = toRecord(dreamLeagueInput, { schedule: [] });

describe("exportTournamentJson", () => {
  const json = exportTournamentJson(koe, { exportedAt: EXPORTED_AT });

  it("wraps the record in an OpenBracket schema envelope", () => {
    const parsed = JSON.parse(json) as {
      openbracket: Record<string, unknown>;
      tournament: TournamentRecord;
    };
    expect(parsed.openbracket).toEqual({
      schemaVersion: 1,
      tierFormulaVersion: TIER_FORMULA_VERSION,
      exportedAt: EXPORTED_AT,
      documentation: "https://openbrackets.org/api-docs",
      generator: "OpenBracket",
    });
    expect(parsed.tournament.slug).toBe("king-of-europe-2027");
    expect(parsed.tournament.computedTier).toBe(koe.computedTier);
    expect(parsed.tournament.mapPool).toHaveLength(9);
    expect(parsed.tournament.schedule).toHaveLength(7);
  });

  it("is pretty-printed, stable and newline-terminated", () => {
    expect(json.endsWith("\n")).toBe(true);
    expect(json).toContain('\n  "openbracket": {\n    "schemaVersion": 1,');
    expect(exportTournamentJson(koe, { exportedAt: EXPORTED_AT })).toBe(json);
    expect(JSON.parse(json)).not.toHaveProperty("tournament.logoSvg", undefined);
  });
});

describe("exportTournamentYaml", () => {
  const yaml = exportTournamentYaml(koe, { exportedAt: EXPORTED_AT });

  it("mirrors the JSON envelope so both formats round-trip identically", () => {
    expect(yaml.startsWith("# OpenBracket tournament export · schema v1")).toBe(true);
    expect(yaml).toContain(`# King of Europe 2027 (king-of-europe-2027) · ${koe.computedTier}-Tier, ${koe.tierScore}/100`);
    expect(yaml).toContain("\n---\nopenbracket:\n  schemaVersion: 1\n");
    expect(YAML.parse(yaml)).toEqual(JSON.parse(exportTournamentJson(koe, { exportedAt: EXPORTED_AT })));
  });

  it("keeps long strings on a single line for clean git diffs", () => {
    const summaryLine = yaml.split("\n").find((line) => line.trimStart().startsWith("summary:"));
    expect(summaryLine).toBeDefined();
    expect(summaryLine).toContain(koe.summary);
    expect(yaml).toContain("name: King of Europe 2027\n");
    expect(yaml).toContain('exportedAt: "2026-12-08T00:00:00.000Z"');
    expect(yaml.endsWith("\n")).toBe(true);
  });
});

describe("exportTournamentMarkdown", () => {
  const md = exportTournamentMarkdown(koe);

  it("emits YAML frontmatter with the deterministic tier", () => {
    expect(md.startsWith('---\nslug: "king-of-europe-2027"\nname: "King of Europe 2027"\n')).toBe(true);
    expect(md).toContain(`tier: "${koe.computedTier}"\ntierScore: ${koe.tierScore}\ntierFormulaVersion: "${TIER_FORMULA_VERSION}"`);
    expect(md).toContain("organizers:\n  - \"Ladislav Šulc\"\n  - \"Kvetys\"\n");
    expect(md).toContain("\n  matcherinoId: \"227509\"\n  matcherinoUrl: \"https://matcherino.com/tournaments/227509/overview\"");
    expect(md).toContain("\n---\n\n# King of Europe 2027\n\n> ");
  });

  it("renders the metadata table, participants and map pool", () => {
    expect(md).toContain("| Game | Age of Empires II: DE (The Viking Sagas) |");
    expect(md).toContain("| Location | Online · Global |");
    expect(md).toContain("| Prize pool | US$5,800 (crowdfunding goal US$15,000) |");
    expect(md).toContain("| Participants | 16 (16 listed) · 15 top-ranked |");
    expect(md).toContain("## Participants");
    expect(md).toContain("| E1 | Liereyy | AT | — | Europe | Yes |");
    expect(md).toContain("| W8 | Nicov | AR | — | The World | Yes |");
    expect(md).toContain("## Map Pool");
    expect(md).toContain("| 1 | Vítkov Ridge | Random Map | Yes | Open land · Ridge fortress |");
    expect(md).toContain("| 7 | Mauerfall | Random Map | Yes | Open · Divided road |");
    expect(md).toContain("| 9 | Thames | Random Map | — | Water · River crossing |");
  });

  it("renders prize distribution, schedule, bracket summary and links", () => {
    expect(md).toContain("## Prize Distribution");
    expect(md).toContain("| 1st | 1 | US$1,500 (US$1,500 each) | — |");
    expect(md).toContain("| **Total** | 16 | **US$5,800** | |");
    expect(md).toContain("## Schedule");
    expect(md).toContain("| Friday 8 January | 2027-01-08 12:00:00 UTC | — | Lewis vs ACCM · TaToH vs Sora Kuma | Round of 16 | BO3 | twestaoe |");
    expect(md).toContain("## Bracket");
    expect(md).toContain("### Round of 16\n\n_Fri 8 Jan · BO3 · 8 matches_");
    expect(md).toContain("| 1 | Liereyy | – | Nicov | pending | 2027-01-08 15:30:00 UTC | QF-1 | — |");
    expect(md).toContain("| 1 | Winner SF-1 | – | Winner SF-2 | pending | 2027-01-10 17:30:00 UTC | — | Starts 0–0 · First to 4 wins |");
    expect(md).toContain("## Special Rules\n\n- Use standard 1v1 Random Map (Conquest) for all nine maps.");
    expect(md).toContain("Europe and the World currently have 25 civilizations each.");
    expect(md).toContain("- Default 3D terrain required for all players; flat green/2D terrain mods prohibited.\n");
    expect(md).toContain("## Links\n\n- website: https://kingofeurope.site/\n- matcherinoId: 227509");
    expect(md).toContain(`- OpenBracket: https://openbrackets.org/tournaments/king-of-europe-2027`);
  });

  it("bolds match winners and handles missing sections", () => {
    const completed = exportTournamentMarkdown(kungFuCup);
    expect(completed).toContain("| 1 | **Solar** | 3–2 | Classic | completed |");
    const bare = exportTournamentMarkdown(
      toRecord(dreamLeagueInput, {
        participants: [],
        mapPool: [],
        prizeDistribution: [],
        schedule: [],
        bracket: [],
        specialRules: [],
        links: {},
      })
    );
    expect(bare).toContain("_No participants listed._");
    expect(bare).toContain("_No map pool published._");
    expect(bare).toContain("_US$750,000 prize pool; placement breakdown not published._");
    expect(bare).toContain("_No bracket rounds published._");
    expect(bare).toContain("links:\n  {}\n");
    expect(bare).toContain("## Links\n\n- OpenBracket: https://openbrackets.org/tournaments/dreamleague-season-30");
  });
});

describe("exportTournamentIcal · schedule slots", () => {
  const ical = exportTournamentIcal(koe, "https://openbrackets.org/");

  it("is a CRLF-only RFC 5545 calendar with folded lines", () => {
    expect(ical.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ical.endsWith("END:VCALENDAR\r\n"));
    expect(ical.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const line of ical.split("\r\n")) {
      expect(icalOctetLength(line)).toBeLessThanOrEqual(75);
    }
    expect(ical).toContain("\r\n ");
    expect(ical.match(/END:VCALENDAR/g)).toHaveLength(1);
    expect(ical).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
  });

  it("describes the calendar and emits one VEVENT per slot", () => {
    expect(ical).toContain("VERSION:2.0\r\nPRODID:-//OpenBracket//Esports Calendar//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n");
    expect(ical).toContain("X-WR-CALNAME:King of Europe 2027 · OpenBracket\r\n");
    expect(ical).toContain("X-WR-CALDESC:1 esports tournament · https://openbrackets.org\r\n");
    expect(ical.match(/BEGIN:VEVENT/g)).toHaveLength(7);
    expect(ical).toContain("UID:king-of-europe-2027-s1@openbrackets.org\r\n");
    expect(ical).toContain("DTSTART:20270108T120000Z\r\n");
    expect(ical).toContain("DURATION:PT2H\r\n");
    expect(ical).not.toContain("DTSTART;VALUE=DATE");
  });

  it("escapes text, links to the tournament and tags the game", () => {
    expect(ical).toContain("SUMMARY:King of Europe 2027 · Lewis vs ACCM · TaToH vs Sora Kuma\r\n");
    expect(ical).toContain("LOCATION:https://twitch.tv/twestaoe\r\n");
    expect(ical).toContain("URL:https://openbrackets.org/tournaments/king-of-europe-2027\r\n");
    expect(ical).toContain("STATUS:CONFIRMED\r\nTRANSP:OPAQUE\r\n");
    expect(ical).toContain("CATEGORIES:Esports,Age of Empires II: DE\r\n");
    expect(ical).toContain("DESCRIPTION:King of Europe 2027 — Age of Empires II: DE · ");
    const unfolded = ical.replaceAll("\r\n ", "");
    expect(unfolded).toMatch(/\\nLewis vs ACCM · TaToH vs Sora Kuma · Round of 16 · BO3\\nPrize pool: US\$5\\,800\\nhttps:\/\/openbrackets\.org\/tournaments\/king-of-europe-2027\r\nLOCATION/);
  });

  it("uses DTEND when a slot has an end, DURATION otherwise, and skips invalid slots", () => {
    const special = toRecord(dreamLeagueInput, {
      name: "DreamLeague Season 30, Europe; Tier 1",
      summary: "A; B, C \\ D",
      schedule: [
        { id: "a", dayLabel: "Wednesday 9 December", startsAt: "2026-12-09T15:00:00Z", endsAt: "2026-12-09T17:30:00Z", title: "Semifinal 1", stage: "Semifinals", bestOf: "BO3", streamChannel: "esl_dota2" },
        { id: "b", dayLabel: "Thursday 10 December", startsAt: "not-a-date", title: "Broken slot" },
        { id: "c", dayLabel: "Sunday 13 December", startsAt: "2026-12-13T17:00:00.000Z", endsAt: "2026-12-13T16:00:00Z", title: "Grand Final", bestOf: "BO5" },
      ],
    });
    const out = exportTournamentIcal(special);
    expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(out).toContain("SUMMARY:DreamLeague Season 30\\, Europe\\; Tier 1 · Semifinal 1\r\n");
    expect(out).toContain("DTSTART:20261209T150000Z\r\nDTEND:20261209T173000Z\r\n");
    expect(out).toContain("UID:dreamleague-season-30-a@openbrackets.org\r\n");
    expect(out).toContain("DTSTART:20261213T170000Z\r\nDURATION:PT3H\r\n");
    expect(out).toContain("SUMMARY:DreamLeague Season 30\\, Europe\\; Tier 1 · Grand Final\r\n");
  });
});

describe("exportTournamentIcal · multi-day fallback", () => {
  const ical = exportTournamentIcal(dreamLeagueAllDay);

  it("emits an all-day VEVENT with an exclusive DTEND", () => {
    expect(ical.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ical).toContain("UID:dreamleague-season-30@openbrackets.org\r\n");
    expect(ical).toContain("DTSTART;VALUE=DATE:20261202\r\nDTEND;VALUE=DATE:20261214\r\n");
    expect(ical).toContain("SUMMARY:DreamLeague Season 30 · Dota 2\r\n");
    expect(ical).toContain("LOCATION:Online · Europe\r\n");
    expect(ical).toContain("STATUS:CONFIRMED\r\nTRANSP:TRANSPARENT\r\nCATEGORIES:Esports,Dota 2\r\n");
    expect(ical).not.toContain("DTSTART:2026");
  });

  it("cancels cancelled tournaments and tolerates reversed dates", () => {
    const cancelled = exportTournamentIcal(
      toRecord(dreamLeagueInput, { schedule: [], status: "cancelled", endDate: "2026-12-01" })
    );
    expect(cancelled).toContain("STATUS:CANCELLED");
    expect(cancelled).toContain("DTSTART;VALUE=DATE:20261202\r\nDTEND;VALUE=DATE:20261203\r\n");
  });
});

describe("exportCalendarIcal", () => {
  const feed = exportCalendarIcal([koe, dreamLeagueAllDay], "AoE2 & Dota 2 Feed", "https://example.org/");

  it("merges tournaments into one subscribable VCALENDAR", () => {
    expect(feed.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(feed.endsWith("END:VCALENDAR\r\n"));
    expect(feed.match(/BEGIN:VCALENDAR|END:VCALENDAR/g)).toHaveLength(2);
    expect(feed).toContain("X-WR-CALNAME:AoE2 & Dota 2 Feed\r\n");
    expect(feed).toContain("X-WR-CALDESC:2 esports tournaments · https://example.org\r\n");
    expect(feed.match(/BEGIN:VEVENT/g)).toHaveLength(8);
    expect(feed).toContain("UID:king-of-europe-2027-s7@openbrackets.org\r\n");
    expect(feed).toContain("UID:dreamleague-season-30@openbrackets.org\r\n");
    expect(feed).toContain("URL:https://example.org/tournaments/dreamleague-season-30\r\n");
  });

  it("falls back to the default title and base URL", () => {
    const out = exportCalendarIcal([]);
    expect(out).toContain("X-WR-CALNAME:OpenBracket Esports Calendar\r\n");
    expect(out).toContain("X-WR-CALDESC:0 esports tournaments · https://openbrackets.org\r\n");
    expect(out).not.toContain("BEGIN:VEVENT");
  });
});

describe("iCal injection hardening", () => {
  const injected = toRecord(dreamLeagueInput, {
    name: "Cup\r\nX-Injected: yes\r\nBEGIN:VALARM\r\nTRIGGER:-PT15M",
    schedule: [
      {
        id: "s1\r\nX-Slot-Evil: 1\r\n",
        dayLabel: "Wednesday 9 December\r\nX-Day-Evil: 1",
        startsAt: "2026-12-09T15:00:00Z",
        title: "Semifinal\nX-Title-Evil: 1",
        stage: "SF\rX-Stage-Evil: 1",
        bestOf: "BO3\r\nX-BestOf-Evil: 1",
        streamChannel: "esl\r\nX-Stream-Evil: 1",
      },
      { id: "s2\u0000\u000B\u001F\u007F", dayLabel: "Day 2", startsAt: "2026-12-10T15:00:00Z", title: "Final" },
    ],
  });
  const ical = exportTournamentIcal(injected);
  const propertyLines = ical.split("\r\n").filter((line) => line !== "" && !line.startsWith(" "));
  const KNOWN_PROPERTIES = new Set([
    "BEGIN", "END", "VERSION", "PRODID", "CALSCALE", "METHOD", "X-WR-CALNAME",
    "X-WR-TIMEZONE", "X-WR-CALDESC", "UID", "DTSTAMP", "DTSTART", "DTEND",
    "DURATION", "SUMMARY", "DESCRIPTION", "LOCATION", "URL", "STATUS", "TRANSP", "CATEGORIES",
  ]);

  it("cannot inject a second property or component through slot ids, names, or labels", () => {
    expect(propertyLines.map((line) => line.split(/[:;]/)[0]).every((name) => KNOWN_PROPERTIES.has(name ?? ""))).toBe(true);
    expect(ical).not.toMatch(/\r\n(?:X-[A-Za-z]+-?[Ee]vil|X-Injected|BEGIN:VALARM|END:VALARM|TRIGGER)/);
    expect(ical.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ical.match(/END:VEVENT/g)).toHaveLength(2);
    expect(propertyLines.filter((line) => /^(BEGIN|END):VALARM|^TRIGGER/.test(line))).toEqual([]);
    expect(propertyLines.filter((line) => /^UID:/.test(line))).toHaveLength(2);
    for (const line of ical.split("\r\n")) {
      expect(icalOctetLength(line)).toBeLessThanOrEqual(75);
    }
  });

  it("strips controls from UID components and escapes text line breaks as literal \\n", () => {
    const unfolded = ical.replaceAll("\r\n ", "");
    expect(unfolded).toContain("UID:dreamleague-season-30-s1X-Slot-Evil: 1@openbrackets.org\r\n");
    expect(unfolded).toContain("UID:dreamleague-season-30-s2@openbrackets.org\r\n");
    expect(unfolded).toContain("SUMMARY:Cup\\nX-Injected: yes\\nBEGIN:VALARM\\nTRIGGER:-PT15M · Semifinal\\nX-Title-Evil: 1\r\n");
    expect(unfolded).toContain("LOCATION:https://twitch.tv/esl\\nX-Stream-Evil: 1\r\n");
    expect(unfolded).toContain(`DESCRIPTION:Cup\\nX-Injected: yes\\nBEGIN:VALARM\\nTRIGGER:-PT15M — Dota 2 · ${injected.computedTier}-Tier (${injected.tierScore}/100)\\nSemifinal\\nX-Title-Evil: 1 · SF\\nX-Stage-Evil: 1 · BO3\\nX-BestOf-Evil: 1\\nPrize pool: US$750\\,000\\n`);
    expect(ical.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("normalizes every line-break form and drops forbidden controls in escapeIcalText", () => {
    expect(escapeIcalText("a\r\nb\rc\nd")).toBe("a\\nb\\nc\\nd");
    expect(escapeIcalText("a\r")).toBe("a\\n");
    expect(escapeIcalText("x\u0000\u000B\u000C\u000E\u001F\u007Fy\tz")).toBe("xy\tz");
    expect(escapeIcalText("a\\\r\nb;c,d")).toBe("a\\\\\\nb\\;c\\,d");
    expect(escapeIcalText("a\u0000\u0008b")).toBe("ab");
  });
});

describe("iCal primitives", () => {
  it("escapes TEXT values per RFC 5545", () => {
    expect(escapeIcalText("a,b;c\nd\\e")).toBe("a\\,b\\;c\\nd\\\\e");
    expect(escapeIcalText("Plain text: ok")).toBe("Plain text: ok");
  });

  it("folds lines at 75 octets without splitting multibyte characters", () => {
    expect(foldIcalLine("SHORT")).toBe("SHORT");
    expect(foldIcalLine(`SUMMARY:${"x".repeat(100)}`)).toBe(`SUMMARY:${"x".repeat(67)}\r\n ${"x".repeat(33)}`);
    const folded = foldIcalLine(`DESCRIPTION:${"Š".repeat(80)}`);
    const segments = folded.split("\r\n");
    expect(segments).toHaveLength(3);
    expect(segments[0]).toBe(`DESCRIPTION:${"Š".repeat(31)}`);
    expect(segments[1]).toBe(` ${"Š".repeat(37)}`);
    expect(segments[2]).toBe(` ${"Š".repeat(12)}`);
    for (const segment of segments) expect(icalOctetLength(segment)).toBeLessThanOrEqual(75);
  });

  it("formats UTC instants", () => {
    expect(toIcalUtc(new Date("2027-01-08T12:00:00Z"))).toBe("20270108T120000Z");
    expect(icalOctetLength("abŠ😀")).toBe(8);
  });
});
