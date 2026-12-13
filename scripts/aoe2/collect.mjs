import { checkPlaceholder, placeholdersToCheck, sitemapIndex } from "./source-audit.mjs";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { refreshBatch, refreshPriority } from "./refresh-policy.mjs";
import { origin, parseResults, parseStandings } from "./results.mjs";

const { values } = parseArgs({
  options: {
    plan: { type: "boolean" },
    details: { type: "boolean" },
    results: { type: "boolean" },
    standings: { type: "boolean" },
    refresh: { type: "boolean" },
    reparse: { type: "boolean" },
    limit: { type: "string", default: "20" },
  },
});
const limit = Number(values.limit);
if (!Number.isSafeInteger(limit) || limit < 1) throw Error("--limit must be a positive integer");
if (values.plan && (values.refresh || values.standings || values.reparse))
  throw Error("Use --plan alone with --results or --details.");
if (values.reparse && !values.results) throw Error("Use --reparse with --results");

const cache = "data/aoe2-cache";
mkdirSync(cache, { recursive: true });
const id = z.number().int().positive();
const listSchema = z.array(z.object({ id, name: z.string().trim().min(1) })).min(1);
const eventSchema = z.object({
  id,
  players: z.array(id),
  series: z.number().int().nonnegative(),
});
const file = (name) => cache + "/" + name + ".json";
const read = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const save = (name, value) => {
  writeFileSync(file(name) + ".tmp", JSON.stringify(value));
  renameSync(file(name) + ".tmp", file(name));
};

// Share one rolling request budget across list, roster, standings and score reads.
// Do not overlap collectors in a checkout, even during a rate-limit wait.
const lock = cache + "/collect.lock";
if (!values.plan && existsSync(lock)) {
  const pid = Number(readFileSync(lock, "utf8"));
  if (!Number.isSafeInteger(pid) || pid <= 1) throw Error("Check the collector lock");
  try {
    process.kill(pid, 0);
    throw Error("An AoE2 collector is already running");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
    unlinkSync(lock);
  }
}
if (!values.plan) writeFileSync(lock, String(process.pid), { flag: "wx" });
process.on("exit", () => {
  if (existsSync(lock) && readFileSync(lock, "utf8") === String(process.pid)) unlinkSync(lock);
});
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

// https://aoe-elo.com/about permits data reuse and asks for <=100 calls per hour.
// Keep space for the two globally gated site reads and occasional operator checks.
const recent = existsSync(file("requests")) ? read("requests") : [];
async function reserve() {
  for (;;) {
    const now = Date.now();
    while (recent.length && recent[0] <= now - 3_600_000) recent.shift();
    const availableAt = Math.max(recent.length >= 86 ? recent[0] + 3_601_000 : 0, (recent.at(-1) ?? 0) + 2_500);
    if (availableAt <= now) {
      recent.push(now);
      save("requests", recent);
      return;
    }
    if (availableAt - now > 15000) console.log("Next request after", new Date(availableAt).toISOString());
    await delay(availableAt - now);
  }
}

async function request(path, format = "json") {
  for (let attempt = 0; attempt < 3; attempt++) {
    await reserve();
    let response;
    try {
      response = await fetch(origin + path, {
        headers: {
          "User-Agent": "OpenBracket/0.1 (+https://openbrackets.org)",
          Accept: format === "json" ? "application/json" : format === "xml" ? "application/xml" : "text/html",
        },
        signal: AbortSignal.timeout(25_000),
        redirect: "error",
      });
      if (response.status === 429) throw Error("Rate limited. Stop and retry later.");
      if (response.status >= 500) throw Error("Upstream server error " + response.status);
    } catch (error) {
      if (response?.status === 429 || attempt === 2) throw error;
      await delay(10_000 * (attempt + 1));
      continue;
    }
    if (!response.ok) throw Error(path + " failed with " + response.status);
    if (format === "json") return await response.json();
    const body = await response.text();
    if (body.length > 12_000_000) throw Error("Unexpectedly large tournament page");
    return body;
  }
}

const priorFile = "src/content/aoe2/competition.json";
const snapshot = existsSync(priorFile) ? JSON.parse(readFileSync(priorFile, "utf8")) : null;
const fallback = (name) =>
  name === "players"
    ? snapshot?.players
    : snapshot?.events.map((event) => ({
        ...event,
        data_status: event.state,
        start_timestamp: Date.parse(event.start) / 1000,
        end_timestamp: Date.parse(event.listedEnd || event.end) / 1000 + 86399,
      }));
const index = (name) => (values.plan && !existsSync(file(name)) ? (fallback(name) ?? []) : read(name));
for (const name of ["players", "tournaments"]) {
  if (!values.plan && !values.reparse && (!existsSync(file(name)) || values.refresh)) {
    const value = await request("/api?request=" + name);
    const rows = listSchema.parse(value);
    if (new Set(rows.map((x) => x.id)).size !== rows.length) throw Error("Repeated ID in " + name);
    if (existsSync(file(name)) && rows.length < read(name).length * 0.95)
      throw Error("Large drop in " + name + ". Check the source before replacing the snapshot.");
    save(name, value);
  }
  console.log(name, index(name).length);
}

if (!values.reparse && values.standings) {
  const data = parseStandings(await request("/", "html"), read("players"));
  console.log("standings", data.entries.length, data.checked);
  save("standings", data);
}

if (values.refresh && !values.reparse) {
  const pages = sitemapIndex(await request("/sitemap.xml", "xml"));
  const proofs = existsSync(file("placeholders")) ? read("placeholders") : [];
  for (const entry of placeholdersToCheck(pages, read("tournaments"), proofs)) {
    const proof = checkPlaceholder(entry, await request(entry.path, "html"));
    proofs.unshift(proof);
  }
  save(
    "placeholders",
    proofs.filter((row, i) => proofs.findIndex((r) => r.id === row.id) === i),
  );
  save("sitemap", pages);
  console.log(
    "Public pages",
    Object.keys(pages.player).length,
    "players and",
    Object.keys(pages.tournament).length,
    "tournaments",
  );
}

const prior = new Map((snapshot?.events ?? []).map((e) => [e.id, e]));
const events = index("tournaments");
const players = new Set(index("players").map((p) => p.id));
let failed = 0;
const failedCopy = (event) => cache + "/review-" + event.id + ".html";
const decisionTime = Date.now();
function task(event, scores) {
  const name = (scores ? "results-" : "tournament-") + event.id;
  const old = prior.get(event.id);
  const local = !existsSync(file(name))
    ? 0
    : scores
      ? Date.parse(read(name).checked)
      : statSync(file(name)).mtimeMs;
  const published = Date.parse(scores ? old?.resultsChecked : old?.checked);
  const checked = Math.max(local || 0, published || 0);
  return { event, checked, priority: refreshPriority(event, old, checked, decisionTime) };
}

async function eventData(event, scores) {
  if (!scores) {
    const result = await request("/api?request=tournament&id=" + event.id);
    if (eventSchema.parse(result).id !== event.id) throw Error("Unexpected event ID");
    return result;
  }
  const url = new URL(event.url);
  if (url.origin !== origin || !url.pathname.startsWith("/tournament/" + event.id + "/"))
    throw Error("Unexpected event link");
  const path = failedCopy(event);
  const html = values.reparse ? readFileSync(path, "utf8") : await request(url.pathname, "html");
  try {
    const record = parseResults(html, event, values.reparse ? statSync(path).mtime : new Date());
    if (record.players.some((id) => !players.has(id))) throw Error("New competitor. Refresh the player index.");
    if (existsSync(path)) unlinkSync(path);
    return record;
  } catch (error) {
    // Keep only failed input in the ignored cache for offline diagnosis.
    if (!values.reparse) writeFileSync(path, html);
    throw error;
  }
}

for (const scores of [true, false]) {
  if (!(scores ? values.results : values.details) || (!scores && values.reparse)) continue;
  const batch = values.reparse
    ? events.filter((event) => existsSync(failedCopy(event))).slice(0, limit)
    : refreshBatch(
        events.map((event) => task(event, scores)),
        limit,
      );
  if (values.plan) {
    console.log("Planned", scores ? "score tables" : "rosters", batch.length);
    for (const e of batch) console.log(e.id, e.name);
    continue;
  }
  for (const [index, event] of batch.entries()) {
    const key = (scores ? "results-" : "tournament-") + event.id;
    try {
      const data = await eventData(event, scores);
      save(key, data);
      console.log(
        index + 1,
        "/",
        batch.length,
        key,
        data.players.length,
        "players",
        data.series,
        "series",
        new Date().toISOString(),
      );
    } catch (error) {
      console.error("Skipped", key, error.message.slice(0, 320));
      if (error.message.includes("Rate limited") || ++failed > 8) throw error;
      process.exitCode = 1;
    }
  }
}
