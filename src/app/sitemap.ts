import type { MetadataRoute } from "next";
import { GAME_LIST } from "@/lib/games";
import { listTournaments } from "@/db/repository";
import { listPlayers } from "@/db/players-repository";

export const dynamic = "force-dynamic";

const BASE = "https://openbrackets.org";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [tournaments, players] = await Promise.all([
    listTournaments(),
    listPlayers(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: "hourly", priority: 1 },
    { url: `${BASE}/players`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/rules`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/studio`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/import`, changeFrequency: "weekly", priority: 0.8 },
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

  return [
    ...staticRoutes,
    ...gameRoutes,
    ...tournamentRoutes,
    ...playerRoutes,
  ];
}
