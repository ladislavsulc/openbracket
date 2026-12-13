import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { Award } from "lucide-react";
import { PageHead } from "@/components/aoe2/elements";
import { RankedStats } from "@/components/aoe2/ranked-stats";
import { HUB, number } from "@/lib/aoe2/calendar";
import { rankedSource } from "@/lib/aoe2/ladder";
import { stats, statsDates, statsPath } from "@/lib/aoe2/stats";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 DE ranked statistics · Civilizations, matchups and maps",
  description:
    "Compare civilization win rates and usage in public ranked 1v1 Random Map games. Filter by map, average rating and time period.",
  alternates: { canonical: statsPath },
});

function StatsPage() {
  const dropped = stats.samples.reduce((a, x) => a + x.incomplete + x.short + x.outside, 0);
  return (
    <>
      <PageHead
        title="Ranked statistics"
        actions={
          <span className="hidden sm:inline-flex">
            <a className="control" href={HUB + "/ladder"}>
              <Award size={16} aria-hidden /> Ranked ladders
            </a>
          </span>
        }
      >
        Random Map · 1v1 · {number(stats.games)} qualifying games
        <span className="hidden sm:inline"> · {statsDates()}</span>
        <details className="mt-1 text-[13px] leading-5">
          <summary className="w-fit py-1 text-amber hover:underline">How we count games</summary>
          <div className="mt-1 max-w-2xl space-y-2 border-l border-line pl-4">
            <p>
              These are public 1v1 Random Map ladder games from the daily{" "}
              <a className="underline" target="_blank" rel="noreferrer" href={rankedSource}>
                AoE II Companion files ↗
              </a>
              . Tournament, team, console and other game modes have separate records.
            </p>
            <p>
              We use the finish date in UTC and the average of both player ratings. {number(dropped)} games were
              excluded for incomplete results, inconsistent dates or a duration under two real minutes.
            </p>
            <p>
              Usage counts both civilization slots, including mirrors and random assignments. Games, wins and
              losses for each civilization exclude mirrors. In a matchup, share means how often the chosen
              civilization faced that opponent.
            </p>
            <p>
              Win rates describe this sample. Results also depend on player skill, map selection and strategy.
              When sorting by win rate, samples below 100 games appear last. We hide rates calculated from fewer
              than 10 games.
            </p>
          </div>
        </details>
      </PageHead>
      <RankedStats />
    </>
  );
}

export default withPageSchema(StatsPage, metadata, "CollectionPage");
