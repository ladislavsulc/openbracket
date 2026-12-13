import { reconcile } from "./source-audit.mjs";
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { missingPairings } from "./refresh-policy.mjs";
import { inspectEmptyRecord, verifySeriesFields } from "./quality.mjs";
import { placements } from "./placements.mjs";
import { z } from "zod";
import { resultSchema, standingsSchema, origin } from "./results.mjs";

const { values } = parseArgs({ options: { "accept-pair-changes": { type: "string", multiple: true } } });
const reviewed = new Set(
  (values["accept-pair-changes"] || []).map((raw) => {
    if (!/^[1-9]\d*$/.test(raw)) throw Error("Expected one reviewed event ID per --accept-pair-changes flag");
    return Number(raw);
  }),
);
const root = "src/content/aoe2";
const target = root + "/competition.json";
const resultsFile = root + "/results.json";
const cache = "data/aoe2-cache/";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const previous = existsSync(target) ? read(target) : null;
const previousResults = existsSync(resultsFile) ? read(resultsFile) : null;
const dateOnly = (timestamp) => new Date(timestamp * 1000).toISOString().slice(0, 10);
const stamp = (file) => statSync(file).mtime.toISOString().slice(0, 10);
const id = z.number().int().positive();
const text = z.string().trim().min(1).max(250);
const uniqueRows = (schema) =>
  z
    .array(schema)
    .min(1)
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, "Duplicate IDs");

const playerSchema = z.object({
  id,
  name: text,
  rank: id.nullable(),
  elo: z.number().int(),
  elo_peak: z.number().int().nullable(),
  team_name: text.nullable(),
  last_series_time: z.iso.date().nullable(),
  url: text,
});
const eventSchema = z
  .object({
    id,
    name: text,
    start_timestamp: id,
    end_timestamp: id,
    data_status: text,
    url: text,
  })
  .refine((row) => row.start_timestamp <= row.end_timestamp, "Invalid date range");
const detailSchema = z.object({ id, players: z.array(id), series: z.number().int().nonnegative() });
function sourcePath(path, type, id) {
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith("/" + type + "/" + id + "/"))
    throw Error("Unexpected source link for " + type + " " + id);
  return url.pathname;
}

const playerFile = cache + "players.json";
const eventFile = cache + "tournaments.json";
const standingsFile = cache + "standings.json";
const standings = existsSync(standingsFile) ? standingsSchema.parse(read(standingsFile)) : null;
const supplements = new Map(standings?.entries.map((p) => [p.id, p]));
const profiles = uniqueRows(playerSchema).parse(read(playerFile));
const playerIds = new Set(profiles.map((p) => p.id));
const priorPlayers = new Map(previous?.players.map((p) => [p.id, p]));
const priorEvents = new Map(previous?.events.map((event) => [event.id, event]));
const results = new Map(previousResults?.events.map((event) => [event.id, event]));
const countries = new Map();
let difference = 0;
const events = uniqueRows(eventSchema)
  .parse(read(eventFile))
  .map((event) => {
    const file = cache + "tournament-" + event.id + ".json";
    const resultFile = cache + "results-" + event.id + ".json";
    const old = priorEvents.get(event.id);
    const detail = existsSync(file) ? detailSchema.parse(read(file)) : null;
    if (detail && detail.id !== event.id) throw Error("Mismatched detail " + file);
    const scores = existsSync(resultFile) ? resultSchema.parse(read(resultFile)) : null;
    if (scores && scores.id !== event.id) throw Error("Mismatched event " + resultFile);
    const saved = results.get(event.id);
    if (scores && (!saved || scores.checked >= saved.checked)) {
      const removed = missingPairings(saved?.rows ?? [], scores.rows);
      if (removed.length && !reviewed.has(event.id))
        throw Error(
          `Event ${event.id} lost ${removed.length} pairings or outcomes (${removed.slice(0, 10).join(", ")}). Check the score table before accepting changes.`,
        );
      if (removed.length) console.warn("Accepted reviewed pairing changes for", event.id, removed.length);
      // A past detail response may predate a legitimate score update. Only
      // report this on the first observation of each new response.
      if (
        detail &&
        (!saved || scores.checked > saved.checked) &&
        (scores.series !== detail.series ||
          scores.players.length !== detail.players.length ||
          detail.players.some((id) => !scores.players.includes(id)))
      ) {
        console.warn("Roster or count changed between checks:", event.id, detail.series, "→", scores.series);
        difference++;
      }
      for (const [player, code] of Object.entries(scores.countries)) {
        if (!countries.has(+player)) countries.set(+player, new Set());
        countries.get(+player).add(code);
      }
      results.set(event.id, {
        id: scores.id,
        checked: scores.checked,
        games: scores.games,
        prize: scores.prize,
        podium: scores.podium,
        rows: scores.rows.map((m) => [
          m.date,
          m.round,
          m.bestOf,
          m.a,
          m.b,
          m.scoreA,
          m.scoreB,
          m.winner,
          m.ratingA,
          m.ratingB,
          m.changeA,
          m.changeB,
          m.decision,
        ]),
      });
    }
    const facts = results.get(event.id);
    if (facts) {
      verifySeriesFields(facts, dateOnly(event.start_timestamp), dateOnly(event.end_timestamp));
      facts.reported ??= facts.podium;
      delete facts.evidence;
      Object.assign(facts, placements(facts, dateOnly(event.end_timestamp)));
    }
    // A published score table contains its own actor IDs. Prefer that coherent
    // roster unless the roster-only endpoint was queried more recently.
    const source =
      scores && (!detail || scores.checked >= statSync(file).mtime.toISOString()) ? scores : detail;
    const sourceDay = source === scores && scores ? scores.checked.slice(0, 10) : detail ? stamp(file) : null;
    const active = sourceDay && (!old?.checked || sourceDay >= old.checked) ? source : null;
    const roster = active
      ? [...new Set(active.players)].sort((a, b) => a - b)
      : old?.placement === "standings"
        ? []
        : (old?.roster ?? []);
    const days =
      facts?.rows
        .map((r) => r[0])
        .filter(Boolean)
        .sort() ?? [];
    const listedEnd = dateOnly(event.end_timestamp);
    const end = facts?.evidence?.end ?? listedEnd;
    if (end < dateOnly(event.start_timestamp)) throw Error("Inconsistent reviewed dates for " + event.id);
    const unknown = roster.filter((id) => !playerIds.has(id));
    if (unknown.length) throw Error("Missing players in " + event.id + ": " + unknown.join(", "));
    if (facts?.rows.some((row) => !playerIds.has(row[3]) || !playerIds.has(row[4])))
      throw Error("Unknown result participant");
    return inspectEmptyRecord(
      {
        id: event.id,
        name: event.name,
        start: dateOnly(event.start_timestamp),
        end,
        state: event.data_status,
        ...(listedEnd !== end && { listedEnd }),
        ...(facts?.heldFields?.some((item) => item.date) && {
          pendingDates: facts.heldFields.filter((item) => item.date).length,
        }),
        ...(days.length && { firstSeries: days[0], lastSeries: days.at(-1) }),
        ...(facts?.evidence && { evidence: facts.evidence }),
        path: sourcePath(event.url, "tournament", event.id),
        series: active?.series ?? old?.series ?? null,
        roster,
        checked: active ? sourceDay : (old?.checked ?? null),
        ...(facts && {
          resultsChecked: facts.checked.slice(0, 10),
          recorded: facts.rows.length,
          games: facts.games,
          outcomes: facts.rows.filter((row) => row[5] || row[6] || row[7] || row[12]).length,
          prize: facts.prize,
          podium: facts.podium,
          placement: facts.placement,
        }),
      },
      facts,
    );
  });
for (const event of events) {
  const target = event.emptyRecord?.target;
  if (target && !events.find((e) => e.id === target && e.recorded > 0))
    throw Error("Missing replacement for empty source record " + event.id);
  if (event.roster.some((id) => !playerIds.has(id))) throw Error("Unknown supplementary player in " + event.id);
}
const players = profiles.map((p) => {
  const supplement = supplements.get(p.id);
  const prior = priorPlayers.get(p.id);
  const flags = countries.get(p.id);
  const country =
    supplement?.country ?? (flags?.size === 1 ? [...flags][0] : flags?.size > 1 ? undefined : prior?.country);
  const aliases = supplement?.aliases ?? prior?.aliases;
  return {
    id: p.id,
    name: p.name,
    rank: p.rank,
    elo: p.elo || null,
    peak: p.elo_peak,
    team: p.team_name,
    lastPlayed: p.last_series_time,
    path: sourcePath(p.url, "player", p.id),
    ...(country && { country }),
    ...(aliases?.length && { aliases }),
  };
});
const eventIds = new Set(events.map((e) => e.id));
const missing = [
  ...(previous?.players ?? []).filter((p) => !playerIds.has(p.id)),
  ...(previous?.events ?? []).filter((e) => !eventIds.has(e.id)),
];
if (missing.length) {
  console.error(
    "Previously indexed IDs disappeared. Review the upstream changes before rebuilding.",
    missing.map((x) => x.name),
  );
  process.exit(1);
}
const asOf = [stamp(playerFile), stamp(eventFile)].sort()[0];
if (previous && asOf < previous.asOf) throw Error("Source lists predate the published index");
const weekly =
  standings?.entries
    .filter((entry) => entry.weekly && playerIds.has(entry.id))
    .map(({ id, weekly }) => ({ id, ...weekly })) ??
  previousResults?.weekly ??
  [];
const weeklyChecked = standings?.checked ?? previousResults?.weeklyChecked ?? null;
// One record per line, one atomic file replacement per dataset. Keep event and
// player identity data separate from the heavier historical series for clients.
const rows = (records) => records.map((row) => "    " + JSON.stringify(row)).join(",\n");
const json = `{
  "asOf": "${asOf}",
  "players": [
${rows(players)}
  ],
  "events": [
${rows(events)}
  ]
}
`;
const packed = [...results.values()].sort((a, b) => a.id - b.id);
const resultsJSON = `{
  "weeklyChecked": ${JSON.stringify(weeklyChecked)},
  "weekly": [
${rows(weekly)}
  ],
  "events": [
${rows(packed)}
  ]
}
`;
const outputs = [
  [resultsFile, resultsJSON],
  [target, json],
];
if (existsSync(cache + "sitemap.json")) {
  const previousAudit = existsSync(root + "/source-audit.json") ? read(root + "/source-audit.json") : undefined;
  const proofs = existsSync(cache + "placeholders.json")
    ? read(cache + "placeholders.json")
    : previousAudit?.placeholders;
  const report = reconcile(read(cache + "sitemap.json"), players, events, proofs);
  if (previousAudit && report.checked < previousAudit.checked)
    throw Error("Sitemap check predates published coverage");
  for (const group of ["player", "tournament"]) {
    if (report[group].matched < report[group].indexed * 0.95)
      throw Error("Low sitemap overlap for " + group + ". Check the public index and API.");
  }
  outputs.push([root + "/source-audit.json", JSON.stringify(report, null, 2) + "\n"]);
}
for (const [file, contents] of outputs) {
  if (existsSync(file) && readFileSync(file, "utf8") === contents) continue;
  writeFileSync(file + ".tmp", contents);
  renameSync(file + ".tmp", file);
}
console.log(
  asOf,
  players.length,
  "players,",
  players.filter((p) => p.country).length,
  "flags,",
  players.flatMap((p) => p.aliases ?? []).length,
  "aliases,",
  events.length,
  "tournaments,",
  events.filter((e) => e.checked).length,
  "rosters,",
  packed.length,
  "score tables,",
  packed.reduce((n, e) => n + e.rows.length, 0),
  "series,",
  difference,
  "changed totals,",
  events.filter((e) => e.placement === "conflict").length,
  "standings to review",
);
