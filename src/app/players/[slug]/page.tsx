import { playerSubject } from "@/lib/structured";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata, siteDescription } from "@/lib/social";
import { CurrentPlayer } from "@/components/runtime/current-player";
import { PlayerView } from "@/components/runtime/player-view";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GAMES } from "@/lib/games";
import {
  getPlayerBySlug,
  getPlayerTournamentHistory,
  listPlayers,
} from "@/db/players-repository";
export const dynamic = "force-dynamic";

const DESCRIPTION_MAX_LENGTH = 220;

const loadPlayer = cache(async (slug: string) => getPlayerBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  if (process.env.OPENBRACKET_RENDER_SHELL) return pageMetadata({ title: "Player", description:siteDescription, alternates: { canonical: "/players/ob-template" } });
  const { slug } = await params;
  const player = await loadPlayer(slug);
  if (!player) {
    return { title: "Player not found" };
  }
  const game = GAMES[player.game];
  const summary = `${player.name}${player.fullName ? ` (${player.fullName})` : ""} — ${game.name} player from ${player.countryName}${player.team ? ` for ${player.team}` : ""}. ${player.bio}`;
  const description =
    summary.length <= DESCRIPTION_MAX_LENGTH
      ? summary
      : `${summary.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;

  return pageMetadata({
    title: `${player.name} (${game.shortName})`,
    description,
    alternates: { canonical: `/players/${player.slug}` },
  }, player.game);
}

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (process.env.OPENBRACKET_RENDER_SHELL) return <CurrentPlayer />;
  const player = await loadPlayer(slug);
  if (!player) notFound();

  const [history, allPlayers] = await Promise.all([
    getPlayerTournamentHistory(player),
    listPlayers(),
  ]);
  return <>
    <StructuredData subject={playerSubject(player)}/>
    <PlayerView player={player} history={history} allPlayers={allPlayers} />
  </>;
}
