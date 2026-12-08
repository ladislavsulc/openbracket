import type { Metadata } from "next";
import { TournamentExplorer } from "@/components/home/tournament-explorer";
import { listTournaments } from "@/db/repository";
import { isGameSlug } from "@/lib/games";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { calculateTier } from "@/lib/rules/tier-calculator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
  openGraph: {
    url: "https://openbrackets.org",
  },
};

interface HomePageProps {
  searchParams: Promise<{ game?: string; view?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ game, view }, tournaments] = await Promise.all([
    searchParams,
    listTournaments(),
  ]);

  const items = tournaments.map((tournament) => {
    const tier = calculateTier(tournament);
    const visibility = evaluateHomepageVisibility({
      game: tournament.game,
      tier: tier.tier,
      startDate: tournament.startDate,
      endDate: tournament.endDate,
      status: tournament.status,
    });
    return { tournament, tier, visibility };
  });

  return (
    <TournamentExplorer
      items={items}
      initialGame={game && isGameSlug(game) ? game : undefined}
      initialView={view === "table" ? "table" : view === "cards" ? "cards" : undefined}
    />
  );
}
