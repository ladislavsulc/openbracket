import { afterEach, describe, expect, it, vi } from "vitest";
import { dateLeads, dateCheckPath } from "./date-leads";
import { searchCatalog } from "./client";
import { seriesByEvent, seriesByNotice } from "./tournament-series";
import { events } from "./catalog";
import { byListing, gameCalendar, listings, listingPath } from "./listings";
import { listingReview } from "./coverage";
import { asNative, period } from "./calendar";
import { calendarLines, singleCalendar } from "./ical";
import { fromListing } from "../studio/draft";
import { GET } from "@/app/api/v1/aoe2/calendar.ics/route";
import { listTournaments } from "@/db/repository";
import type { TournamentRecord } from "@/lib/types";

vi.mock("@/db/repository", () => ({ listTournaments: vi.fn(async () => []) }));
afterEach(() => vi.unstubAllEnvs());

describe("organizer and community calendars", () => {
  const league = byListing.get("aoe2germany-2v2-season-8")!;
  const show = byListing.get("osv-etpr-2026")!;
  const calendar = gameCalendar(events, []);
  const stamp = "20261212T000000Z";

  it("keeps conflicting dates searchable without adding them to a subscription", () => {
    const index = { asOf: "2026-12-13", players: [], events, listings, civs: [] };
    const download = calendar.flatMap((row) => calendarLines(row, stamp)).join("\n");
    expect(new Set(dateLeads.map((row) => row.slug)).size).toBe(dateLeads.length);
    for (const lead of dateLeads) {
      const [a, b] = lead.reports;
      expect(a.date).not.toEqual(b.date);
      expect(new URL(a.href).host).not.toEqual(new URL(b.href).host);
      expect(byListing.has(lead.slug)).toBe(false);
      for (const report of lead.reports) {
        expect(report.href).toMatch(/^https:\/\//);
        expect(new Date(report.date).toISOString().slice(0, 10)).toBe(report.date);
      }
      expect(download).not.toContain(lead.name);
      expect(calendar.some((row) => row.name === lead.name)).toBe(false);
      expect(searchCatalog(index, lead.name)[0]).toMatchObject({
        label: lead.name,
        href: dateCheckPath(lead),
        hint: lead.field + " to confirm",
      });
    }
  });

  it("links the Gold qualifier to its results once, outside the main league titles", () => {
    const qualifier = "t90-titans-league-6-gold-replacement-qualifier";
    const item = byListing.get(qualifier)!;
    const group = seriesByEvent.get(923)!;
    expect(group?.slug).toBe("t90-titans-league");
    expect(group.other).toContain(923);
    expect(group.main).not.toContain(923);
    expect(group.notices).not.toContain(qualifier);
    const rows = calendar.filter((row) => row.listing === qualifier || row.eloId === 923);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      listing: qualifier,
      eloId: 923,
      href: "/games/aoe2/tournaments/923",
      start: "2026-12-12",
      end: "2026-12-20",
    });
    const index = { asOf: "2026-12-23", players: [], events, listings, civs: [] };
    expect(searchCatalog(index, item.name).map((hit) => hit.href)).toEqual([rows[0].href]);
    expect(item.supportingSource?.href).toMatch(/^https:\/\/www.youtube.com\//);
  });

  it("keeps all five winter Rusaoc dates untimed", () => {
    const dates = ["2026-12-19", "2027-01-09", "2027-01-16", "2027-01-23", "2027-01-30"];
    dates.forEach((start, i) => {
      const slug = "rusaoc-cup-" + (196 + i);
      const event = calendar.find((row) => row.listing === slug)!;
      expect(seriesByNotice.get(slug)?.slug).toEqual("rusaoc-cup");
      expect(event).toMatchObject({ start, end: start });
      expect(event.time).toBeUndefined();
      expect(calendarLines(event, stamp)).toContain("DTSTART;VALUE=DATE:" + start.replaceAll("-", ""));
    });
  });

  it("keeps a new archive record separate until its link to an announcement is reviewed", () => {
    const event = {
      id: 99999,
      name: show.name,
      start: show.start,
      end: show.end,
      path: "/tournament/99999/Showmatch",
      state: "incomplete",
      series: null,
      roster: [],
      checked: null,
    };
    const rows = gameCalendar([event], []).filter((row) => row.name === show.name);
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.listing === show.slug)?.href).toBe(listingPath(show));
    const archive = rows.find((row) => row.eloId === event.id)!;
    expect(archive.href).toBe("/games/aoe2/tournaments/99999");
    expect(archive.listing).toBeUndefined();
  });

  it("uses unique stable pages and resolves the source for every announced stage", () => {
    expect(byListing.size).toBe(listings.length);
    for (const item of listings) {
      expect(item.source).toMatch(/^https:\/\//);
      expect(item.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(item.end).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
      expect(item.start.slice(0, item.end.length) <= item.end).toBe(true);
      if (item.related) expect(byListing.has(item.related)).toBe(true);
      if (item.archive) expect(events.some((e) => e.id === item.archive)).toBe(true);
      const rows = calendar.filter((row) => row.listing === item.slug);
      expect(rows).toHaveLength(1);
      expect(rows[0].href).toBe(listingPath(item));
    }
  });

  it("merges the organizer bracket with both official dates and archive results", () => {
    const row = calendar.find((row) => row.eloId === 915)!;
    const native = {
      ...row,
      href: "/tournaments/the-garrison-2026",
      slug: "the-garrison-2026",
      verified: true,
      series: null,
      eloId: undefined,
      listing: undefined,
      kind: undefined,
      format: "Groups + playoffs",
    };
    const merged = gameCalendar(events, [native]).filter(
      (r) => r.listing === "the-garrison-2026" || r.eloId === 915,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ href: native.href, kind: "official", format: native.format, series: 14 });
  });

  it("does not invent a finish date for a monthly estimate", () => {
    const row = calendar.find((row) => row.listing === league.slug)!;
    expect(period(row, "2027-01-31")).toBe("current");
    expect(period(row, "2027-02-01")).toBe("past");
    expect(calendarLines(row, stamp)).toEqual(
      expect.arrayContaining([
        "DTSTART;VALUE=DATE:20261116",
        "DTEND;VALUE=DATE:20261117",
        "SUMMARY:" + row.name + " · Starts",
      ]),
    );
    expect(fromListing(league, "2027-01-03")).toMatchObject({
      startDate: league.start,
      endDate: "",
      links: { website: league.source },
    });
  });

  it("preserves the UTC opening time and leaves duration unknown", () => {
    const row = calendar.find((row) => row.listing === show.slug)!;
    const lines = calendarLines(row, stamp);
    expect(lines).toContain("DTSTART:20261220T170000Z");
    expect(lines.some((line) => /^(DTEND|DURATION)/.test(line))).toBe(false);
    expect(fromListing(show, "2026-12-10")).toMatchObject({
      participantCount: 2,
      schedule: [{ startsAt: "2026-12-20T17:00:00Z" }],
    });
    const text = singleCalendar({ ...row, name: "Dúo".repeat(90) + "\r\nX-ESCAPED:1" });
    expect(text.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(text).not.toContain("\r\nX-ESCAPED:");
  });

  it("keeps editorial detail dates separate from rolling calendar checks", () => {
    const item = { ...league, checked: "2027-01-30", detailsChecked: "2027-01-28" };
    expect(listingReview([item], "2027-01-29")).toEqual([]);
    expect(listingReview([item], "2027-01-30")[0].reason).toBe("Check event details");
    expect(listingReview([item], "2027-02-01")[0].reason).toBe("Confirm final dates");
    expect(listingReview([{ ...item, detailsChecked: "2027-02-02" }], "2027-02-10")).toEqual([]);
  });

  it("keeps an unreviewed host separate when the submitted slug, dates and tournament source all match", () => {
    const item = byListing.get("the-garrison-2026")!;
    const event = events.find((e) => e.id === 915)!;
    const t = {
      ...fromListing(item, "2026-12-12"),
      name: event.name,
      id: "other",
      verifiedOrganizer: false,
      links: { aoeEloUrl: "https://aoe-elo.com" + event.path },
    } as TournamentRecord;
    const entry = asNative(t);
    expect(entry.eloId).toBeUndefined();
    expect(entry.sourceEventId).toBe(915);
    const rows = gameCalendar(events, [entry]);
    expect(rows.find((r) => r.listing === item.slug)?.href).toBe("/games/aoe2/tournaments/915");
    expect(rows.find((r) => r.slug === t.slug)).toMatchObject({
      name: t.name,
      sourceEventId: 915,
      verified: false,
    });
    expect(rows.find((r) => r.slug === t.slug)?.listing).toBeUndefined();
    expect(rows.filter((r) => r.eloId === 915)).toHaveLength(1);
    expect(
      asNative({
        ...t,
        slug: "nacho-s-fast-speed",
        name: "Nacho's Fast Speed",
        links: {},
        startDate: "2026-11-30",
        endDate: "2026-12-20",
      }).eloId,
    ).toBeUndefined();
  });

  it("uses matching UIDs and all-day spans in the subscription and single download", async () => {
    vi.stubEnv("OPENBRACKET_RENDER_DAY", "2026-12-12");
    const duo = calendar.find((row) => row.listing === "duo-competition-2027")!;
    const expected = calendarLines(duo, stamp);
    expect(expected).toContain("DTEND;VALUE=DATE:20270330");
    const response = await GET();
    expect(response.status).toBe(200);
    const text = (await response.text()).replaceAll("\r\n ", "");
    expect(text).toContain(expected.join("\r\n"));
    expect(text).toContain("DTSTART:20261220T170000Z");
    expect(text.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(text.match(/END:VCALENDAR/g)).toHaveLength(1);
    expect(text).not.toContain("UID:elo-915@");
    const item = byListing.get("duo-competition-2027")!;
    const candidate = {
      ...fromListing(item, "2026-12-12"),
      tierScore: 0,
      computedTier: "C",
      verifiedOrganizer: false,
    } as TournamentRecord;
    vi.mocked(listTournaments).mockResolvedValueOnce([candidate]);
    const separate = await (await GET()).text();
    expect(separate).toContain("UID:listing-duo-competition-2027@");
    expect(separate).toContain("UID:duo-competition-2027@");
    vi.mocked(listTournaments).mockResolvedValueOnce([{ ...candidate, verifiedOrganizer: true }]);
    const merged = await (await GET()).text();
    expect(merged).not.toContain("UID:listing-duo-competition-2027@");
    expect(merged).toContain("UID:duo-competition-2027@");
  });
});
