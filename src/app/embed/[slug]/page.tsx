import { CurrentEmbed } from "@/components/runtime/current-embed";
import { EmbedView } from "@/components/runtime/embed-view";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listPlayers } from "@/db/players-repository";
import { getTournamentBySlug } from "@/db/repository";
import { enrichTournamentEntrants } from "@/lib/tournament-enrichment";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (process.env.OPENBRACKET_RENDER_SHELL) return { title: "Tournament", alternates: { canonical: "/tournaments/ob-template" }, robots: { index: false, follow:true } };
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) {
    return {
      title: "Bracket not found",
      robots: { index: false, follow: true },
    };
  }
  return {
    title: `${tournament.name} bracket`,
    description: `${tournament.name} live bracket powered by OpenBracket.`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/tournaments/${slug}` },
  };
}

export default async function EmbedBracketPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ theme?: string; hideHeader?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentEmbed />;
  const rawTournament = await getTournamentBySlug(slug);
  if (!rawTournament) notFound();

  const players = await listPlayers({ game: rawTournament.game });
  const tournament = enrichTournamentEntrants(rawTournament, players);

  return <EmbedView tournament={tournament} query={query} />;
}
