import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { CurrentPlayers } from "@/components/runtime/current-players";
import { directoryData } from "@/lib/player-directory";
import type { Metadata } from "next";
import { PlayerDirectory } from "@/components/players/player-directory";
import { listPlayers } from "@/db/players-repository";
import { listTournaments } from "@/db/repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Players",
  description:
    "Find players across Age of Empires II, StarCraft II, Counter-Strike 2, Dota 2 and VALORANT. Search by alias, team or country and compare AoE2 tournament records.",
  alternates: {
    canonical: "/players",
  },
});

async function PlayersPage() {
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentPlayers />;
  const [players, tournaments] = await Promise.all([listPlayers(), listTournaments()]);
  return <PlayerDirectory {...directoryData(players, tournaments)} />;
}

export default withPageSchema(PlayersPage, metadata, "CollectionPage");
