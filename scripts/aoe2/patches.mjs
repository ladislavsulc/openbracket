import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import { setTimeout as wait } from "node:timers/promises";
import { parse } from "parse5";
import { z } from "zod";

export const releasesUrl = "https://www.ageofempires.com/news/category/releases/?game=aoeiide";
const source = "https://www.ageofempires.com/news/";
const target = "src/content/aoe2/patches.json";
const dir = "data/aoe2-cache/releases";
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const currentCivs = new Set(read("src/content/aoe2/civilizations.json").rows.map((c) => c.name));
const mapKey = (text) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const knownMaps = new Map(
  Object.values(read("src/content/aoe2/map-keys.json")).map((name) => [mapKey(name), name]),
);
function knownMapLabel(text) {
  return knownMaps.get(
    mapKey(
      text
        .replace(/^🌐\s*|^new map:\s*/i, "")
        .replace(/[!:]$/, "")
        .trim(),
    ),
  );
}
const normalize = (text) => text.replace(/\s+/gu, " ").trim();
const attr = (node, key) => node.attrs?.find((a) => a.name === key)?.value;
const has = (node, name) => attr(node, "class")?.split(/\s+/).includes(name);
const content = (node) =>
  node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(content).join("");
function visit(node, fn) {
  fn(node);
  for (const child of node.childNodes ?? []) visit(child, fn);
}

function release(title) {
  if (
    !/\b(?:age of empires ii|age ii|aoe ?ii)\b/i.test(title) ||
    !/\b(?:definitive edition|de)\b/i.test(title) ||
    /\b(?:preview|beta|PUP)\b/i.test(title)
  )
    return;
  const match = title.match(/\b(update|hotfix|patch)[\s:#–—-]+(\d{4,7})\b/i);
  if (!match) return;
  return { version: match[2], kind: match[1].toLowerCase() === "hotfix" ? "Hotfix" : "Update" };
}

export function releasePage(html) {
  const links = [],
    rejected = [];
  let last = 1,
    posts = 0;
  visit(parse(html), (node) => {
    if (node.nodeName !== "a") return;
    const url = attr(node, "href") ?? "";
    if (has(node, "pagination__number") && url.startsWith(source + "category/releases/?")) {
      const page = Number(new URL(url).searchParams.get("paged"));
      if (Number.isSafeInteger(page) && page > 0) last = Math.max(last, page);
    }
    if (!has(node, "post__link")) return;
    if (!url.startsWith(source) || !/^[a-z0-9_-]+\/$/i.test(url.slice(source.length)))
      throw Error("Unexpected release link format");
    let title = "";
    visit(node, (item) => {
      if (has(item, "post__title")) title = normalize(content(item));
    });
    if (!title) throw Error("Release title missing");
    posts++;
    const info = release(title);
    if (info) links.push({ ...info, url });
    else if (/\b(?:patch|update|hotfix)\b.*\d{4,}/i.test(title) && !/\bHD\b/i.test(title)) rejected.push(url);
  });
  if (!posts || last > 60) throw Error("Unexpected official release list");
  return { links, last, rejected };
}

const topics = [
  ["Balance", /balance (?:changes|updates)|^balance$/i],
  ["Maps", /random maps?|^maps?(?: & map balance)?$|map pool/i],
  ["Multiplayer", /multiplayer|ranked|matchmaking/i],
  ["Stability", /stability|performance|crashes/i],
  ["Controls", /^(?:UI|user interface|hotkeys?|interface)$/i],
  ["Pathfinding", /pathfinding|path finding/i],
  ["Campaigns", /campaign/i],
  ["AI", /^(?:AI|artificial intelligence)$/i],
  ["Editor & mods", /scenario editor|modding|mod support/i],
];
export function releaseMetadata(html, listing) {
  let url, date, title, displayDate;
  const tags = new Set(),
    civs = new Set(),
    maps = new Set();
  let inMaps = false;
  visit(parse(html), (node) => {
    if (node.nodeName === "meta" && attr(node, "property") === "article:published_time")
      date = attr(node, "content")?.slice(0, 10);
    if (node.nodeName === "time" && has(node, "article__date"))
      displayDate = attr(node, "datetime")?.slice(0, 10);
    if (node.nodeName === "link" && attr(node, "rel") === "canonical") url = attr(node, "href");
    if (node.nodeName === "h1" && has(node, "article__title")) title = normalize(content(node));
    const headingNode = /^h[2-5]$/.test(node.nodeName);
    const label = has(node, "accordion__title") || node.nodeName === "strong" || node.nodeName === "b";
    if (!headingNode && !label) return;
    const heading = normalize(content(node));
    // Include patch sections and rotations only, never incidental prose or
    // scripting references (e.g. "coastal" is also a terrain type).
    const name = knownMapLabel(heading);
    if (headingNode && !name && node.nodeName !== "h5" && !/^[“"]/.test(heading))
      inMaps =
        /^(?:(?:new |random |real world )?maps?(?: changes| updates| fixes| balance| generation & layout)?!?|ranked map rotation|ensemble studios rework changes)$/i.test(
          heading,
        );
    if (name && (inMaps || /^new map:/i.test(heading))) {
      maps.add(name);
      tags.add("Maps");
    }
    if (!headingNode || node.nodeName === "h5") return;
    if (currentCivs.has(heading)) civs.add(heading);
    for (const [label, pattern] of topics) if (pattern.test(heading)) tags.add(label);
  });
  const result = title && release(title);
  if (!result || result.version !== listing.version || result.kind !== listing.kind || url !== listing.url)
    throw Error("Publisher page disagrees with the release list for " + listing.version);
  date = z.iso.date().parse(displayDate ?? date);
  if (date < "2019-11-14" || date > new Date().toISOString().slice(0, 10))
    throw Error("Unexpected publication date");
  // Only release identifiers, publisher dates and known heading classifications
  // enter the index. Text, artwork, HTML and user contributions stay upstream.
  return {
    ...result,
    date,
    url,
    topics: [...tags].sort(),
    maps: [...maps].sort(),
    civilizations: [...civs].sort(),
  };
}

function save(file, data) {
  const tmp = file + "." + process.pid + ".tmp";
  writeFileSync(tmp, JSON.stringify(data) + "\n");
  renameSync(tmp, file);
}

let previous = 0;
async function load(url, file, ttl) {
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < ttl) return readFileSync(file, "utf8");
  await wait(Math.max(0, previous + 2500 - Date.now()));
  previous = Date.now();
  const res = await fetch(url, {
    headers: { "User-Agent": "https://openbrackets.org" },
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html"))
    throw Error("Publisher returned " + res.status + " for " + url);
  const html = await res.text();
  if (html.length > 2500000) throw Error("Unexpected release page size.");
  writeFileSync(file, html);
  return html;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { history: { type: "boolean" } } });
  mkdirSync(dir, { recursive: true });
  const old = existsSync(target) ? read(target) : { rows: [] };
  const rows = new Map(old.rows.map((item) => [item.version, item]));
  const indexed = new Map();
  let end = 1;
  for (let n = 1; n <= end; n++) {
    const url = n === 1 ? releasesUrl : source + "category/releases/?paged=" + n + "&game=aoeiide";
    const page = releasePage(await load(url, dir + "/list-" + n + ".html", 3600000));
    if (n === 1) {
      if (page.last < 5) throw Error("Publisher pagination is incomplete.");
      end = values.history ? page.last : Math.min(page.last, 3);
    }
    for (const row of page.links) {
      if (indexed.has(row.version) && indexed.get(row.version).url !== row.url)
        throw Error("Conflicting URLs for build " + row.version);
      indexed.set(row.version, row);
    }
    console.log("List", n, "of", end, "·", indexed.size, "numbered builds");
    for (const url of page.rejected) console.log("Review listing", url);
  }
  if (!indexed.size) throw Error("No recognized builds in the latest releases.");
  const day = statSync(dir + "/list-1.html")
    .mtime.toISOString()
    .slice(0, 10);
  if (old.checked && day < old.checked) throw Error("Release list is older than the last check.");
  for (const row of indexed.values()) {
    const previous = rows.get(row.version);
    if (previous && previous.url !== row.url) throw Error("Changed source for " + row.version);
    if (previous && !values.history) continue;
    const result = releaseMetadata(await load(row.url, dir + "/" + row.version + ".html", 90 * 86400000), row);
    rows.set(row.version, result);
    console.log("Indexed", result.date, result.kind, result.version);
  }
  const sorted = [...rows.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || Number(b.version) - Number(a.version),
  );
  if (old.rows.length && !indexed.has(old.rows[0].version) && sorted[0].date <= old.rows[0].date)
    throw Error("The publisher index no longer contains the most recent known build. Review before replacing.");
  save(target, { checked: day, rows: sorted });
  console.log("Published", sorted.length, "official builds through", sorted[0].date);
}
