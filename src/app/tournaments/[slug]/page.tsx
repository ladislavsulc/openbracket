import { tournamentSubject } from "@/lib/structured";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata, siteDescription } from "@/lib/social";
import { CurrentTournament } from "@/components/runtime/current-tournament";
import { TournamentView } from "@/components/runtime/tournament-view";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listPlayers } from "@/db/players-repository";
import { getTournamentBySlug, listRevisions } from "@/db/repository";
import { byEvent } from "@/lib/aoe2/catalog";
import { linkedEventId } from "@/lib/aoe2/calendar";
import { enrichTournamentEntrants } from "@/lib/tournament-enrichment";

export const dynamic = "force-dynamic";

const loadTournament = cache(async (slug: string) => getTournamentBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (process.env.OPENBRACKET_RENDER_SHELL) return pageMetadata({ title: "Tournament", description:siteDescription, alternates: { canonical: "/tournaments/ob-template" } });
  const { slug } = await params;
  const tournament = await loadTournament(slug);
  if (!tournament) {
    return { title: "Tournament not found" };
  }
  return pageMetadata({
    title: tournament.name,
    description: tournament.summary,
    alternates: {
      canonical: `/tournaments/${slug}`,
    },
  }, tournament.game);
}

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentTournament />;
  const rawTournament = await loadTournament(slug);
  if (!rawTournament) notFound();

  const [revisions, players] = await Promise.all([
    listRevisions(slug),
    listPlayers({ game: rawTournament.game }),
  ]);
  const tournament = enrichTournamentEntrants(rawTournament, players);
  const coverage = tournament.game === "aoe2" ? byEvent.get(linkedEventId(tournament) ?? 0) : undefined;
  return <>
    <StructuredData subject={tournamentSubject(tournament)}/>
    <TournamentView tournament={tournament} revisions={revisions} coverage={coverage} />
  </>;
}
