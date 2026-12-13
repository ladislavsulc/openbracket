import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { MAP_CATALOG } from "@/lib/maps";
import { HUB } from "@/lib/aoe2/calendar";
import { PageHead } from "@/components/aoe2/elements";
import { MapIndex } from "@/components/aoe2/map-index";

export const metadata: Metadata = pageMetadata({
  description:
    "Find ranked and tournament maps, compare recent activity, read map notes and prepare a shareable AoE2 DE map pool.",
  title: "Age of Empires II DE maps",
  alternates: { canonical: HUB + "/maps" },
});
function GameMaps() {
  const maps = MAP_CATALOG.filter((m) => m.game === "aoe2").sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <>
      <PageHead
        title="Maps"
        actions={
          <a className="control" href="/maps?game=aoe2">
            Tournament appearances →
          </a>
        }
      >
        Pick maps for a tournament, share your pool or start a draft. Layouts are illustrative. Real World
        previews mark the region.
      </PageHead>
      <MapIndex maps={maps} />
    </>
  );
}

export default withPageSchema(GameMaps, metadata, "CollectionPage");
