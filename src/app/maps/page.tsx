import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { CurrentMaps } from "@/components/runtime/current-maps";
import type { Metadata } from "next";
import { MapDirectory } from "@/components/maps/map-directory";
import { listMaps } from "@/db/maps-repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Maps",
  description:
    "Browse the open esports map directory across Age of Empires II, Counter-Strike 2, VALORANT, and Dota 2 with the tournaments that feature each map. Every map has a public JSON and Markdown endpoint.",
  alternates: {
    canonical: "/maps",
  },
});

async function MapsPage() {
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentMaps />;
  return <MapDirectory maps={await listMaps()} />;
}

export default withPageSchema(MapsPage, metadata, "CollectionPage");
