import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ranked } from "@/lib/aoe2/catalog";
import { HUB } from "@/lib/aoe2/calendar";
import { PageHead } from "@/components/aoe2/elements";
import { PlayerComparison } from "@/components/aoe2/compare-players";

export const metadata: Metadata = pageMetadata({
  description:
    "Compare AoE2 tournament ratings, career results and head-to-head series. Find shared tournaments and deciding games.",
  title: "Compare Age of Empires II players",
  alternates: { canonical: HUB + "/players/compare" },
});

function ComparePlayers() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead back={[HUB + "/players", "Players & rankings"]} title="Compare players">
        Pick two players to see tournament ratings, scored meetings and shared events. Copy the page URL to
        share this comparison.
      </PageHead>
      <PlayerComparison initial={ranked.slice(0, 8)} />
    </div>
  );
}

export default withPageSchema(ComparePlayers, metadata, "WebPage");
