import type { Listing } from "./listings";
import { deLaunch } from "./eras";
import type { Competition, Competitor } from "./catalog";

const dayMs = 86_400_000;

export function ageDays(today: string, value: string | null | undefined) {
  const age = value && Date.parse(today.slice(0, 10)) - Date.parse(value.slice(0, 10));
  return typeof age === "number" && Number.isFinite(age) ? Math.floor(age / dayMs) : Infinity;
}

// A historical event that closed after its last check still needs one final
// pass. Future events with no results and zero-series records are legitimate.
export function reviewReason(event: Competition, today: string): string | null {
  if (event.placement === "conflict") return "Final disagrees with standings";
  if (event.pendingDates) return "Series date outside event window";
  if (!event.checked) return "Roster missing";
  if (event.start <= today && !event.resultsChecked) return "Results unchecked";
  if (event.recorded != null && event.series != null && event.recorded !== event.series)
    return "Series count changed";
  if (event.end < today && event.resultsChecked && event.resultsChecked <= event.end)
    return "Recheck after final";
  const recent = ageDays(today, event.end) <= 7 && ageDays(event.start, today) <= 7;
  if (
    recent &&
    (ageDays(today, event.checked) > 0 || (event.start <= today && ageDays(today, event.resultsChecked) > 0))
  )
    return "Daily check due";
  if (ageDays(today, event.checked) > 90 || (event.resultsChecked && ageDays(today, event.resultsChecked) > 90))
    return "Archive check due";
  return null;
}

export function competitionCoverage(events: readonly Competition[], today: string) {
  const rosters = new Set<number>();
  const scores = new Set<number>();
  const review = [];
  let total = 0,
    pairings = 0,
    tables = 0,
    empty = 0,
    partial = 0,
    checked = 0,
    latest = "";
  for (const event of events) {
    if (event.checked) checked++;
    for (const player of event.roster) rosters.add(player);
    if (event.resultsChecked) {
      tables++;
      const outcomes = event.outcomes ?? event.recorded ?? 0;
      pairings += event.recorded ?? 0;
      total += outcomes;
      if (outcomes) scores.add(event.id);
      else empty++;
      if (latest < event.resultsChecked) latest = event.resultsChecked;
    }
    if (["done_selectively", "incomplete"].includes(event.state)) partial++;
    const reason = reviewReason(event, today);
    if (reason) review.push({ event, reason });
  }
  review.sort((a, b) => b.event.end.localeCompare(a.event.end) || b.event.id - a.event.id);
  return {
    checked,
    rosterPlayers: rosters.size,
    total,
    pairings,
    tables,
    scored: scores.size,
    empty,
    partial,
    latest,
    review,
  };
}

// World’s Edge can change a date without changing a prize or rules page.
// Do not mark the other details reviewed when an automated date check passes.
export function listingReview(listings: readonly Listing[], today: string) {
  const due: { item: Listing; reason: string }[] = [];
  for (const item of listings) {
    const checked = item.detailsChecked ?? item.checked;
    if (item.end < today.slice(0, item.end.length)) {
      if (checked.slice(0, item.end.length) <= item.end) due.push({ item, reason: "Confirm final dates" });
    } else if (ageDays(today, checked) > (ageDays(item.start, today) <= 7 ? 1 : 7)) {
      due.push({ item, reason: item.time ? "Check match time" : "Check event details" });
    }
  }
  return due.sort((a, b) => a.item.start.localeCompare(b.item.start));
}

// Start only from explicit links. An identical title, handle or date is too
// weak to decide that an announcement, qualifier and bracket are one event.
export function compareHosted(
  local: import("./local").LocalIndex,
  events: readonly Competition[],
  notices: readonly Listing[],
) {
  const sources = new Map(events.map((event) => [event.id, event]));
  const completed = new Map<string, number>();
  for (const match of [...local.matches, ...(local.other ?? [])])
    completed.set(match.event, (completed.get(match.event) ?? 0) + 1);
  return local.events
    .flatMap((event) => {
      if (!event.slug) return [];
      const hosted = completed.get(event.href) ?? 0;
      const sourceId = event.eloId ?? event.sourceEventId;
      const rated = sourceId && (event.size ?? 1) === 1 ? sources.get(sourceId) : undefined;
      const announcements = notices.filter(
        (n) => n.native === event.slug || (n.archive && n.archive === rated?.id && n.kind !== "team"),
      );
      if (!rated && !announcements.length) return [];
      const different = (row: Listing | Competition) => ({
        dates:
          event.start.slice(0, row.start.length) !== row.start ||
          event.end.slice(0, row.end.length) !== row.end,
        prize: row.prize != null && event.prize != null && row.prize !== event.prize,
      });
      const details = (row: Listing | Competition) => {
        const { dates, prize } = different(row);
        return dates || prize;
      };
      const reported = rated?.outcomes ?? rated?.recorded ?? null;
      const scoreGap = reported !== null && reported !== hosted;
      const datesOrPrize = Boolean(rated && details(rated)) || announcements.some(details);
      return [
        {
          event,
          slug: event.slug,
          hosted,
          rated,
          announcements,
          reported,
          scoreGap,
          datesOrPrize,
          different: scoreGap || datesOrPrize,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(b.scoreGap) - Number(a.scoreGap) ||
        Number(b.different) - Number(a.different) ||
        b.event.end.localeCompare(a.event.end) ||
        a.slug.localeCompare(b.slug),
    );
}

// Check population overlap by numeric ID. Total counts can agree even if an
// individual result or a specific roster is missing.
export function deCoverage(events: readonly Competition[], players: readonly Competitor[], today: string) {
  const started = events.filter((e) => e.start >= deLaunch && e.start <= today);
  const people = players.filter((p) => p.lastPlayed && p.lastPlayed >= deLaunch && p.lastPlayed <= today);
  const actual = started.filter((e) => !e.emptyRecord);
  const rosters = new Set(actual.filter((e) => e.placement !== "standings").flatMap((e) => e.roster));
  const missing = people.filter((p) => !rosters.has(p.id)).map((p) => p.id);
  const blanks = events
    .filter((e) => e.emptyRecord)
    .map((e) => ({ id: e.id, name: e.name, target: e.emptyRecord?.target }));
  return {
    entries: started.length,
    checked: started.filter((e) => e.resultsChecked).length,
    visible: actual.length,
    scored: actual.filter((e) => (e.outcomes ?? e.recorded ?? 0) > 0).length,
    standings: actual.filter((e) => e.placement === "standings").map((e) => ({ id: e.id, name: e.name })),
    selective: actual.filter((e) => ["done_selectively", "incomplete"].includes(e.state)).length,
    people: people.length,
    matched: people.length - missing.length,
    missing,
    blanks,
  };
}
