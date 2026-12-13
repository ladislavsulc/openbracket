import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { HUB } from "@/lib/aoe2/calendar";
import { asOf, events, players } from "@/lib/aoe2/catalog";
import { getArchive } from "@/lib/aoe2/results.server";
import { matchFeed } from "@/lib/aoe2/timeline";
import { PageHead } from "@/components/aoe2/elements";
import { ResultsIndex } from "@/components/aoe2/results-index";
import { ScoreToggle } from "@/components/aoe2/follow-controls";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 tournament results",
  description:
    "Search Age of Empires II tournament results by player, event, stage and year. Find deciding games, finals and head-to-head records.",
  alternates: { canonical: HUB + "/results" },
});

async function Results() {
  const { archive } = await getArchive();
  const matches = matchFeed(events, players, archive);
  const checked = archive.events
    .reduce((date, sheet) => (sheet.checked > date ? sheet.checked : date), "")
    .slice(0, 10);
  return (
    <>
      <PageHead title="Series results" actions={<ScoreToggle />}>
        Search two players to see their meetings, or open a series for ratings and event details.
      </PageHead>
      <ResultsIndex initial={matches.slice(0, 25)} total={matches.length} checked={checked || asOf} />
      <p className="mt-7 max-w-3xl text-sm leading-6 text-pewter">
        Includes recorded 1v1 results and completed organizer matches. Where the same pair appears in both, the
        archive takes priority. A season label means the match day is unknown.{" "}
        <a className="text-amber underline" href={HUB + "/coverage"}>
          View sources and coverage
        </a>
        .
      </p>
    </>
  );
}

export default withPageSchema(Results, metadata, "CollectionPage");
