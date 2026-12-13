import { StructuredData } from "@/components/structured-data";
import { pageMetadata, siteDescription } from "@/lib/social";
import { CurrentMap } from "@/components/runtime/current-map";
import { MapView } from "@/components/runtime/map-view";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RELATED_MAP_LIMIT } from "@/lib/public-views";
import { getMapBySlug, listMaps } from "@/db/maps-repository";
import { GAMES } from "@/lib/games";

export const dynamic = "force-dynamic";

const DESCRIPTION_MAX_LENGTH = 220;

const loadMap = cache(async (slug: string) => getMapBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (process.env.OPENBRACKET_RENDER_SHELL) return pageMetadata({ title: "Map", description:siteDescription, alternates: { canonical: "/maps/ob-template" } });
  const { slug } = await params;
  const map = await loadMap(slug);
  if (!map) {
    return { title: "Map not found" };
  }
  const game = GAMES[map.game];
  const featured =
    map.tournamentCount === 0
      ? "Tracked on OpenBracket; no tournaments feature it yet."
      : `Featured in ${map.tournamentCount} OpenBracket ${
          map.tournamentCount === 1 ? "tournament" : "tournaments"
        }.`;
  const summary = `${map.name} — ${game.name} ${map.custom ? "custom map" : "map"}. ${featured} ${map.description}`;
  const description =
    summary.length <= DESCRIPTION_MAX_LENGTH
      ? summary
      : `${summary.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;

  return pageMetadata({
    title: `${map.name} (${game.shortName})`,
    description,
    alternates: { canonical: `/maps/${map.slug}` },
  }, map.game);
}

export default async function MapPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentMap />;
  const map = await loadMap(slug);
  if (!map) notFound();

  const related = (await listMaps({ game: map.game }))
    .filter((entry) => entry.slug !== map.slug)
    .slice(0, RELATED_MAP_LIMIT);

  return <>
    <StructuredData subject={{type:"DefinedTerm",name:map.name,path:"/maps/"+map.slug,description:map.description}}/>
    <MapView map={map} related={related} />
  </>;
}
