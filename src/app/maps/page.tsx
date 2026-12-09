import type { Metadata } from "next";
import { MapDirectory } from "@/components/maps/map-directory";
import { listMaps } from "@/db/maps-repository";
import { isGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maps",
  description:
    "Browse the open esports map directory across Age of Empires II, Counter-Strike 2, VALORANT, and Dota 2 with the tournaments that feature each map. Every map has a public JSON and Markdown endpoint.",
  alternates: {
    canonical: "/maps",
  },
};

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function MapsPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string | string[]; q?: string | string[] }>;
}) {
  const params = await searchParams;
  const gameParam = firstParam(params.game);
  const queryParam = firstParam(params.q)?.trim();

  const maps = await listMaps();

  return (
    <MapDirectory
      maps={maps}
      initialGame={gameParam && isGameSlug(gameParam) ? gameParam : undefined}
      initialQuery={queryParam || undefined}
    />
  );
}
