// Reader-triggered, account-wide refreshes for two fixed public lists. No
// credentials or client arguments are sent upstream. Do the JSON projection in
// SQLite to keep serialization and large object graphs out of the Worker.
const hour = 3600000;
const feeds = new Map([
  [
    "players",
    {
      minimum: 1700,
      fields:
        "'elo', NULLIF(value->>'$.elo', 0), 'peak', value->>'$.elo_peak', " +
        "'rank', value->>'$.rank', 'team', value->>'$.team_name', 'lastPlayed', value->>'$.last_series_time'",
      valid:
        "json_type(value,'$.elo')='integer' AND (json_type(value,'$.rank')='null' OR " +
        "(json_type(value,'$.rank')='integer' AND value->>'$.rank' > 0))",
    },
  ],
  [
    "tournaments",
    {
      minimum: 880,
      fields:
        "'start', date(value->>'$.start_timestamp','unixepoch'), 'end', date(value->>'$.end_timestamp','unixepoch'), " +
        "'state', value->>'$.data_status'",
      valid:
        "json_type(value,'$.start_timestamp')='integer' AND json_type(value,'$.end_timestamp')='integer' AND " +
        "value->>'$.end_timestamp' >= value->>'$.start_timestamp' AND json_type(value,'$.data_status')='text'",
    },
  ],
]);

export function projection({ fields, valid }) {
  // D1 rejects malformed JSON. HAVING makes partial, empty or duplicate-ID
  // responses a no-op, leaving the previous good response and timestamp intact.
  return `INSERT OR REPLACE INTO site_meta (key, value)
    SELECT ?1, json_object('checked', ?2, 'rows',
      json_group_array(json_object(
        'id', value->>'$.id', 'name', trim(value->>'$.name'), 'url', value->>'$.url', ${fields}
      )))
    FROM json_each(?3)
    HAVING count(*) BETWEEN ?4 AND 10000
      AND count(*) = count(DISTINCT value->>'$.id')
      AND count(*) = count(*) FILTER (WHERE
        json_type(value,'$.id')='integer' AND value->>'$.id' > 0
        AND json_type(value,'$.name')='text' AND length(trim(value->>'$.name')) BETWEEN 1 AND 250
        AND json_type(value,'$.url')='text' AND length(value->>'$.url') BETWEEN 4 AND 512
        AND ${valid})`;
}

const acquire = `INSERT INTO site_meta (key,value) VALUES (?1,?2)
  ON CONFLICT(key) DO UPDATE SET value=excluded.value
  WHERE CAST(site_meta.value AS INTEGER) <= ?3 RETURNING key`;
const load = "SELECT value FROM site_meta WHERE key=?1";

export async function fetchFeed(db, name, options = {}) {
  const descriptor = feeds.get(name);
  if (!descriptor) return null;
  const now = options.now ?? Date.now();
  const key = "aoe2:v1:" + name;
  const stamp = Number(
    await db
      .prepare(load)
      .bind(key + ":lease")
      .first("value"),
  );
  if (!stamp || now - stamp >= hour) {
    // At most one request per list per hour across all PoPs, including failures.
    const won = await db
      .prepare(acquire)
      .bind(key + ":lease", String(now), now - hour)
      .first("key");
    if (won) {
      try {
        const response = await (options.fetch ?? fetch)("https://aoe-elo.com/api?request=" + name, {
          // The configured Workers runtime supports manual redirects. Only accept the original endpoint.
          redirect: "manual",
          signal: AbortSignal.timeout(8000),
          headers: { Accept: "application/json", "User-Agent": "OpenBracket/0.1 (+https://openbrackets.org)" },
        });
        if (response.ok && Number(response.headers.get("content-length")) <= 1500000) {
          const body = await response.text();
          if (body.length <= 1500000 && body.trimStart().startsWith("[")) {
            await db
              .prepare(projection(descriptor))
              .bind(key, new Date(now).toISOString(), body, descriptor.minimum)
              .run();
          }
        } else await response.body?.cancel();
      } catch {
        // Cold cache falls back to the checked-in snapshot on the client.
      }
    }
  }
  return db.prepare(load).bind(key).first("value");
}

export async function serveFeed(request, env, ctx, name, cache = caches.default) {
  if (!feeds.has(name) || !["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 404 });
  const cacheKey = new Request("https://openbrackets.org/api/v1/aoe2/feed/" + name);
  try {
    let response = await cache.match(cacheKey);
    if (!response) {
      const body = await fetchFeed(env.DB, name);
      response = new Response(body, {
        status: body ? 200 : 204,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": body ? "public, max-age=900" : "public, max-age=60",
          "X-Content-Type-Options": "nosniff",
        },
      });
      // A 204 has no body to store. The D1 lease already throttles failures.
      if (body) ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => undefined));
    }
    return request.method === "HEAD" ? new Response(null, response) : response;
  } catch {
    return new Response(null, { status: 204 });
  }
}
