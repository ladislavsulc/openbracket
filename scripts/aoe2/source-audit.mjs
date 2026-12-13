import { origin, parseResults } from "./results.mjs";

// A sitemap lists public pages, including some empty placeholders excluded
// from the API. Never create an extra edition or transfer scores by name.
export const reviewedPlaceholders = [
  {
    id: 10,
    path: "/tournament/10/Escape-Champions-League",
    name: "Escape Champions League",
    series: "ecl",
    events: [99, 44, 67, 12, 14],
  },
  { id: 13, path: "/tournament/13/Nili-s-Appartment-Cup-2", name: "Nili's Appartment Cup 2", events: [58] },
  { id: 20, path: "/tournament/20/WSVG-2015", name: "WSVG 2015", series: "wsvg", events: [19, 21, 18, 29, 34] },
  { id: 81, path: "/tournament/81/Top-Experts-League--1", name: "Top Experts League #1", events: [74] },
];

export function sitemapIndex(xml, now = new Date()) {
  if (!/<urlset\b/.test(xml) || !xml.trim().endsWith("</urlset>"))
    throw Error("Incomplete AoE Tournament Elo sitemap");
  const groups = { player: {}, tournament: {} };
  const tags = [...xml.matchAll(/<loc>\s*([^<>]+?)\s*<\/loc>/g)];
  if (tags.length !== (xml.match(/<url\s*>/g) ?? []).length) throw Error("Incomplete sitemap links");
  for (const [, value] of tags) {
    const url = new URL(value.replaceAll("&amp;", "&"));
    if (url.origin !== origin || url.username || url.password) throw Error("Unexpected sitemap origin");
    const [, type, key] = url.pathname.split("/");
    if (!["player", "tournament"].includes(type) || !key) continue;
    if (!/^[1-9]\d{0,9}$/.test(key) || key in groups[type]) throw Error("Unexpected or duplicate sitemap ID");
    groups[type][key] = url.pathname;
  }
  if (!Object.keys(groups.player).length || !Object.keys(groups.tournament).length)
    throw Error("Missing sitemap groups");
  return { checked: now.toISOString().slice(0, 10), ...groups };
}

export function checkPlaceholder(event, html, now = new Date()) {
  const page = parseResults(html, event, now);
  if (page.rows.length || page.players.length || page.podium.length)
    throw Error("A formerly empty event now contains results. Review " + event.path);
  return { id: event.id, path: event.path, checked: page.checked.slice(0, 10) };
}

export function placeholdersToCheck(pages, events, checked = [], now = new Date()) {
  const active = new Set(events.map((e) => e.id));
  return reviewedPlaceholders.filter(
    (e) =>
      pages.tournament[e.id] === e.path &&
      !active.has(e.id) &&
      !checked.some(
        (proof) =>
          proof.id === e.id &&
          proof.path === e.path &&
          Date.parse(proof.checked) <= now.getTime() &&
          now.getTime() - Date.parse(proof.checked) < 60 * 86400000,
      ),
  );
}

export function reconcile(pages, players, events, verified = []) {
  function compare(type, items) {
    const index = new Set(items.map((item) => item.id));
    const sitemap = Object.keys(pages[type]).map(Number);
    const missing = sitemap.filter((id) => !index.has(id));
    const extra = [...index].filter((id) => !pages[type][id]);
    const matched = sitemap.length - missing.length;
    return { linked: sitemap.length, indexed: index.size, matched, missing, extra };
  }
  const player = compare("player", players),
    tournament = compare("tournament", events);
  const eventIds = new Set(events.map((e) => e.id));
  const placeholders = [];
  tournament.missing = tournament.missing.filter((id) => {
    const ref = reviewedPlaceholders.find((row) => row.id === id && row.path === pages.tournament[id]);
    if (!ref || !ref.events.every((id) => eventIds.has(id))) return true;
    const proof = verified.find((row) => row.id === id && row.path === ref.path);
    if (!proof || !(Date.parse(pages.checked) - Date.parse(proof.checked) < 90 * 86400000)) return true;
    placeholders.push({ ...ref, checked: proof.checked });
    return false;
  });
  return { checked: pages.checked, player, tournament, placeholders };
}
