import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { Award } from "lucide-react";
import { PageHead } from "@/components/aoe2/elements";
import { RankedStats } from "@/components/aoe2/ranked-stats";
import { HUB, number } from "@/lib/aoe2/calendar";
import { rankedSource } from "@/lib/aoe2/ladder";
import { teamStats, statsDates, teamStatsPath } from "@/lib/aoe2/stats";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 DE team statistics · 2v2, 3v3 and 4v4",
  description:
    "Compare civilization usage, wins and teammate pairs in ranked team games. Filter by size, map, average rating and time period.",
  alternates: { canonical: teamStatsPath },
});

function TeamStatsPage() {
  const dropped = teamStats.samples.reduce((a, x) => a + x.incomplete + x.short + x.outside, 0);
  return (
    <>
      <PageHead
        title="Ranked team stats"
        actions={
          <span className="hidden sm:inline-flex">
            <a className="control" href={HUB + "/ladder?mode=rm_team"}>
              <Award size={16} />
              Team ladder
            </a>
          </span>
        }
      >
        Random Map · {number(teamStats.games)} qualifying games
        <span className="hidden sm:inline"> · {statsDates()}</span>
        <details className="mt-1 text-[13px] leading-5">
          <summary className="w-fit py-1 text-amber hover:underline">How we count teams</summary>
          <div className="mt-1 max-w-2xl space-y-2 border-l border-line pl-4">
            <p>
              These are public Random Map team ladder games from the daily{" "}
              <a className="underline" target="_blank" rel="noreferrer" href={rankedSource}>
                AoE II Companion files ↗
              </a>
              . We count two equal sides of two, three or four players. {number(dropped)} games were excluded
              for missing or inconsistent records, dates outside the sample or durations under two real minutes.
            </p>
            <p>
              We use the finish date in UTC and average the ratings of all players. Every game contributes two
              teams. A civilization or pair counts once per side, even when several teammates chose the same
              civilization. Both sides count in a mirror.
            </p>
            <p>
              Team usage can add to more than 100% because each side can have several civilizations. The rates
              describe the teams in this sample. They can also reflect player skill, map selection and strategy.
            </p>
          </div>
        </details>
      </PageHead>
      <RankedStats teams />
    </>
  );
}

export default withPageSchema(TeamStatsPage, metadata, "CollectionPage");
