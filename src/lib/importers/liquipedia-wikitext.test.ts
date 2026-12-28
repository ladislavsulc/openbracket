import { describe, expect, it } from "vitest";
import { kingOfEuropeMapPool } from "@/lib/aoe2/map-packs";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { TIERS, tournamentInputSchema } from "@/lib/types";
import {
  SAMPLE_KING_OF_EUROPE_WIKITEXT,
  parseLiquipediaWikitext,
  slugify,
} from "./liquipedia-wikitext";

const NOW = new Date("2026-12-08T12:00:00Z");

describe("parseLiquipediaWikitext · King of Europe sample", () => {
  const result = parseLiquipediaWikitext(SAMPLE_KING_OF_EUROPE_WIKITEXT, {
    now: NOW,
  });
  const { draft } = result;

  it("extracts the infobox metadata into a valid draft", () => {
    expect(draft.name).toBe("King of Europe");
    expect(draft.shortName).toBe("King of Europe");
    expect(draft.slug).toBe("king-of-europe");
    expect(draft.game).toBe("aoe2");
    expect(draft.gameVersion).toBe("The Viking Sagas");
    expect(draft.startDate).toBe("2027-01-08");
    expect(draft.endDate).toBe("2027-01-10");
    expect(draft.status).toBe("upcoming");
    expect(draft.prizePoolUsd).toBe(5800);
    expect(draft.isLan).toBe(false);
    expect(draft.location).toBe("Online · World");
    expect(draft.format).toBe("single-elimination");
    expect(draft.qualificationModel).toBe("invitational");
    expect(draft.participantCount).toBe(16);
    expect(tournamentInputSchema.safeParse(draft).success).toBe(true);
  });

  it("normalizes Matcherino, Twitch and YouTube links", () => {
    expect(draft.links.matcherinoId).toBe("227509");
    expect(draft.links.matcherinoUrl).toBe(
      "https://matcherino.com/tournaments/227509/overview"
    );
    expect(draft.links.twitch).toBe("https://twitch.tv/twestaoe");
    expect(draft.links.youtube).toBe("https://youtube.com/@TWestYT");
    expect(draft.links.website).toBe("https://kingofeurope.site/");
  });

  it("imports the current King of Europe pool in order with the correct modes and custom flags", () => {
    expect(draft.mapPool).toEqual(kingOfEuropeMapPool.map(({ name, mode, custom }) => ({ name, mode, custom })));
  });

  it("still recognizes Regicide for other tournaments", () => {
    const { draft } = parseLiquipediaWikitext("{{Infobox league|name=Fort Cup|map1=Fortress|map1mode=reg}}");
    expect(draft.mapPool).toEqual([{ name: "Fortress", mode: "Regicide" }]);
  });

  it("captures organizers, casters and admins", () => {
    expect(draft.organizers).toEqual(["Ladislav Šulc", "Kvetys"]);
    expect(draft.organizerSlug).toBe("ladislav-sulc");
    expect(draft.casters).toEqual(["T-West"]);
    expect(draft.admins).toEqual(["JBR"]);
  });

  it("parses the participant sections with regions", () => {
    expect(draft.participants).toHaveLength(16);
    expect(draft.participants[0]).toMatchObject({
      id: "p1",
      name: "Liereyy",
      region: "Europe",
      confirmed: true,
    });
    expect(draft.participants[7]).toMatchObject({ name: "DauT", region: "Europe" });
    expect(draft.participants[8]).toMatchObject({ name: "Hera", region: "World" });
    expect(draft.participants[15]).toMatchObject({ name: "Nicov", region: "World" });
  });

  it("expands count-based prize pool slots and validates the total", () => {
    expect(draft.prizeDistribution).toEqual([
      { placement: "1st", players: 1, amountUsd: 1500, sharePercent: 25.9 },
      { placement: "2nd", players: 1, amountUsd: 1000, sharePercent: 17.2 },
      { placement: "3rd–4th", players: 2, amountUsd: 600, sharePercent: 10.3 },
      { placement: "5th–8th", players: 4, amountUsd: 325, sharePercent: 5.6 },
      { placement: "9th–16th", players: 8, amountUsd: 100, sharePercent: 1.7 },
    ]);
    expect(result.warnings.join(" ")).not.toMatch(/Prize distribution totals/);
  });

  it("strips markup from the intro paragraph", () => {
    expect(draft.summary).toMatch(
      /^King of Europe is an Age of Empires II 1v1 invitational tournament organized and personally funded by Ladislav Šulc and Kvetys\./
    );
    expect(draft.summary).toMatch(/8–10 January 2027\.$/);
    expect(draft.summary).not.toMatch(/[[\]{}'<]/);
  });

  it("rebuilds the bracket and schedule from {{Bracket}} matches", () => {
    expect(draft.bracket).toHaveLength(4);
    expect(draft.bracket.map((round) => round.title)).toEqual([
      "Round of 16",
      "Quarterfinals",
      "Semifinals",
      "Grand Final",
    ]);
    const [roundOf16, quarterfinals, , grandFinal] = draft.bracket;
    expect(roundOf16?.matches).toHaveLength(8);
    expect(roundOf16?.dateLabel).toBe("Fri 8 Jan · BO3");
    expect(roundOf16?.matches[0]).toMatchObject({
      id: "R1M1",
      roundId: "round-1",
      order: 0,
      bestOf: 3,
      scheduledAt: "2027-01-08T15:30:00Z",
      status: "pending",
      nextMatchId: "R2M1",
      entrantA: { label: "Liereyy", score: null },
      entrantB: { label: "Nicov", score: null },
    });
    expect(quarterfinals?.matches[0]).toMatchObject({
      id: "R2M1",
      entrantA: { label: "TBD" },
      entrantB: { label: "TBD" },
    });
    expect(grandFinal?.matches[0]).toMatchObject({
      id: "R4M1",
      bestOf: 7,
      scheduledAt: "2027-01-10T17:30:00Z",
      note: "Starts 0–0 · First to 4 wins",
    });
    expect(grandFinal?.matches[0]?.nextMatchId).toBeUndefined();

    expect(draft.schedule).toHaveLength(15);
    expect(draft.schedule[0]).toEqual({
      id: "s1",
      dayLabel: "Friday 8 January",
      startsAt: "2027-01-08T12:00:00Z",
      title: "Lewis vs ACCM",
      stage: "Round of 16",
      bestOf: "BO3",
    });
    expect(draft.schedule.at(-1)).toMatchObject({
      startsAt: "2027-01-10T17:30:00Z",
      title: "Grand Final · Match 1",
      stage: "Grand Final",
      bestOf: "BO7",
    });
  });

  it("reports detected templates, raw field counts and transparent warnings", () => {
    for (const name of [
      "Infobox league",
      "SoloPrizePool",
      "Slot",
      "ParticipantTable",
      "ParticipantSection",
      "Bracket",
      "Match",
      "SoloOpponent",
      "Broadcasts",
      "Broadcasts/List",
    ]) {
      expect(result.detectedTemplates).toContain(name);
    }
    expect(result.rawFieldsCount).toBeGreaterThan(100);
    expect(result.warnings).toContain(
      "Ignored infobox fields with no OpenBracket mapping: image, icon, map1image."
    );
    expect(result.warnings.join(" ")).toMatch(/Liquipedia tier "2" ignored/);
    expect(result.warnings.join(" ")).not.toMatch(/No start date|No organizer|No participants/);
  });

  it("feeds the shared tier calculator deterministically", () => {
    const evaluation = calculateTier(draft);
    expect(evaluation.totalScore).toBeGreaterThanOrEqual(0);
    expect(evaluation.totalScore).toBeLessThanOrEqual(100);
    expect(TIERS).toContain(evaluation.tier);
    expect(evaluation.criteria).toHaveLength(5);
    expect(calculateTier(draft)).toEqual(evaluation);
  });
});

describe("parseLiquipediaWikitext · other infoboxes", () => {
  it("maps CS2 aliases and detects an Offline LAN with venue", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{Infobox league",
        "|name=PGL Prague Masters 2027",
        "|shortname=PGL Prague",
        "|game=cs2",
        "|type=Offline",
        "|country=Czechia",
        "|city=Prague",
        "|venue=O2 Arena",
        "|format=Swiss Stage, Single Elimination Playoffs",
        "|sdate=2027-01-22",
        "|edate=2027-01-31",
        "|prizepoolusd=1250000",
        "|organizer=PGL Esports",
        "}}",
        "",
        "'''PGL Prague Masters 2027''' is a sixteen-team arena championship in [[Counter-Strike 2]].",
      ].join("\n"),
      { now: NOW }
    );
    expect(draft.game).toBe("cs2");
    expect(draft.isLan).toBe(true);
    expect(draft.location).toBe("O2 Arena, Prague, Czechia (LAN)");
    expect(draft.format).toBe("swiss-playoffs");
    expect(draft.prizePoolUsd).toBe(1250000);
    expect(draft.summary).toBe(
      "PGL Prague Masters 2027 is a sixteen-team arena championship in Counter-Strike 2."
    );
  });

  it("maps StarCraft II and group-stage playoffs with a LAN flag", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{Infobox league",
        "|name=ESL Pro Tour: Katowice Winter 2026",
        "|game={{starcraft2}}",
        "|type=LAN",
        "|format=Group Stage, Playoffs",
        "|sdate=2026-12-06",
        "|edate=2026-12-09",
        "}}",
        "",
        "The premier StarCraft II arena championship returns to the Spodek.",
      ].join("\n"),
      { now: new Date("2026-12-07T12:00:00Z") }
    );
    expect(draft.game).toBe("sc2");
    expect(draft.isLan).toBe(true);
    expect(draft.format).toBe("groups-playoffs");
    expect(draft.status).toBe("live");
    expect(draft.slug).toBe("esl-pro-tour-katowice-winter-2026");
  });

  it("keeps Online events online and derives completed status from dates", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{Infobox league",
        "|name=Stockholm Winter Cup",
        "|game=dota2",
        "|type=Online",
        "|country=Sweden",
        "|format=8-team Double Elimination bracket",
        "|sdate=2026-11-14",
        "|edate=2026-11-16",
        "}}",
        "",
        "An open Western European Dota 2 cup with full replay archives.",
      ].join("\n"),
      { now: NOW }
    );
    expect(draft.isLan).toBe(false);
    expect(draft.location).toBe("Online · Sweden");
    expect(draft.format).toBe("double-elimination");
    expect(draft.status).toBe("completed");
  });

  it("falls back to the selected game with a warning for unsupported titles", () => {
    const { draft, warnings } = parseLiquipediaWikitext(
      "{{Infobox league|name=FC Winter Cup|game=fifa24|sdate=January 8 - January 10, 2027|edate=2027-01-10}}\nA football console cup.",
      { gameFallback: "valorant", now: NOW }
    );
    expect(draft.game).toBe("valorant");
    expect(warnings.join(" ")).toMatch(/Game "fifa24" is not supported/);
    expect(draft.startDate).toBe("2027-01-08");
  });

  it("parses ParticipantTableSlot entries with flags, seeds and links", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{ParticipantTable",
        "|{{ParticipantTableSlot|Hera|flag=ca|seed=1|team=Team Vitality}}",
        "|{{ParticipantTableSlot|[[Liereyy]]|flag={{flag/at}}|seed=2|link=Liereyy}}",
        "|{{ParticipantTableSlot|TBD}}",
        "}}",
      ].join("\n"),
      { gameFallback: "aoe2", now: NOW }
    );
    expect(draft.participants).toHaveLength(2);
    expect(draft.participants[0]).toMatchObject({
      name: "Hera",
      country: "CA",
      seed: "1",
      team: "Team Vitality",
    });
    expect(draft.participants[1]).toMatchObject({
      name: "Liereyy",
      country: "AT",
      seed: "2",
      profileUrl: "https://liquipedia.net/ageofempires/Liereyy",
    });
  });

  it("reads casters and admins from commentator fields and BroadcasterCard templates", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{Broadcasts",
        "|commentator1={{flag/nl}} [[Tasteless]]",
        "|commentator2=Artosis",
        "}}",
        "{{BroadcasterCard|JBR|role=Admin}}",
        "{{CasterCard|RotterdaM|role=Analyst}}",
      ].join("\n"),
      { now: NOW }
    );
    expect(draft.casters).toEqual(["Tasteless", "Artosis", "RotterdaM"]);
    expect(draft.admins).toEqual(["JBR"]);
  });

  it("handles explicit place Slots without double-counting", () => {
    const { draft, warnings } = parseLiquipediaWikitext(
      [
        "{{Infobox league|name=Katowice Cup|game=sc2|prizepoolusd=1500|sdate=2026-12-01|edate=2026-12-03}}",
        "A small StarCraft II cup for the sample.",
        "{{PrizePool",
        "|{{Slot|place=1|usdprize=1,000|Serral}}",
        "|{{Slot|place=3-4|usdprize=250|count=2}}",
        "}}",
      ].join("\n"),
      { now: NOW }
    );
    expect(draft.prizeDistribution).toEqual([
      { placement: "1st", players: 1, amountUsd: 1000, sharePercent: 66.7 },
      { placement: "3rd–4th", players: 2, amountUsd: 250, sharePercent: 16.7 },
    ]);
    expect(warnings.join(" ")).not.toMatch(/Prize distribution totals/);
  });

  it("flags a prize distribution that disagrees with the prize pool", () => {
    const { warnings } = parseLiquipediaWikitext(
      "{{Infobox league|name=Broken Cup|game=cs2|prizepoolusd=2000|sdate=2026-12-01|edate=2026-12-02}}\nA cup.\n{{PrizePool|{{Slot|place=1|usdprize=500}}}}",
      { now: NOW }
    );
    expect(warnings.join(" ")).toMatch(/Prize distribution totals US\$500/);
  });

  it("parses completed and live matches with scores, seeds and countries", () => {
    const { draft } = parseLiquipediaWikitext(
      [
        "{{Bracket|Bracket/4",
        "|R1M1={{Match|date=January 8, 2027 - 15:30 {{Abbr/GMT}}|bestof=5|opponent1={{SoloOpponent|Serral|flag=fi|seed=1}}|opponent2={{SoloOpponent|Solar|flag=kr}}|score1=3|score2=1|winner=1}}",
        "|R1M2={{Match|date=January 8, 2027 - 12:00 {{Abbr/GMT}}|bestof=5|opponent1={{SoloOpponent|Maru}}|opponent2={{SoloOpponent|Dark}}|score1=2|score2=2|live=yes|twitch=esl_sc2}}",
        "|R2M1={{Match|date=January 10, 2027 - 17:00 {{Abbr/GMT}}|bestof=7|opponent1={{SoloOpponent|}}|opponent2={{SoloOpponent|}}}}",
        "}}",
      ].join("\n"),
      { now: NOW }
    );
    expect(draft.bracket.map((round) => round.title)).toEqual(["Semifinals", "Grand Final"]);
    const [semis, final] = draft.bracket;
    expect(semis?.matches[0]).toMatchObject({
      id: "R1M1",
      status: "completed",
      nextMatchId: "R2M1",
      entrantA: { label: "Serral", seed: "1", country: "FI", score: 3, winner: true },
      entrantB: { label: "Solar", country: "KR", score: 1, winner: false },
    });
    expect(semis?.matches[1]).toMatchObject({
      status: "live",
      streamUrl: "https://twitch.tv/esl_sc2",
      entrantA: { label: "Maru", score: 2 },
      entrantB: { label: "Dark", score: 2 },
    });
    expect(final?.matches[0]).toMatchObject({
      id: "R2M1",
      bestOf: 7,
      entrantA: { label: "TBD" },
    });
    expect(final?.matches[0]?.nextMatchId).toBeUndefined();
    expect(draft.schedule.map((slot) => slot.startsAt)).toEqual([
      "2027-01-08T12:00:00Z",
      "2027-01-08T15:30:00Z",
      "2027-01-10T17:00:00Z",
    ]);
    expect(draft.schedule.map((slot) => slot.streamChannel)).toEqual(["esl_sc2", undefined, undefined]);
    expect(tournamentInputSchema.safeParse(draft).success).toBe(true);
  });

  it("returns a safe, valid draft with warnings for arbitrary text", () => {
    const { draft, warnings, detectedTemplates } = parseLiquipediaWikitext("hello world", { now: NOW });
    expect(draft.name).toBe("Imported Tournament");
    expect(draft.slug).toBe("imported-tournament");
    expect(draft.game).toBe("aoe2");
    expect(draft.startDate).toBe("2026-12-08");
    expect(draft.participants).toEqual([]);
    expect(draft.bracket).toEqual([]);
    expect(detectedTemplates).toEqual([]);
    expect(warnings.join(" ")).toMatch(/No \{\{Infobox league\}\}/);
    expect(tournamentInputSchema.safeParse(draft).success).toBe(true);
  });

  it("swaps reversed dates and reports non-USD prize pools", () => {
    const { draft, warnings } = parseLiquipediaWikitext(
      "{{Infobox league|name=Time Warp Open|game=valorant|prizepool=€500|sdate=2027-01-10|edate=2027-01-08}}\nA reversed timeline cup.",
      { now: NOW }
    );
    expect(draft.startDate).toBe("2027-01-08");
    expect(draft.endDate).toBe("2027-01-10");
    expect(draft.prizePoolUsd).toBe(0);
    expect(warnings.join(" ")).toMatch(/swapped/);
    expect(warnings.join(" ")).toMatch(/not in USD/);
  });
});

describe("slugify", () => {
  it("produces clean kebab-case slugs with accent folding", () => {
    expect(slugify("Reykjavík Off-Season Invitational")).toBe("reykjavik-off-season-invitational");
    expect(slugify("  Red Bull Wololo: Citadel -- 2026! ")).toBe("red-bull-wololo-citadel-2026");
    expect(slugify("!!!")).toBe("imported-tournament");
    expect(slugify("x".repeat(120))).toHaveLength(96);
    expect(slugify("Ladislav Šulc")).toBe("ladislav-sulc");
  });
});
