import { distinctStage, lostMeetings, slotsFor } from "../src/lib/aoe2/score-policy.mjs";
// Read bounded public score tables for ongoing tournaments. Only identifiers
// from the release catalog are eligible. No caller-supplied URL reaches fetch.
const hour = 3_605_000;
const maxBytes = 640_000;
const maxSeries = 128;
const perHour = 5;
const updateKey = "aoe2:score:v1:";
const lockKey = "aoe2:score-lease:v1:";

export function scoreSources(catalog, day, sheets = []) {
  const published = new Map(sheets.map((s) => [s.id, s.rows]));
  const cutoff = Date.parse(day) - 3 * 86400000;
  return catalog.events
    .filter(
      (e) =>
        e.roster.length >= 2 &&
        e.roster.length <= 256 &&
        (Date.parse(e.end) >= cutoff || e.resultsChecked <= e.end) &&
        !e.placement &&
        e.recorded != null &&
        e.recorded <= maxSeries &&
        e.path.startsWith("/tournament/" + e.id + "/") &&
        /^[^?&#\\]+$/.test(e.path),
    )
    .map(({ id, name, path, roster, start, end, recorded }) => ({
      id,
      name,
      path,
      roster,
      start,
      end,
      recorded,
      slots: slotsFor(published.get(id) ?? []),
    }));
}

const entities = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#x27": "'",
  "#39": "'",
  "#x2F": "/",
  nbsp: " ",
};
const label = (raw) =>
  raw
    .replace(/<[^<>]{0,512}>/g, "")
    .replace(/&([a-z0-9#]+);/gi, (all, key) => entities[key] ?? all)
    .replace(/\s+/g, " ")
    .trim();
const numeric = (raw) => {
  const value = label(raw).replace(/[−–]/g, "-").replace("±", "").replaceAll(",", "");
  return /^[+-]?\d{1,5}$/.test(value) ? Number(value) : null;
};
const player = (raw) => Number(raw.match(/\bhref="\/player\/(\d+)\//)?.[1]);
const playerName = (raw) => label(raw.match(/<a\b[^>]*>([\s\S]{1,200})<\/a>/)?.[1] ?? "");
const win = (raw) => /\btext-match-win\b/.test(raw);

// The offline importer uses a full HTML parser. This limited projection only
// recognizes its known table layout, rejects mismatches, and never emits HTML.
export function readSheet(html, source, now, knownPlayers) {
  if (
    typeof html !== "string" ||
    html.length > maxBytes ||
    !html.includes('rel="canonical" href="https://aoe-elo.com/tournament/' + source.id + "/")
  )
    return;
  const heading = html.match(/<h1\b[^>]*>([^<]{1,512})<\/h1>/)?.[1];
  if (!heading || label(heading).normalize() !== source.name.trim().replace(/\s+/g, " ").normalize()) return;
  const start = html.indexOf(">Rated series of ");
  const end = html.indexOf("</table>", start);
  const marker = html.indexOf(">Series</p>", end);
  if (start < 0 || end < start || marker < end || end - start > 285000) return;
  const stat = html.lastIndexOf("<p ", html.lastIndexOf("<p ", marker) - 1);
  const count = Number(html.slice(stat, stat + 128).match(/^<p [^>]+>(\d+)</)?.[1]);
  if (!count || count < source.recorded || count > maxSeries) return;
  const rows = [];
  const roster = new Set(source.roster);
  const members = knownPlayers ? new Set([...source.roster, ...knownPlayers]) : roster;
  const extra = new Map();
  let date = null,
    stage = null,
    bestOf = null;
  for (const tr of html.slice(start, end).split("<tr").slice(1)) {
    if (tr.length > 5000 || !tr.includes("</tr>")) return;
    if (tr.includes("<th ")) {
      const header = label(tr.slice(tr.indexOf("<th "), tr.indexOf("</tr>")));
      if (header.length > 250 || /[<>]/.test(header)) return;
      if (/^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(header)) {
        const timestamp = Date.parse(header + " 00:00:00 GMT");
        if (!Number.isFinite(timestamp)) return;
        date = new Date(timestamp).toISOString().slice(0, 10);
      } else {
        const bo = header.match(/\s*\(Bo(\d{1,2})\)$/i);
        bestOf = bo ? Number(bo[1]) : null;
        stage = (bo ? header.slice(0, bo.index) : header).trim() || null;
      }
      continue;
    }
    const cells = tr.split("<td").slice(1);
    if (cells.length === 1 && cells[0].includes('colSpan="8"') && rows.length) {
      const note = label(cells[0].slice(cells[0].indexOf(">") + 1));
      if (/forfeit|walkover/i.test(note)) rows.at(-1)[12] = "forfeit";
      else if (/admin/i.test(note)) rows.at(-1)[12] = "admin";
      continue;
    }
    if (cells.length !== 8 || cells.some((c) => !c.includes("</td>"))) return;
    const a = player(cells[2]),
      b = player(cells[5]);
    if (a === b || !members.has(a) || !members.has(b)) return;
    for (const [id, cell] of [
      [a, cells[2]],
      [b, cells[5]],
    ]) {
      if (!roster.has(id) && !extra.has(id)) {
        const name = playerName(cell);
        if (!name || name.length > 120 || /[<>]/.test(name)) return;
        extra.set(id, name);
      }
    }
    const winA = win(cells[3]),
      winB = win(cells[4]);
    const winner = winA !== winB ? (winA ? a : b) : null;
    const number = (i) => numeric(cells[i].slice(cells[i].indexOf(">") + 1, cells[i].indexOf("</td>")));
    const scoreA = number(3),
      scoreB = number(4);
    if (
      scoreA == null ||
      scoreB == null ||
      scoreA < 0 ||
      scoreB < 0 ||
      scoreA > 99 ||
      scoreB > 99 ||
      (winA && winB) ||
      (!winner && scoreA !== scoreB) ||
      rows.length >= count
    )
      return;
    const unusual = winner && (winner === a ? scoreA <= scoreB : scoreB <= scoreA);
    rows.push([
      date,
      distinctStage(stage),
      bestOf,
      a,
      b,
      scoreA,
      scoreB,
      winner,
      number(0),
      number(7),
      number(1),
      number(6),
      unusual ? "other" : null,
    ]);
  }
  if (rows.length !== count || lostMeetings(source.slots ?? [], slotsFor(rows)).length) return;
  return {
    id: source.id,
    checked: new Date(now).toISOString(),
    rows,
    ...(extra.size ? { people: [...extra.entries()] } : {}),
  };
}

async function limitedText(response) {
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("text/html") ||
    Number(response.headers.get("content-length")) > maxBytes ||
    !response.body
  ) {
    await response.body?.cancel();
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let length = 0,
    text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    length += value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      return;
    }
    text += decoder.decode(value, { stream: true });
  }
}

// Pick at most one stale event per request. A single conditional statement
// handles simultaneous visitors across locations, deployments and retries.
const acquire = `INSERT INTO site_meta (key,value)
  SELECT ?1 || eligible.value, ?2 FROM json_each(?3) AS eligible
  LEFT JOIN site_meta AS previous ON previous.key = ?1 || eligible.value
  WHERE COALESCE(CAST(previous.value AS INTEGER), 0) <= ?4 AND (
    SELECT count(*) FROM site_meta WHERE key GLOB 'aoe2:score-lease:v1:*'
      AND CAST(value AS INTEGER) > ?4
  ) < ?5 ORDER BY CAST(previous.value AS INTEGER), eligible.value LIMIT 1
  ON CONFLICT(key) DO UPDATE SET value=excluded.value RETURNING key`;
const upsert = `INSERT INTO site_meta(key,value) VALUES (?1,?2)
  ON CONFLICT(key) DO UPDATE SET value=excluded.value
    WHERE json_array_length(site_meta.value,'$.rows') <= json_array_length(excluded.value,'$.rows')
      AND site_meta.value->>'$.checked' < excluded.value->>'$.checked'`;
const select = `SELECT json_group_array(json(value)) AS items FROM site_meta
  WHERE key IN (SELECT ?1 || value FROM json_each(?2))`;

export async function activeScores(db, sources, target, options = {}) {
  const now = options.now ?? Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const cutoff = new Date(now - 3 * 86400000).toISOString().slice(0, 10);
  const known = sources.filter((e) => e.start <= today && (!target || target === e.id));
  if (!known.length) return null;
  // Freeze the last good scores three days after the event. Keep serving
  // them until the release snapshot has also checked the completed event.
  const active = known.filter((e) => e.end >= cutoff);
  const ids = JSON.stringify(active.map((e) => e.id));
  const key =
    active.length &&
    (await db
      .prepare(acquire)
      .bind(lockKey, String(now), ids, now - hour, perHour)
      .first("key"));
  if (key) {
    const item = active.find((e) => lockKey + e.id === key);
    if (item)
      try {
        const response = await (options.fetch ?? fetch)("https://aoe-elo.com" + item.path, {
          headers: { Accept: "text/html", "User-Agent": "OpenBracket/0.1 (+https://openbrackets.org)" },
          redirect: "manual",
          signal: AbortSignal.timeout(8000),
        });
        const result = readSheet(await limitedText(response), item, now, options.knownPlayers);
        if (result) {
          const saved = await db
            .prepare("SELECT value FROM site_meta WHERE key=?1")
            .bind(updateKey + item.id)
            .first("value");
          if (!saved || !lostMeetings(slotsFor(JSON.parse(saved).rows), slotsFor(result.rows)).length)
            await db
              .prepare(upsert)
              .bind(updateKey + item.id, JSON.stringify(result))
              .run();
        }
      } catch {
        /* use the previous verified rows or the static release */
      }
  }
  return db
    .prepare(select)
    .bind(updateKey, JSON.stringify(known.map((e) => e.id)))
    .first("items");
}

export async function serveScores(request, env, ctx, sources, knownPlayers) {
  const url = new URL(request.url);
  const id = url.searchParams.get("event");
  const target = id === null ? 0 : Number(id);
  if (
    request.method !== "GET" ||
    (id !== null && (String(target) !== id || !sources.some((e) => e.id === target)))
  ) {
    return new Response(null, { status: 404 });
  }
  const key = new Request(
    "https://openbrackets.org/api/v1/aoe2/feed/scores" + (target ? "?event=" + target : ""),
  );
  try {
    const cached = await caches.default.match(key);
    if (cached) return cached;
    const data = await activeScores(env.DB, sources, target, { knownPlayers });
    const response = new Response(data ?? "[]", {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=180",
        "X-Content-Type-Options": "nosniff",
      },
    });
    ctx.waitUntil(caches.default.put(key, response.clone()).catch(() => undefined));
    return response;
  } catch {
    return new Response(null, { status: 204 });
  }
}
