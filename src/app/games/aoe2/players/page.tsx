import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ArrowLeftRight, ListOrdered, UserPlus } from "lucide-react";
import { asOf, players, ranked } from "@/lib/aoe2/catalog";
import { HUB, number } from "@/lib/aoe2/calendar";
import { PageHead } from "@/components/aoe2/elements";
import { PlayerIndex } from "@/components/aoe2/player-index";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 players and tournament Elo",
  description:
    "Search the Age of Empires II 1v1 tournament archive by handle or team. Find Elo, peak rating and tournament appearances.",
  alternates: { canonical: HUB + "/players" },
});

function Players() {
  return (
    <>
      <PageHead
        title="Players & rankings"
        actions={
          <div className="flex flex-wrap gap-2">
            <a className="control" href={HUB + "/ladder"}>
              <ListOrdered size={16} /> Ranked ladders
            </a>
            <a href={HUB + "/players/compare"} className="control">
              <ArrowLeftRight size={16} /> Compare players
            </a>
            <a href="/studio/players/new" className="control primary">
              <UserPlus size={16} /> Add player
            </a>
          </div>
        }
      >
        {number(ranked.length)} ranked players in the 1v1 tournament standings. Unranked players keep their last
        recorded rating.{" "}
        <a className="text-amber underline underline-offset-4" href={HUB + "/countries"}>
          Players by country →
        </a>
      </PageHead>
      <PlayerIndex initial={players.slice(0, 25)} count={players.length} asOf={asOf} />
      <p className="mt-7 text-sm leading-6 text-pewter">
        Looking for ranked matchmaking? Visit the{" "}
        <a
          className="text-amber underline underline-offset-4"
          href="https://www.ageofempires.com/stats/ageiide/"
        >
          official DE ladder
        </a>
        .
      </p>
    </>
  );
}

export default withPageSchema(Players, metadata, "CollectionPage");
