import { PageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { CurrentGame } from "@/components/runtime/current-game";
import { GameView } from "@/components/runtime/game-view";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listTournaments } from "@/db/repository";
import { GAMES, isGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

interface GameHubPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: GameHubPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isGameSlug(slug)) {
    return { title: "Game not found" };
  }
  const config = GAMES[slug];
  return pageMetadata({
    title: `${config.name} Tournaments`,
    description: `${config.description} Tier benchmarks, homepage lead-time windows, and every ${config.name} tournament on OpenBracket.`,
    alternates: {
      canonical: `/games/${slug}`,
    },
  });
}

export default async function GameHubPage({ params }: GameHubPageProps) {
  const { slug } = await params;
  if (!isGameSlug(slug)) {
    notFound();
  }

  return (
    <>
      <PageSchema metadata={await generateMetadata({ params })} type="CollectionPage"
        entity={{ "@type": "VideoGame", name: GAMES[slug].name }} />
      {process.env.OPENBRACKET_RENDER_SHELL
        ? <CurrentGame />
        : <GameView slug={slug} tournaments={await listTournaments({ game: slug })} />}
    </>
  );
}
