import { homeItems } from "../src/lib/home-items";
import { socialImage } from "../src/lib/social";
import { playerSubject, structuredText, tournamentSubject, type Subject } from "../src/lib/structured";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { playerHistory, playerList } from "../src/db/player-record";
import { directoryData } from "../src/lib/player-directory";
import { RELATED_MAP_LIMIT, type PageData, type ViewName, type PublicViews } from "../src/lib/public-views";
import { asNative, linkedEventId } from "../src/lib/aoe2/calendar";
import { enrichTournamentEntrants } from "../src/lib/tournament-enrichment";
import { GAMES, isGameSlug } from "../src/lib/games";
import { columns, readMaps, playersSql, revisionsSql, toRecord, type RecordRow } from "./public-data";
import type { RevisionRecord } from "../src/lib/types";

export function viewFor(pathname: string): ViewName | null {
  if (pathname === "/") return "home";
  if (pathname === "/games/aoe2" || pathname === "/games/aoe2/tournaments") return "aoe2";
  if (pathname === "/players" || pathname === "/maps") return pathname.slice(1) as "players" | "maps";
  const parts = pathname.match(/^\/(games|players|maps|tournaments|embed)\/([a-z0-9-]{1,128})$/);
  if (!parts) return null;
  switch (parts[1]) {
    case "games":
      return isGameSlug(parts[2]) ? "game" : null;
    case "players":
      return "player";
    case "maps":
      return "map";
    case "tournaments":
      return "tournament";
    case "embed":
      return "embed";
    default:
      return null;
  }
}

export function templatePath(url: URL) {
  const view = viewFor(url.pathname);
  return view && ["player", "map", "tournament", "embed"].includes(view)
    ? url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1) + "ob-template"
    : url.pathname;
}

// The same React views serve normal SSR and these payloads. Read only public
// columns, in one D1 batch, so a score edit can't mix two revisions.
export async function pageData(
  url: URL,
  db: D1Database,
  today: string,
  results: Record<string, number | null>,
) {
  const view = viewFor(url.pathname);
  if (!view) return null;
  const slug = url.pathname.split("/").at(-1)!;
  const record = <K extends ViewName>(payload: Omit<PageData<K>, "today">): PageData<K> => ({
    ...payload,
    today,
  });
  if (view === "map" || view === "maps") {
    const maps = await readMaps(db);
    if (view === "maps") return record({ view, props: { maps } });
    const map = maps.find((m) => m.slug === slug);
    if (!map) return null;
    const related = maps.filter((m) => m.game === map.game && m.slug !== slug).slice(0, RELATED_MAP_LIMIT);
    return record({
      view,
      props: { map, related },
      title: map.name + " (" + GAMES[map.game].shortName + ")",
      image: socialImage("/maps/" + map.slug, map.game),
      description: map.description,
      canonical: "/maps/" + map.slug,
    });
  }
  const game = view === "game" ? slug : view === "aoe2" ? "aoe2" : null;
  const games = db.prepare(
    `SELECT ${columns} FROM tournaments ${game ? "WHERE game = ?1 " : ""}ORDER BY start_date DESC, slug ASC`,
  );
  const batch: D1PreparedStatement[] = [game ? games.bind(game) : games];
  if (["player", "players", "tournament", "embed"].includes(view)) batch.push(db.prepare(playersSql));
  if (view === "tournament") batch.push(db.prepare(revisionsSql).bind(slug));
  const [competition, people, changes] = await db.batch(batch);
  const tournaments = (competition.results as unknown as RecordRow[]).map(toRecord);
  if (view === "home") return record({ view, props: { items: homeItems(tournaments, today) } });
  if (view === "aoe2") return record({ view, props: { local: tournaments.map(asNative) } });
  if (view === "game" && isGameSlug(slug)) return record({ view, props: { slug, tournaments } });
  const allPlayers = playerList(people.results as unknown as Parameters<typeof playerList>[0], tournaments);
  if (view === "players") return record({ view, props: directoryData(allPlayers, tournaments) });
  if (view === "player") {
    const player = allPlayers.find((p) => p.slug === (slug === "yo" ? "mr-yo" : slug));
    if (!player) return null;
    return record({
      view,
      props: { player, allPlayers, history: playerHistory(player, tournaments) },
      title: player.name + " (" + GAMES[player.game].shortName + ")",
      image: socialImage("/players/" + player.slug, player.game),
      description: player.bio.slice(0, 220),
      canonical: "/players/" + player.slug,
    });
  }
  const source = tournaments.find((t) => t.slug === slug);
  if (!source) return null;
  const tournament = enrichTournamentEntrants(source, allPlayers);
  const canonical = "/tournaments/" + slug;
  if (view === "embed") {
    const query = {
      theme: url.searchParams.get("theme") ?? undefined,
      hideHeader: url.searchParams.get("hideHeader") ?? undefined,
    };
    return record({ view, props: { tournament, query }, title: tournament.name + " bracket", canonical });
  }
  const revisions = changes.results as unknown as RevisionRecord[];
  const id = tournament.game === "aoe2" && linkedEventId(tournament);
  const coverage = id && Object.hasOwn(results, id) ? { id, recorded: results[id] ?? undefined } : undefined;
  return record({
    view: "tournament",
    props: { tournament, revisions, coverage },
    image: socialImage(canonical, tournament.game),
    title: tournament.name,
    description: tournament.summary,
    canonical,
  });
}

export function subjectScript(data: PageData<ViewName>) {
  if (!data.canonical) return "";
  let subject: Subject;
  if (data.view === "tournament")
    subject = tournamentSubject((data.props as PublicViews["tournament"]).tournament);
  else if (data.view === "player") subject = playerSubject((data.props as PublicViews["player"]).player);
  else if (data.view === "map")
    subject = {
      type: "DefinedTerm",
      path: data.canonical,
      name: (data.props as PublicViews["map"]).map.name,
      description: data.description,
    };
  else return "";
  return '<script type="application/ld+json">' + structuredText(subject) + "</script>";
}

export function pageScript(data: PageData<ViewName>) {
  // A raw '<' could end the inert JSON script tag, even inside a quoted string.
  return (
    '<script type="application/json" id="ob-page-data">' +
    JSON.stringify(data).replaceAll("<", "\\u003c") +
    "</script>"
  );
}
