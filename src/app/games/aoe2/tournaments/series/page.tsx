import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { HUB } from "@/lib/aoe2/calendar";
import { seriesIndex, tournamentSeries } from "@/lib/aoe2/tournament-series";
import { seriesSummary } from "@/lib/aoe2/editions.server";
import { PageHead } from "@/components/aoe2/elements";
import { SeriesDirectory } from "@/components/aoe2/series-directory";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 tournament series · Editions and champions",
  description:
    "Browse Age of Empires II tournament histories. Find editions, qualifying events, past winners and individual matches.",
  alternates: { canonical: seriesIndex },
});

function TournamentSeriesIndex() {
  return (
    <>
      <PageHead back={[HUB + "/tournaments", "Tournaments"]} title="Tournament series">
        Browse main events, qualifying rounds and past champions. Follow a series to see results across
        editions.
      </PageHead>
      <SeriesDirectory rows={tournamentSeries.map(seriesSummary)} />
    </>
  );
}

export default withPageSchema(TournamentSeriesIndex, metadata, "CollectionPage");
