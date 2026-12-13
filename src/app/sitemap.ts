import { oldClubs } from "@/lib/aoe2/team-history.server";
import { countries,countryDate } from "@/lib/aoe2/countries.server";
import { countryPath } from "@/lib/aoe2/countries";
import { seriesIndex, seriesPath, tournamentSeries } from "@/lib/aoe2/tournament-series";
import { players as indexedPlayers, events, teams, civs, asOf } from "@/lib/aoe2/catalog";
import { noticePages, listingPath } from "@/lib/aoe2/listings";
import { archiveProfile, archiveEvent, civPath, teamPath } from "@/lib/aoe2/identity";
import { techPath } from "@/lib/aoe2/tech";
import tree from "@/content/aoe2/tech-tree.json";
import type { MetadataRoute } from "next";
import { GAME_LIST } from "@/lib/games";
import { listTournaments } from "@/db/repository";
import { listMaps } from "@/db/maps-repository";
import { listPlayers } from "@/db/players-repository";

export const dynamic = "force-dynamic";

const BASE = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://openbrackets.org"
).replace(/\/+$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [tournaments, players, maps] = await Promise.all([
    listTournaments(),
    listPlayers(),
    listMaps(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${BASE}/players`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/maps`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/rules`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/organizers`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/api-docs`, changeFrequency: "weekly", priority: 0.7 },
  ];

  const gameRoutes: MetadataRoute.Sitemap = GAME_LIST.map((g) => ({
    url: `${BASE}/games/${g.slug}`,
    changeFrequency: "daily",
    priority: 0.85,
  }));

  const tournamentRoutes: MetadataRoute.Sitemap = tournaments.map((t) => ({
    url: `${BASE}/tournaments/${t.slug}`,
    lastModified: t.updatedAt,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  const playerRoutes: MetadataRoute.Sitemap = players.map((p) => ({
    url: `${BASE}/players/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: "weekly",
    priority: 0.75,
  }));

  const mapRoutes: MetadataRoute.Sitemap = maps.map((m) => ({
    url: `${BASE}/maps/${m.slug}`,
    changeFrequency: "daily",
    priority: 0.75,
  }));

  const reference: MetadataRoute.Sitemap = [
    ...["tournaments", "schedule", "results", "players", "players/compare", "countries", "ladder", "stats", "stats/teams", "teams", "teams/history", "civilizations", "civilizations/compare", "maps", "draft", "tech-tree", "tech-tree/compare", "updates", "coverage", "coverage/players"]
      .map(path => ({ url: BASE + "/games/aoe2/" + path })),
    { url: BASE + seriesIndex },
    ...tournamentSeries.map(s => ({ url: BASE + seriesPath(s.slug), lastModified: asOf })),
    ...noticePages.map(item => ({ url: BASE + listingPath(item), lastModified: item.checked })),
    ...countries.filter(c=>c.entrants || c.profiles>=5)
      .map(c=>({url:BASE+countryPath(c.code),lastModified:countryDate>asOf?countryDate:asOf})),
    ...indexedPlayers.map(p => ({ url: BASE + archiveProfile(p.id), lastModified: asOf })),
    ...events.filter(e=>!e.emptyRecord).map(e => ({ url: BASE + archiveEvent(e.id), lastModified: e.checked && e.checked > asOf ? e.checked : asOf })),
    ...[...oldClubs.values()].map(team=>({url:BASE+teamPath(team)})),
    ...[...teams.values()].map(team => ({ url: BASE + teamPath(team.name) })),
    ...civs.map(c => ({ url: BASE + civPath(c.name) })),
    ...tree.map(item => ({ url: BASE + techPath(item.kind, item.name) })),
  ];
  return [
    ...staticRoutes,
    ...reference,
    ...gameRoutes,
    ...tournamentRoutes,
    ...playerRoutes,
    ...mapRoutes,
  ];
}
