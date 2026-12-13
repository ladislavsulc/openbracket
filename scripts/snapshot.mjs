// The app stamps every tournament and player mutation. Include IDs to detect
// deletes and replacements, and revisions because they appear on detail pages.
// Explicit json() preserves nested arrays across D1 and SQLite 3.54+, which
// otherwise treats the scalar subquery results as ordinary strings.
export const versionSql = `SELECT json_array(
  json((SELECT json_group_array(slug || ':' || updated_at ORDER BY slug) FROM tournaments)),
  json((SELECT json_group_array(slug || ':' || updated_at ORDER BY slug) FROM players)),
  json((SELECT json_group_array(id ORDER BY id) FROM revisions))
) AS version`;

// A single indexed lookup replaces a scan of all public tables on each read.
// Install the triggers and first value together, after seeding. A deployment
// built before installation can use the full fingerprint as its initial value.
const revisionKey = "public:render:v1";
const revision = `SELECT value FROM site_meta WHERE key='${revisionKey}'`;
export const buildVersionSql = `SELECT version, COALESCE((${revision}), version) AS revision FROM (${versionSql})`;
export const installRevision = [
  ...["players", "revisions", "tournaments"].flatMap((table) =>
    ["insert", "update", "delete"].map(
      (action) =>
        `CREATE TRIGGER IF NOT EXISTS render_v1_${table}_${action} AFTER ${action} ON ${table} BEGIN
        UPDATE site_meta SET value=hex(randomblob(16)) WHERE key='${revisionKey}';
      END`,
    ),
  ),
  `INSERT OR IGNORE INTO site_meta (key, value) SELECT '${revisionKey}', version FROM (${versionSql})`,
  revision,
];

export async function currentVersion(db) {
  try {
    const saved = await db.prepare(revision).first("value");
    if (saved !== null) return saved;
    const batch = await db.batch(installRevision.map((statement) => db.prepare(statement)));
    return batch.at(-1).results[0]?.value;
  } catch (error) {
    // Let the app seed a fresh database. Deployments without trigger support
    // can still verify the content via the full, read-only fingerprint.
    if (String(error).includes("no such table")) return null;
    return db.prepare(versionSql).first("version");
  }
}

// These indexes restore all filters from the URL after hydration. The HTML
// never depends on the query and shares the same versioned asset.
const clientFiltered = new Set(["/", "/players", "/maps", "/games/aoe2/tournaments"]);

// The iframe has six public variants. Normalize query order, default theme
// and tracking parameters without mixing the framed and headerless views.
export function embedVariants(path) {
  return [
    "",
    "?hideHeader=1",
    "?theme=light",
    "?theme=light&hideHeader=1",
    "?theme=koe",
    "?theme=koe&hideHeader=1",
  ].map((query) => path + query);
}
export function snapshotKey(request, day) {
  const { pathname, search, searchParams } = new URL(request.url);
  const headers = request.headers;
  if (
    !["GET", "HEAD"].includes(request.method) ||
    searchParams.get("render") === "server" ||
    ["rsc", "next-action", "next-router-state-tree", "range", "authorization"].some((name) =>
      headers.has(name),
    ) ||
    headers.get("accept")?.includes("text/markdown")
  )
    return null;

  if (/^\/embed\/[a-z0-9-]+$/.test(pathname)) {
    if (searchParams.getAll("hideHeader").length > 1 || searchParams.getAll("theme").length > 1) return null;
    const theme = searchParams.get("theme");
    const params = new URLSearchParams();
    if (theme === "light" || theme === "koe") params.set("theme", theme);
    if (searchParams.get("hideHeader") === "1") params.set("hideHeader", "1");
    return pathname + (params.size ? "?" + params : "");
  }
  if (
    search &&
    !clientFiltered.has(pathname) &&
    !/^\/(?:players|maps|games|tournaments)\/[a-z0-9-]+$/.test(pathname)
  )
    return null;

  if (
    /^\/(?:api\/v1\/)?(?:players|maps)(?:\/[a-z0-9-]+)?$/.test(pathname) ||
    ["/sitemap.xml", "/api/v1/games", "/api/v1/aoe2/local", "/api/v1/calendar.ics"].includes(pathname) ||
    /^\/api\/v1\/tournaments\/[a-z0-9-]+\/ical$/.test(pathname)
  )
    return pathname;

  if (
    pathname === "/" ||
    /^\/games\/[a-z0-9-]+$/.test(pathname) ||
    /^\/(?:api\/v1\/)?tournaments\/[a-z0-9-]+$/.test(pathname) ||
    ["/api/v1/tournaments", "/games/aoe2/tournaments", "/api/v1/aoe2/calendar.ics"].includes(pathname)
  )
    return day + pathname;
  return null;
}
