import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { Tokenizer, TokenizerMode } from "parse5";
import { build } from "esbuild";
import { embedVariants } from "./snapshot.mjs";

// A release check for the exact assets which will be sent to Cloudflare.
// Never contacts the network, follows remote URLs or opens a real database.
const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const origin = new URL(config.vars.NEXT_PUBLIC_SITE_URL).origin;
const base = config.assets.directory;
const snapshot = JSON.parse(readFileSync(".open-next/pages.json", "utf8"));
const assets = new Set(
  readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => "/" + relative(base, join(e.parentPath, e.name)).replaceAll("\\", "/")),
);
const routes = new Set([...assets].filter((a) => a.endsWith(".html")).map((a) => a.slice(0, -5)));
const read = (file) => readFileSync(base + file, "utf8");
const fileFor = (n) => "/_rendered/" + n + ".bin";
const issues = new Map();
const report = (problem, from) => {
  const sources = issues.get(problem) ?? { count: 0, first: from };
  sources.count++;
  issues.set(problem, sources);
};
const html = new Map([...routes].map((route) => [route + ".html", route]));
const indexed = new Set();
const slugSet = new Set(Object.keys(snapshot.etags));
const api = JSON.parse(readFileSync(".next/routes-manifest.json", "utf8"));
const endpoints = [...api.dynamicRoutes, ...api.staticRoutes]
  .filter((r) => r.page.startsWith("/api/v1/"))
  .map((r) => new RegExp(r.regex));

let biggest = { file: "", size: 0 };
for (const path of assets) {
  const size = statSync(base + path).size;
  if (size > biggest.size) biggest = { file: path, size };
  if (size > 25 * 1024 * 1024) report("Asset above 25 MiB", path);
}
if (assets.size > 20_000) report("Over 20,000 Free plan assets", base);
for (const [key, n] of Object.entries(snapshot.pages)) {
  const path = key.replace(/^\d{4}-\d\d-\d\d/, "");
  const file = fileFor(n);
  assert(assets.has(file), "Missing " + file + " for " + key);
  routes.add(path.split("?")[0]);
  if (!path.startsWith("/api/") && !path.endsWith(".xml")) html.set(file, path);
  if (path.endsWith("/ical") || path.endsWith(".ics")) {
    const body = read(file).replace(/\r?\n /g, "");
    if (
      !body.startsWith("BEGIN:VCALENDAR") ||
      !body.includes("END:VCALENDAR") ||
      /localhost|127\.0\.0\.1/.test(body) ||
      !body.includes(origin + "/tournaments/")
    )
      report("Incorrect calendar", key);
  }
}
for (const match of read(fileFor(snapshot.pages["/sitemap.xml"])).matchAll(/<loc>(.*?)<\/loc>/g)) {
  const url = new URL(match[1]);
  if (url.origin !== origin || !routes.has(url.pathname)) report("Unserved sitemap entry", match[1]);
  if (indexed.has(url.pathname)) report("Repeated sitemap entry", url.pathname);
  indexed.add(url.pathname);
}
assert(indexed.has("/") && indexed.has("/games/aoe2/players"), "Sitemap missing key routes");
const prebuilt = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8")).routes;
for (const path of Object.keys(prebuilt)) {
  if (path.startsWith("/games/aoe2/") && !assets.has(path + ".html"))
    report("No static asset for generated page", path);
}

let links = 0;
const checked = new Map();
function inspect(href, from) {
  if (!href || href.startsWith("#") || href.startsWith("data:")) return;
  if (href.startsWith("/") && checked.has(href)) {
    if (checked.get(href)) links++;
    return;
  }
  try {
    const url = new URL(href, new URL(from, origin));
    if (url.origin !== origin && url.hostname !== "www.openbrackets.org") return;
    const dest = decodeURIComponent(url.pathname);
    if (href.startsWith("/")) checked.set(href, true);
    links++;
    if (routes.has(dest) || assets.has(dest) || dest === "/llms.txt") return;
    if (dest.startsWith("/studio/") && slugSet.has(dest.slice(8))) return;
    if (dest.startsWith("/api/v1/") && endpoints.some((re) => re.test(dest))) {
      const match = dest.match(/^\/api\/v1\/tournaments\/([^/]+)/);
      if (!match || slugSet.has(match[1])) return;
    }
    report("Missing " + dest, from);
  } catch {
    report("Invalid link " + href.slice(0, 120), from);
  }
}

const pagesForNotes = JSON.parse(
  execFileSync(
    process.execPath,
    [
      "--require",
      "tsx/cjs",
      "-e",
      'process.stdout.write(JSON.stringify(Object.keys(require("./src/lib/aoe2/note-pages.server.ts").noteTopics)))',
    ],
    { encoding: "utf8", maxBuffer: 2_000_000 },
  ),
);
const eligible = new Set(pagesForNotes);
const hasEditor = new Set();
const noop = () => {};
for (const [file, route] of html) {
  const body = read(file);
  const path = route.split("?")[0];
  const canonicals = [];
  const meta = new Map();
  let titles = 0;
  let svg = 0;
  let headings = 0;
  let excluded = false;
  const tokens = new Tokenizer(
    {},
    {
      onStartTag(tag) {
        const name = tag.tagName;
        if (name === "svg" && !tag.selfClosing) svg++;
        if (name === "h1") headings++;
        if (name === "title") {
          if (!svg) titles++;
          tokens.state = TokenizerMode.RCDATA;
        }
        if (name === "style") tokens.state = TokenizerMode.RAWTEXT;
        if (name === "script") tokens.state = TokenizerMode.SCRIPT_DATA;
        if (!["a", "link", "script", "img", "video", "source", "meta"].includes(name)) return;
        const attrs = Object.fromEntries(tag.attrs.map((a) => [a.name, a.value]));
        if (name === "a" && attrs.href?.startsWith("/studio/community/notes?")) {
          const page = new URL(attrs.href, origin).searchParams.get("page");
          if (page !== path || !eligible.has(path)) report("Unrecognized page note link", route);
          else hasEditor.add(path);
        }
        if (name === "link" && attrs.rel === "canonical") canonicals.push(attrs.href);
        if (name === "meta" && (attrs.property || attrs.name)) {
          const key = attrs.property || attrs.name;
          if (meta.has(key) && /^(?:og|twitter):(?:title|image|description|url)$/.test(key))
            report("Duplicate " + key, route);
          meta.set(key, attrs.content);
        }
        if (name === "meta" && attrs.name === "robots" && attrs.content?.includes("noindex")) excluded = true;
        inspect(attrs.href ?? attrs.src ?? attrs.poster, route);
      },
      onEndTag(tag) {
        if (tag.tagName === "svg") svg--;
      },
      onCharacter: noop,
      onWhitespaceCharacter: noop,
      onNullCharacter: noop,
      onDoctype: noop,
      onComment: noop,
      onEof: noop,
    },
  );
  tokens.write(body, true);
  if (body.includes("NEXT_HTTP_ERROR_FALLBACK") || body.includes("http://127.0.0.1:"))
    report("Invalid HTML content", route);
  if (titles !== 1) report(titles + " title tags", route);
  if (indexed.has(path)) {
    if (headings !== 1) report(headings + " h1 headings", route);
    if (excluded) report("Sitemap includes a noindex page", route);
    if (
      !meta.get("og:title") ||
      meta.get("og:title") !== meta.get("twitter:title") ||
      !URL.canParse(meta.get("og:url")) ||
      new URL(meta.get("og:url")).href !== origin + path ||
      meta.get("og:description") !== meta.get("description") ||
      !meta.get("description") ||
      meta.get("twitter:description") !== meta.get("description")
    )
      report("Page preview mismatch", route);
    const image = meta.get("og:image");
    if (
      !image?.startsWith(origin + "/images/social/") ||
      meta.get("twitter:image") !== image ||
      !assets.has(image.slice(origin.length))
    )
      report("Missing preview image", route);
    const documents = [...body.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)];
    const detail =
      /^\/(?:games\/aoe2\/(?:players|teams|countries|tournaments(?:\/series)?|civilizations|tech-tree)|players|maps|tournaments)\/[a-z0-9-]+$/.test(
        path,
      ) &&
      !["/games/aoe2/teams/history", "/games/aoe2/tournaments/series"].includes(path) &&
      !path.endsWith("/compare");
    if ((detail || path === "/") && documents.length !== 1) report("Missing page data", route);
    for (const [, value] of documents) {
      const doc = JSON.parse(value);
      if (
        doc.url !== origin + path ||
        (detail &&
          (doc.mainEntity?.url !== origin + path ||
            !doc.mainEntity?.name ||
            doc.breadcrumb?.itemListElement.at(-1)?.item !== doc.url))
      )
        report("Page data mismatch", route);
    }
    if (canonicals.length !== 1 || new URL(canonicals[0]).href !== origin + path)
      report("Check canonical " + (canonicals[0] ?? "missing"), route);
  }
}

// Send real requests through the release router. Make accidental server
// rendering and database reads beyond the single fingerprint check fail.
const result = await build({
  entryPoints: ["edge/worker.mjs"],
  format: "esm",
  platform: "node",
  bundle: true,
  write: false,
  plugins: [
    {
      name: "snapshot-only",
      setup(builder) {
        builder.onResolve({ filter: /worker\.js$|\.ts$|openbracket-api\.mjs$/ }, (args) => ({
          path: args.path,
          namespace: "unavailable",
        }));
        builder.onLoad({ filter: /.*/, namespace: "unavailable" }, () => ({
          contents: 'throw Error("Fell through snapshot routing");export default {}',
        }));
      },
    },
  ],
});
const { default: worker } = await import(
  "data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64")
);
let queries = 0;
const env = {
  ASSETS: { fetch: async (url) => new Response(read(new URL(url).pathname)) },
  DB: {
    prepare: (sql) => {
      assert(sql.includes("public:render:v1"));
      queries++;
      return { first: () => snapshot.version };
    },
  },
};
for (const path of eligible) {
  if (!hasEditor.has(path)) report("No page note editor", path);
}
let variants = 0;
for (const slug of slugSet) {
  for (const path of embedVariants("/embed/" + slug)) {
    const url = new URL(path, origin);
    url.searchParams.set("utm_source", "release-test");
    const start = queries;
    const response = await worker.fetch(new Request(url), env, {});
    const body = await response.text();
    const color = { koe: "0c1720", light: "f4f1ea", dark: "0b0e13" }[url.searchParams.get("theme") ?? "dark"];
    if (
      queries !== start + 1 ||
      response.headers.get("X-OpenBracket-Render") !== "snapshot" ||
      !body.includes("flex min-h-screen flex-col bg-[#" + color + "]") ||
      body.includes("Live interactive bracket powered by OpenBracket") !== url.searchParams.has("hideHeader")
    )
      report("Iframe theme, header or routing mismatch", path);
    variants++;
  }
  const apiPath = "/api/v1/tournaments/" + slug + "/ical";
  const download = await worker.fetch(new Request(new URL(apiPath, origin)), env, {});
  assert.equal(download.headers.get("Content-Type"), "text/calendar; charset=utf-8");
  assert.equal(download.headers.get("Content-Disposition"), 'inline; filename="' + slug + '.ics"');
}
console.log(
  "Checked",
  html.size,
  "HTML responses,",
  links,
  "internal references,",
  indexed.size,
  "sitemap pages,",
  hasEditor.size,
  "page note links and",
  variants,
  "iframe variants.",
);
console.log(assets.size, "assets. Largest", biggest.file, (biggest.size / 1048576).toFixed(2), "MiB.");
if (issues.size) {
  for (const [key, issue] of issues) console.error(key, "(" + issue.count + "), first seen on", issue.first);
  process.exitCode = 1;
}
