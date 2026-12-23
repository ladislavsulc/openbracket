import { scoreSources } from "../edge/active-scores.mjs";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import next from "next";
import { embedVariants, snapshotKey, versionSql, buildVersionSql } from "./snapshot.mjs";

const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const tables = ["tournaments", "players", "revisions"];
const sql = [
  buildVersionSql,
  ...tables.map((table) => `SELECT * FROM ${table}`),
  // Snapshot only the public numeric field. Never copy owner hashes, keys or feed bodies.
  "SELECT key, value FROM site_meta WHERE key IN (SELECT 'tournament:team-size:' || id FROM tournaments) AND value GLOB '[1-8]'",
  "SELECT sql FROM sqlite_master WHERE type='table' AND name IN ('tournaments','players','revisions')",
].join(";");
const [version, ...results] = JSON.parse(
  execFileSync("cf", ["d1", "query", config.d1_databases[0].database_id, "--sql", sql], {
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: config.account_id },
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }),
);
const dir = mkdtempSync(join(tmpdir(), "openbracket-"));
const file = join(dir, "snapshot.db");
const assets = config.assets.directory;
const pages = {};
let app, server;
try {
  const db = new DatabaseSync(file);
  for (const row of results.pop().results) db.exec(row.sql);
  db.exec("CREATE TABLE site_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const teamSizeRow = db.prepare("INSERT INTO site_meta (key, value) VALUES (?, ?)");
  for (const row of results.pop().results) teamSizeRow.run(row.key, row.value);
  for (const [i, table] of tables.entries()) {
    const rows = results[i].results;
    if (!rows.length) continue;
    const columns = Object.keys(rows[0]);
    const insert = db.prepare(`INSERT INTO ${table} (${columns}) VALUES (${columns.map(() => "?")})`);
    for (const row of rows) insert.run(...columns.map((key) => row[key]));
  }
  if (db.prepare(versionSql).get().version !== version.results[0].version)
    throw new Error("D1 changed during snapshot");
  db.close();

  process.env.DATABASE_URL = "file:" + file;
  process.env.OPENBRACKET_RENDER_DB = "1";
  process.env.OPENBRACKET_RENDER_ORIGIN = config.vars.NEXT_PUBLIC_SITE_URL;
  app = next({ dev: false });
  await app.prepare();
  server = createServer(app.getRequestHandler()).listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const sitemap = await (await fetch(origin + "/sitemap.xml")).text();
  const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  if (!paths.includes("/") || !paths.includes("/maps")) throw new Error("Invalid sitemap");
  // Private lists and small country pages intentionally stay out of the
  // sitemap. They should still use the same static HTML as indexed routes.
  const generated = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
  const included = new Set(paths);
  for (const route of Object.keys(generated.routes)) {
    if (route.startsWith("/games/aoe2/") && !included.has(route)) paths.push(route);
  }
  for (const path of paths.filter(
    (path) => path.startsWith("/games/aoe2/") && path !== "/games/aoe2/tournaments",
  )) {
    if (!/^\/games\/aoe2\/[a-z0-9/-]+$/.test(path)) throw Error("Unexpected static route " + path);
    const target = assets + path + ".html";
    mkdirSync(dirname(target), { recursive: true });
    const source = ".next/server/app" + path + ".html";
    const content = readFileSync(source, "utf8");
    if (content.includes("NEXT_HTTP_ERROR_FALLBACK") || !content.includes("<h1"))
      throw Error("Invalid static HTML for " + path);
    copyFileSync(source, target);
  }
  mkdirSync(assets + "/_rendered", { recursive: true });
  copyFileSync(".next/server/app/api/v1/aoe2/catalog.body", assets + "/_rendered/aoe2.json");
  copyFileSync(".next/server/app/api/v1/aoe2/series.body", assets + "/_rendered/aoe2-series.json");
  paths.push(
    "/sitemap.xml",
    "/api/v1/games",
    "/api/v1/tournaments",
    "/api/v1/aoe2/local",
    "/api/v1/aoe2/calendar.ics",
    "/api/v1/calendar.ics",
  );
  for (const path of [...paths]) {
    if (/^\/(players|maps|tournaments)\//.test(path) || ["/players", "/maps"].includes(path))
      paths.push("/api/v1" + path);
    if (path.startsWith("/tournaments/"))
      paths.push("/api/v1" + path + "/ical", ...embedVariants(path.replace("/tournaments/", "/embed/")));
  }

  mkdirSync(assets + "/_rendered", { recursive: true });
  const dynamicPaths = paths.filter(
    (path) => !path.startsWith("/games/aoe2/") || path === "/games/aoe2/tournaments",
  );
  const start = Date.now();
  for (let offset = 0; offset < 31; offset++) {
    const day = new Date(start + offset * 86400000).toISOString().slice(0, 10);
    process.env.OPENBRACKET_RENDER_DAY = day;
    for (const path of dynamicPaths) {
      const key = snapshotKey(new Request(origin + path), day);
      if (!key || Object.hasOwn(pages, key)) continue;
      const response = await fetch(origin + path, { redirect: "error" });
      const body = await response.text();
      if (
        response.status !== 200 ||
        response.headers.has("set-cookie") ||
        body.includes("NEXT_HTTP_ERROR_FALLBACK") ||
        body.includes(origin) ||
        (path.startsWith("/api/") &&
          !response.headers
            .get("content-type")
            ?.includes(path.endsWith(".ics") || path.endsWith("/ical") ? "text/calendar" : "application/json"))
      )
        throw new Error("Unexpected render for " + path + " " + response.status);
      if (path === "/api/v1/tournaments") {
        const records = JSON.parse(body).tournaments;
        if (
          records.length !== results[0].results.length ||
          records.some(
            (t) => !results[0].results.some((row) => row.id === t.id && row.updated_at === t.updatedAt),
          )
        )
          throw new Error("Rendered tournaments differ from D1");
      }
      const id = Object.keys(pages).length;
      writeFileSync(assets + "/_rendered/" + id + ".bin", body);
      pages[key] = id;
    }
  }
  // If a write invalidates a render, let a small Worker bind fresh D1 props
  // to the same views. Generate one neutral template per route. The home
  // template carries calendar identities only, without rosters or results.
  process.env.OPENBRACKET_RENDER_DAY = new Date().toISOString().slice(0, 10);
  process.env.OPENBRACKET_RENDER_SHELL = "1";
  const templates = {};
  const surfaces = [
    "/",
    "/maps",
    "/players",
    "/games/aoe2/tournaments",
    ...paths.filter((p) => /^\/games\/[^/]+$/.test(p)),
    ...["tournaments", "players", "maps", "embed"].map((kind) => "/" + kind + "/ob-template"),
  ];
  for (const path of new Set(surfaces)) {
    const response = await fetch(origin + path, { redirect: "error" });
    const body = await response.text();
    if (
      response.status !== 200 ||
      response.headers.has("set-cookie") ||
      body.includes("NEXT_HTTP_ERROR_FALLBACK") ||
      (!body.includes("data-ob-template") && !path.startsWith("/games/aoe2"))
    )
      throw new Error("Missing current-page template for " + path + " " + response.status);
    const id = Object.keys(templates).length;
    writeFileSync(assets + "/_rendered/view-" + id + ".bin", body);
    templates[path] = id;
  }
  delete process.env.OPENBRACKET_RENDER_SHELL;
  copyFileSync(".next/server/app/_not-found.html", assets + "/_rendered/missing.bin");
  const catalog = JSON.parse(readFileSync(assets + "/_rendered/aoe2.json", "utf8"));
  const scoreArchive = JSON.parse(readFileSync(assets + "/_rendered/aoe2-series.json", "utf8"));
  const activeScores = scoreSources(catalog, new Date().toISOString().slice(0, 10), scoreArchive.events);
  const activePlayers = catalog.players.map((player) => player.id);
  const scores = Object.fromEntries(catalog.events.map((event) => [event.id, event.recorded ?? null]));
  for (const name of ["robots.txt", "manifest.webmanifest", "icon.svg"])
    copyFileSync(".next/server/app/" + name + ".body", assets + "/" + name);
  for (const name of ["api-docs", "rules", "import", "organizers"])
    copyFileSync(".next/server/app/" + name + ".html", assets + "/" + name + ".html");
  mkdirSync(assets + "/studio/events", { recursive: true });
  mkdirSync(assets + "/studio/players", { recursive: true });
  mkdirSync(assets + "/studio/community", { recursive: true });
  for (const name of [
    "studio/review",
    "studio/events/scores",
    "studio/events/practice",
    "studio/players/new",
    "studio/community/edits",
    "studio/community/notes",
    "studio",
  ]) {
    const source = ".next/server/app/" + name + ".html";
    if (existsSync(source)) copyFileSync(source, assets + "/" + name + ".html");
  }
  // Discover route roots at build time. An unrelated URL can use the
  // same static 404 without initializing a complete Next.js request.
  const routes = JSON.parse(readFileSync(".next/routes-manifest.json", "utf8"));
  const appRoots = [
    ...new Set([...routes.staticRoutes, ...routes.dynamicRoutes].map((r) => r.page.split("/")[1])),
  ];
  // Redirects within a known root still reach Next. A pattern outside those
  // roots could match an apparent 404, so disable the shortcut in that case.
  const roots =
    routes.redirects?.some((r) => !r.internal && !appRoots.includes(r.source.split("/")[1])) ||
    Object.values(routes.rewrites ?? {}).some((r) => r.length) ||
    appRoots.some((root) => root.startsWith("["))
      ? null
      : appRoots;
  const build = readFileSync(".next/BUILD_ID", "utf8").trim();
  writeFileSync(
    ".open-next/pages.json",
    JSON.stringify({
      build,
      roots,
      version: version.results[0].revision,
      pages,
      templates,
      scores,
      activeScores,
      activePlayers,
      etags: Object.fromEntries(results[0].results.map((row) => [row.slug, row.updated_at])),
    }),
  );
  console.log(
    "Rendered",
    Object.keys(pages).length,
    "public responses and",
    Object.keys(templates).length,
    "templates",
  );
} finally {
  server?.close();
  await app?.close();
  rmSync(dir, { recursive: true, force: true });
}
