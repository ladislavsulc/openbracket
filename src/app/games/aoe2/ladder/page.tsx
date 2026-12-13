import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { HUB, number } from "@/lib/aoe2/calendar";
import { boards, ladderProfiles } from "@/lib/aoe2/ladder";
import { PageHead } from "@/components/aoe2/elements";
import { LadderDirectory } from "@/components/aoe2/ladder-directory";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 DE ranked matchmaking ladders",
  description:
    "Search ranked Age of Empires II accounts by handle, game mode or profile ID. Check ratings, streaks and win rates for 1v1 and team games.",
  alternates: { canonical: HUB + "/ladder" },
});

function LadderPage() {
  return (
    <>
      <PageHead
        title="Ranked ladders"
        actions={
          <a className="control" href={HUB + "/players"}>
            <Trophy size={16} /> Tournament Elo
          </a>
        }
      >
        {number(ladderProfiles)} distinct accounts across {boards.length} matchmaking ladders. Select a player
        to check their other rankings.{" "}
        <a className="text-amber underline underline-offset-4" href={HUB + "/stats"}>
          Civilization and map stats
        </a>{" "}
        ·{" "}
        <a className="text-amber underline underline-offset-4" href={HUB + "/countries?sort=profiles"}>
          Accounts by country
        </a>
      </PageHead>
      <LadderDirectory />
      <p className="mt-7 max-w-3xl text-sm leading-6 text-pewter">
        These ladders use active ranks from the dated AoE II Companion download. Activity filters count back
        from that date. Players can have several accounts or share a handle. Use the DE profile ID to tell them
        apart.{" "}
        <a
          className="text-amber underline underline-offset-4"
          href="https://www.ageofempires.com/stats/ageiide/"
          rel="noreferrer"
          target="_blank"
        >
          Official rankings ↗
        </a>
      </p>
    </>
  );
}

export default withPageSchema(LadderPage, metadata, "CollectionPage");
