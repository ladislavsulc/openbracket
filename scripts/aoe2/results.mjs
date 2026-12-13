// Only published facts from the public event page. No page HTML, images,
// commentary, social links or player account IDs enter our catalog.
import { parse } from "parse5";
import { z } from "zod";

export const origin = "https://aoe-elo.com";
const integer = z.number().int().nonnegative();
const id = integer.positive();
const label = z.string().trim().min(1).max(250);
const codes = z.string().regex(/^[A-Z]{2}$/);
export const resultSchema = z
  .object({
    id,
    name: label,
    checked: z.iso.datetime(),
    players: z.array(id),
    countries: z.record(z.string().regex(/^\d+$/), codes),
    series: integer,
    games: integer.nullable(),
    prize: integer.nullable(),
    podium: z.array(id.nullable()).max(2),
    rows: z.array(
      z.object({
        date: z.iso.date().nullable(),
        round: label.nullable(),
        bestOf: id.nullable(),
        a: id,
        b: id,
        scoreA: integer,
        scoreB: integer,
        winner: id.nullable(),
        ratingA: id.nullable(),
        ratingB: id.nullable(),
        changeA: z.number().int().nullable(),
        changeB: z.number().int().nullable(),
        decision: z.enum(["admin", "forfeit", "other"]).nullable(),
      }),
    ),
  })
  .superRefine((entry, ctx) => {
    const members = new Set(entry.players);
    const issue = (message) => ctx.addIssue({ code: "custom", message });
    if (entry.series !== entry.rows.length) issue("Score table and fact sheet disagree");
    if (members.size !== entry.players.length) issue("Duplicate participants");
    for (const place of entry.podium) if (place && !members.has(place)) issue("Unknown finalist");
    for (const row of entry.rows) {
      if (!members.has(row.a) || !members.has(row.b) || row.a === row.b) issue("Unknown competitor");
      if (row.winner && row.winner !== row.a && row.winner !== row.b) issue("Unknown winner");
    }
  });

function elements(node, tag) {
  const results = [];
  function descend(current) {
    if (!current) return;
    if (current.tagName === tag) results.push(current);
    else for (const child of current.childNodes ?? []) descend(child);
  }
  descend(node);
  return results;
}
const attr = (node, key) => node?.attrs?.find((a) => a.name === key)?.value ?? "";
const content = (node) =>
  node?.nodeName === "#text" ? node.value : (node?.childNodes ?? []).map(content).join("");
const text = (node) => content(node).trim().replace(/\s+/g, " ");
const playerId = (node) =>
  Number(attr(elements(node, "a")[0], "href").match(/^\/player\/(\d+)(?:\/|$)/)?.[1]) || null;
function amount(value) {
  const normalized = value.replace(/[−–]/g, "-").replace("±", "").replaceAll(",", "");
  return /^[+-]?\d+$/.test(normalized) ? Number(normalized) : null;
}

function readDate(value) {
  if (!/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(value)) return null;
  const stamp = Date.parse(value + " 00:00:00 GMT");
  return Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0, 10) : null;
}

export function parseResults(html, event, now = new Date()) {
  const doc = parse(html);
  const url = attr(
    elements(doc, "link").find((node) => attr(node, "rel") === "canonical"),
    "href",
  );
  const canonical = new URL(url, origin);
  if (canonical.origin !== origin || !canonical.pathname.startsWith("/tournament/" + event.id + "/"))
    throw Error("Source page ID does not match the event");
  const name = text(elements(doc, "h1")[0]);
  if (name.normalize() !== event.name.trim().replace(/\s+/g, " ").normalize())
    throw Error("Event name changed");
  const table = elements(doc, "table").find((t) =>
    text(elements(t, "caption")[0]).startsWith("Rated series of "),
  );
  const sections = elements(doc, "h3");
  const players = sections.find((h) => text(h) === "Players");
  const roster = elements(players?.parentNode, "ul")[0];
  const countries = {};
  const ids = [];
  for (const li of elements(roster, "li")) {
    const id = playerId(li);
    if (!id) throw Error("Invalid player link");
    ids.push(id);
    const flag = elements(li, "span").find((el) => attr(el, "role") === "img");
    const code = attr(flag, "aria-label").toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== "XX") countries[id] = code;
  }
  const paragraphs = elements(doc, "p");
  const stat = (key) => {
    const index = paragraphs.findIndex((el) => text(el) === key);
    return index > 0 ? text(paragraphs[index - 1]) : "";
  };
  const total = amount(stat("Series"));
  const count = amount(stat("Players"));
  if (total === null || count === null || count !== ids.length || (!table && total))
    throw Error(
      "Incomplete fact sheet. Expected " +
        count +
        " players, found " +
        ids.length +
        " and " +
        total +
        " series.",
    );
  const podium = [];
  for (const p of paragraphs) {
    const place = text(elements(p, "b")[0]).match(/^([12])\.$/);
    if (place && playerId(p)) podium[Number(place[1]) - 1] = playerId(p);
  }
  if (podium.length === 2 && !podium[0]) podium[0] = null;
  const rows = [];
  let round = null,
    date = null,
    bestOf = null;
  for (const tr of elements(table, "tr")) {
    const header = text(elements(tr, "th")[0]);
    if (header) {
      const current = readDate(header);
      if (current) date = current;
      else {
        const bo = header.match(/\s*\(Bo(\d+)\)$/i);
        bestOf = bo ? Number(bo[1]) : null;
        round = (bo ? header.slice(0, bo.index) : header).trim() || null;
      }
      continue;
    }
    const cells = elements(tr, "td");
    if (cells.length === 1 && attr(cells[0], "colspan") === "8" && rows.length) {
      const note = text(cells[0]);
      const decision = /forfeit|walkover/i.test(note) ? "forfeit" : /admin/i.test(note) ? "admin" : null;
      if (decision) rows.at(-1).decision = decision;
      continue;
    }
    if (cells.length !== 8) throw Error("Unrecognized series row");
    const a = playerId(cells[2]);
    const b = playerId(cells[5]);
    const scoreA = amount(text(cells[3]));
    const scoreB = amount(text(cells[4]));
    // Source explicitly marks administrative wins, including forfeits at 0–0.
    const winA = attr(cells[3], "class").split(" ").includes("text-match-win");
    const winB = attr(cells[4], "class").split(" ").includes("text-match-win");
    const winner = winA !== winB ? (winA ? a : b) : null;
    const unusual = winner && (winner === a ? scoreA <= scoreB : scoreB <= scoreA);
    rows.push({
      date,
      round,
      bestOf,
      a,
      b,
      scoreA,
      scoreB,
      winner,
      decision: unusual ? "other" : null,
      ratingA: amount(text(cells[0])),
      ratingB: amount(text(cells[7])),
      changeA: amount(text(cells[1])),
      changeB: amount(text(cells[6])),
    });
  }
  return resultSchema.parse({
    id: event.id,
    name,
    checked: now.toISOString(),
    players: ids.sort((a, b) => a - b),
    countries,
    series: total,
    games: amount(stat("Games")),
    prize: /^\$[\d,]+$/.test(stat("Prize Money")) ? amount(stat("Prize Money").slice(1)) : null,
    podium,
    rows,
  });
}

// The public leaderboard and its player comparison picker are client-rendered.
// Read their serialized rows as JSON only. A markup change must fail closed,
// leaving the prior supplement intact. Regular hourly reads use only the API.
function publishedArray(payload, property) {
  const marker = '"' + property + '":[';
  const start = payload.indexOf(marker);
  if (start === -1) throw Error("Source no longer contains " + property);
  const from = start + marker.length - 1;
  let depth = 0,
    quoted = false;
  for (let i = from; i < payload.length; i++) {
    const char = payload[i];
    if (quoted && char === "\\") {
      i++;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "[") depth++;
    if (char === "]" && --depth === 0) return JSON.parse(payload.slice(from, i + 1));
  }
  throw Error("Could not read " + property);
}

const aliasList = z.array(label).max(64);
const weeklySchema = z.object({
  rank: id,
  previousRank: id.nullable(),
  elo: id,
  change: z.number().int(),
  series: integer,
  wins: integer,
  tournaments: integer,
  eloByWeek: z.array(integer).length(26),
});
const person = z.object({ id, name: label, countryCode: z.string().regex(/^[a-z]{2}$/), aliases: aliasList });
export const standingsSchema = z.object({
  checked: z.iso.datetime(),
  entries: z.array(
    z.object({ id, name: label, country: codes, aliases: aliasList, weekly: weeklySchema.optional() }),
  ),
});

export function parseStandings(html, players, now = new Date()) {
  const doc = parse(html);
  if (!elements(doc, "h2").some((h) => text(h) === "1v1 Leaderboard")) throw Error("Unexpected leaderboard");
  const prefix = "self.__next_f.push(";
  const published = elements(doc, "script")
    .map(content)
    .filter((script) => script.startsWith(prefix) && script.endsWith(")"))
    .map((script) => JSON.parse(script.slice(prefix.length, -1)))
    .filter((row) => row[0] === 1 && typeof row[1] === "string")
    .map((row) => row[1])
    .join("");
  const picker = z
    .array(
      person.extend({
        aliases: z.union([aliasList, z.string().regex(/^\$[^ ]+:rows:\d+:aliases$/)]),
      }),
    )
    .min(400)
    .parse(publishedArray(published, "players"));
  const ranking = z.array(person.extend(weeklySchema.shape)).min(150).parse(publishedArray(published, "rows"));
  const byId = new Map(players.map((p) => [p.id, p]));
  const entries = new Map();
  for (const p of [...picker, ...ranking]) {
    const prior = byId.get(p.id);
    if (!prior || prior.name.trim() !== p.name) throw Error("Unknown leaderboard player " + p.id);
    // A reference to a repeated alias list belongs to a ranked player.
    // Always use the actual ranked row for that ID, never follow data as a path.
    if (!Array.isArray(p.aliases)) {
      if (!ranking.some((r) => r.id === p.id)) throw Error("No matching ranked ID");
      continue;
    }
    const weekly = "rank" in p ? weeklySchema.parse(p) : undefined;
    if (weekly && weekly.wins > weekly.series) throw Error("Impossible series total");
    entries.set(p.id, {
      id: p.id,
      name: p.name,
      country: p.countryCode.toUpperCase(),
      aliases: [...new Set(p.aliases.filter((alias) => alias !== p.name))],
      weekly,
    });
  }
  if (
    new Set(ranking.map((p) => p.id)).size !== ranking.length ||
    new Set(ranking.map((p) => p.rank)).size !== ranking.length
  )
    throw Error("Duplicate leaderboard entries");
  return standingsSchema.parse({
    checked: now.toISOString(),
    entries: [...entries.values()].sort((a, b) => a.id - b.id),
  });
}
