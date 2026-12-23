import { dateLeads } from "../../src/lib/aoe2/date-leads";
import { playerCoverage } from "../../src/lib/aoe2/player-coverage";
import { hasResult } from "../../src/lib/aoe2/series";
import sourceAudit from "../../src/content/aoe2/source-audit.json";
import { teamEvents, teamResultsChecked, teamEditions, teamResultPath } from "../../src/lib/aoe2/team-history";
import { oldClubs } from "../../src/lib/aoe2/team-history.server";
import {
  accountsByElo,
  accountsByProfile,
  accountCheck,
  accountDate,
  changedAccounts,
  activeAccounts,
} from "../../src/lib/aoe2/accounts";
import accountLinks from "../../src/content/aoe2/account-links.json";
import linked from "../../src/content/aoe2/linked-ladders.json";
import searchIndex from "../../src/content/aoe2/ranked-search.json";
import { shardCount } from "../../src/lib/aoe2/ranked-keys.mjs";
import { countries, countryDate } from "../../src/lib/aoe2/countries.server";
import { guideBuild, guides } from "../../src/lib/aoe2/guides";
import { lobbyGames, mapTimestamps, unmappedKeys } from "../../src/lib/aoe2/map-activity";
import { stats, teamStats } from "../../src/lib/aoe2/stats";
import { parseArgs } from "node:util";
import {
  asOf,
  players,
  events,
  byEvent,
  byPlayer,
  teams,
  civs,
  ranked,
  patch,
} from "../../src/lib/aoe2/catalog";
import { listings, byListing, officialChecked, sameNameAndStart } from "../../src/lib/aoe2/listings";
import { ageDays, competitionCoverage, deCoverage, listingReview } from "../../src/lib/aoe2/coverage";
import { readLocalArchive } from "../../src/lib/aoe2/results.server";
import { boards, ladderDate, ladderProfiles } from "../../src/lib/aoe2/ladder";
import { latestRelease, newsChecked, highlightsChecked, releases } from "../../src/lib/aoe2/news";
import { MAP_CATALOG } from "../../src/lib/maps";
import tree from "../../src/content/aoe2/tech-tree.json";
import { aliasesOf, countryOf } from "../../src/lib/aoe2/identity";

const { archive, scoreSheets, standings } = readLocalArchive();

const { values } = parseArgs({
  options: {
    strict: { type: "boolean" },
    json: { type: "boolean" },
    all: { type: "boolean" },
  },
});
const today = new Date().toISOString().slice(0, 10);
const { review, ...coverage } = competitionCoverage(events, today);
const invalid: string[] = [];
const checks: string[] = [];
for (const [group, source, records] of [
  ["player", sourceAudit.player, players],
  ["tournament", sourceAudit.tournament, events],
] as const) {
  const held = group === "player" ? 0 : sourceAudit.placeholders.length;
  if (
    source.matched + source.missing.length + held !== source.linked ||
    source.matched + source.extra.length !== source.indexed
  )
    invalid.push("Inconsistent source coverage for " + group);
  if (source.indexed !== records.length || source.extra.length || source.missing.length)
    checks.push("Check " + group + " IDs from the sitemap and the API");
}
if (ageDays(today, sourceAudit.checked) > 1) checks.push("Compare the public sitemap with the API");
const notices = listingReview(listings, today);
for (const item of listings) {
  if (item.archive) continue;
  for (const event of events) {
    if (!event.emptyRecord && sameNameAndStart(item, event))
      checks.push(`Review possible archive link for ${item.slug} and tournament #${event.id}`);
  }
}
if (
  byListing.size !== listings.length ||
  listings.some(
    (l) =>
      (l.related && !byListing.has(l.related)) ||
      (l.archive && !byEvent.has(l.archive)) ||
      !l.source.startsWith("https://") ||
      l.end < l.start.slice(0, l.end.length),
  )
)
  invalid.push("Check announcement identifiers, dates and links");
if (
  byEvent.size !== events.length ||
  byPlayer.size !== players.length ||
  scoreSheets.size !== archive.events.length ||
  standings.size !== archive.weekly.length
)
  invalid.push("Duplicate source IDs");
if (events.some((e) => e.roster.some((id) => !byPlayer.has(id))))
  invalid.push("Roster references unknown players");
for (const sheet of archive.events) {
  const event = byEvent.get(sheet.id);
  if (
    !event ||
    event.recorded !== sheet.rows.length ||
    event.outcomes !== sheet.rows.filter(hasResult).length ||
    event.resultsChecked !== sheet.checked.slice(0, 10) ||
    (event.pendingDates ?? 0) !== (sheet.heldFields?.filter((r) => r.date).length ?? 0) ||
    sheet.heldFields?.some(
      (item) => !sheet.rows[item.row] || (item.date && sheet.rows[item.row][0] !== null),
    ) ||
    sheet.podium.some((id) => id !== null && !byPlayer.has(id)) ||
    sheet.rows.some(
      (row) =>
        row[3] === row[4] ||
        !byPlayer.has(row[3]) ||
        !byPlayer.has(row[4]) ||
        (row[7] !== null && row[7] !== row[3] && row[7] !== row[4]),
    )
  )
    invalid.push("Inconsistent results for event " + sheet.id);
}
if (
  activeAccounts.length !== accountsByElo.size ||
  activeAccounts.length !== accountsByProfile.size ||
  accountDate !== ladderDate ||
  linked.rows.length !== accountLinks.rows.length ||
  linked.rows.some(
    (row, i) =>
      !byPlayer.has(row.id) || accountLinks.rows[i][0] !== row.id || accountLinks.rows[i][1] !== row.profile,
  )
)
  invalid.push("Regenerate and check the reviewed ladder links");
if (ageDays(today, accountCheck) > 90)
  checks.push("Check DE account references against the current public ID list");
if (changedAccounts.length)
  checks.push("Check changed DE accounts for Elo IDs " + changedAccounts.map((a) => a.id).join(", "));
if (
  searchIndex.date !== ladderDate ||
  searchIndex.total !== ladderProfiles ||
  searchIndex.parts.length !== shardCount ||
  searchIndex.modes.join(",") !== boards.map((board) => board.mode).join(",")
)
  invalid.push("Regenerate the cross-ladder search index");
if (
  countryDate !== ladderDate ||
  countries.some((row) => row.profiles > ladderProfiles || row.ranked > row.entrants)
)
  invalid.push("Check country statistics against the ladder snapshot");
if (new Set(teamEvents.map(teamResultPath)).size !== teamEvents.length)
  invalid.push("Duplicate team result pages");
for (const e of teamEvents) {
  const members = e.placements.flatMap((row) => row[2]);
  if (
    !byListing.has(e.slug) ||
    e.end < e.start ||
    e.checked < e.end ||
    !e.source.startsWith("https://") ||
    (e.archive && (!byEvent.has(e.archive) || byEvent.get(e.archive)?.podium?.length)) ||
    new Set(members).size !== members.length ||
    members.some((n) => typeof n === "number" && !byPlayer.has(n)) ||
    e.placements.some(([, team, roster]) => !team || roster.length < (e.size ?? 2))
  )
    invalid.push("Check team standings in " + e.name);
}
if (ageDays(today, teamResultsChecked) > 90) checks.push("Check sources for historical team results");
if (coverage.tables !== archive.events.length) invalid.push("Missing result files");
if (
  stats.start !== teamStats.start ||
  stats.end !== teamStats.end ||
  mapTimestamps[0] !== stats.start ||
  mapTimestamps[1] !== stats.end
)
  invalid.push("Match samples cover different periods");
if (unmappedKeys.length) checks.push("Identify new lobby maps: " + unmappedKeys.join(", "));
if (ageDays(today, stats.end) > 2) checks.push("Refresh ranked game statistics");
if (ageDays(today, ladderDate) > 1) checks.push("Refresh ranked matchmaking data");
if (ageDays(today, asOf) > 1) checks.push("Refresh player and tournament lists");
if (ageDays(today, archive.weeklyChecked) > 7 || ranked.some((p) => !standings.has(p.id)))
  checks.push("Refresh the standings and weekly trends");
if (ageDays(today, officialChecked) > 1) checks.push("Refresh the World’s Edge calendar");
if (dateLeads.length) checks.push("Confirm " + dateLeads.length + " disputed tournament dates");
if (notices.length) checks.push("Review " + notices.length + " event announcements");
if (ageDays(today, newsChecked) > 7) checks.push("Check official news and game releases");
if (ageDays(today, highlightsChecked) > 14) checks.push("Review editorial announcements");
if (String(patch) !== latestRelease.version)
  checks.push("Check the tech tree against the latest known game update");
if (
  guideBuild !== patch ||
  guideBuild !== latestRelease.version ||
  civs.some((c) => c.techs.some((name) => !guides[c.name]?.research[name]))
)
  checks.push("Review civilization bonuses and unique technology effects");
const playerRecords = playerCoverage(players, events, archive.events);
if (playerRecords.counts.missing)
  checks.push(
    "Find missing tournament rosters for " + playerRecords.counts.missing + " players with source activity",
  );
const de = deCoverage(events, players, today);
if (de.missing.length) checks.push("Find DE-era rosters for player IDs " + de.missing.join(", "));
if (review.length) checks.push("Check " + review.length + " event records");
const report = {
  today,
  asOf,
  sourceAudit,
  de,
  playerRecords,
  ladderDate,
  ladderProfiles,
  ladders: boards.length,
  weeklyChecked: archive.weeklyChecked,
  newsChecked,
  releases: releases.length,
  latestRelease: latestRelease.version,
  highlightsChecked,
  accountCheck,
  linkedAccounts: activeAccounts.length,
  accountReviews: changedAccounts.map((row) => row.id),
  countries: countries.length,
  players: players.length,
  ranked: ranked.length,
  teamPages: teams.size,
  withCountry: players.filter((p) => countryOf(p)).length,
  aliases: players.reduce((n, p) => n + aliasesOf(p).length, 0),
  teamEvents: teamEditions.size,
  teamDivisions: teamEvents.length,
  teamRosters: teamEvents.reduce((n, e) => n + e.placements.length, 0),
  historicalTeams: oldClubs.size,
  teamResultsChecked,
  trends: standings.size,
  events: events.length,
  ...coverage,
  civilizations: civs.length,
  items: tree.length,
  maps: MAP_CATALOG.filter((m) => m.game === "aoe2").length,
  patch,
  listings: listings.length,
  dateChecks: dateLeads,
  officialChecked,
  community: listings.filter((l) => l.kind === "community").length,
  rankedGames: stats.games,
  rankedEnd: stats.end,
  rankedProfiles: stats.active,
  rankedTeamGames: teamStats.games,
  teamProfiles: teamStats.active,
  lobbyGames,
  invalid,
  checks,
  announcements: notices.map(({ item, reason }) => ({
    slug: item.slug,
    name: item.name,
    reason,
    url: item.source,
  })),
  review: review.map(({ event: e, reason }) => ({
    id: e.id,
    name: e.name,
    reason,
    url: "https://aoe-elo.com" + e.path,
  })),
};
if (values.json) console.log(JSON.stringify(report, null, 2));
else {
  console.log("Published AoE2 data as of", asOf, "· Review date", today);
  console.log(
    report.players,
    "players ·",
    report.ranked,
    "ranked ·",
    report.teamPages,
    "teams ·",
    report.aliases,
    "aliases ·",
    report.withCountry,
    "with flags ·",
    report.countries,
    "countries or territories",
  );
  console.log(
    "Player histories ·",
    playerRecords.withResults,
    "with results ·",
    playerRecords.dated,
    "with dated results ·",
    playerRecords.matched,
    "matching source activity dates",
  );
  console.log(
    "DE era ·",
    de.checked + "/" + de.entries,
    "tables checked ·",
    de.matched + "/" + de.people,
    "player IDs on rosters ·",
    de.scored + "/" + de.visible,
    "events with series",
  );
  console.log(report.ladderProfiles, "ranked accounts ·", report.ladders, "ladders checked", ladderDate);
  console.log(
    report.rankedGames,
    "ranked 1v1 games through",
    report.rankedEnd,
    "·",
    report.rankedProfiles,
    "active profiles with recent games",
  );
  console.log(
    report.rankedTeamGames,
    "team games ·",
    report.teamProfiles,
    "active team accounts ·",
    report.lobbyGames,
    "unranked games with known maps",
  );
  console.log(activeAccounts.length, "linked ranked accounts · ID references checked", accountCheck);
  console.log(
    "Public sitemap",
    sourceAudit.checked,
    "·",
    sourceAudit.player.matched,
    "player matches ·",
    sourceAudit.tournament.matched,
    "event matches ·",
    sourceAudit.placeholders.length,
    "reviewed empty pages",
  );
  console.log(report.trends, "weekly trends checked", report.weeklyChecked);
  console.log(
    report.events,
    "events ·",
    coverage.checked,
    "roster checks ·",
    coverage.rosterPlayers,
    "distinct roster members",
  );
  console.log(
    coverage.total,
    "results from",
    coverage.pairings,
    "pairings across",
    coverage.scored,
    "events ·",
    coverage.empty,
    "checked with no scores ·",
    coverage.partial,
    "marked selective or incomplete",
  );
  console.log(
    report.civilizations,
    "civilizations ·",
    report.items,
    "tech tree entries ·",
    report.maps,
    "maps · game build",
    patch,
  );
  console.log(
    report.teamEvents,
    "team events ·",
    report.teamDivisions,
    "results tables ·",
    report.teamRosters,
    "team lineups ·",
    report.historicalTeams,
    "historical clubs",
  );
  console.log(
    listings.length,
    "source listings ·",
    report.community,
    "community · World’s Edge calendar checked",
    officialChecked,
  );
  console.log(
    "Official builds checked",
    newsChecked,
    "·",
    releases.length,
    "releases · latest",
    latestRelease.version,
  );
  for (const error of invalid) console.error("ERROR", error);
  for (const check of checks) console.log("DUE", check);
  for (const row of report.announcements) console.log(" ", row.name, "·", row.reason, row.url);
  for (const row of report.review.slice(0, values.all ? undefined : 8))
    console.log(" ", row.id, row.reason, "·", row.name);
  if (values.all)
    for (const row of dateLeads)
      for (const report of row.reports) console.log(" ", row.name, "·", row.field, report.date, report.href);
  if (values.all)
    for (const row of playerRecords.issues)
      console.log(
        " ",
        row.id,
        row.name,
        row.reason,
        "·",
        row.activity ?? "unknown",
        "latest result",
        row.result ?? "unknown",
      );
  if (!values.all && review.length > 8) console.log("Use --all or --json for the full review list.");
  if (!invalid.length && !checks.length) console.log("No checks are overdue.");
}
if (invalid.length || (values.strict && checks.length)) process.exitCode = 1;
