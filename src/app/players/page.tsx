import type { Metadata } from "next";
import { PlayerDirectory } from "@/components/players/player-directory";
import { listPlayers } from "@/db/players-repository";
import { listTournaments } from "@/db/repository";
import { normalizeCountryCode } from "@/lib/countries";
import { isGameSlug } from "@/lib/games";
import type { Participant, PlayerRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Players",
  description:
    "Search the open esports player directory across Age of Empires II, StarCraft II, Counter-Strike 2, Dota 2, and VALORANT. Every profile has a public JSON and Markdown endpoint.",
  alternates: {
    canonical: "/players",
  },
};

function profileSlugOf(url: string | undefined): string | null {
  return url?.match(/\/players\/([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? null;
}

function isPlayerEntrant(
  player: PlayerRecord,
  entrant: Pick<Participant, "id" | "name" | "profileUrl">
): boolean {
  const name = entrant.name.trim().toLowerCase();
  return (
    entrant.id === player.slug ||
    profileSlugOf(entrant.profileUrl) === player.slug ||
    name === player.name.trim().toLowerCase() ||
    (player.fullName !== undefined && name === player.fullName.toLowerCase())
  );
}

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function PlayersPage({
  searchParams,
}: {
  searchParams: Promise<{
    game?: string | string[];
    region?: string | string[];
    country?: string | string[];
    q?: string | string[];
  }>;
}) {
  const [players, tournaments] = await Promise.all([
    listPlayers(),
    listTournaments(),
  ]);
  const params = await searchParams;

  const gameParam = firstParam(params.game);
  const regionParam = firstParam(params.region)?.trim();
  const countryParam = normalizeCountryCode(firstParam(params.country));
  const queryParam = firstParam(params.q)?.trim();

  const entries = players.map((player) => {
    let activeTournamentCount = 0;
    let tournamentCount = 0;
    for (const tournament of tournaments) {
      if (!tournament.participants.some((p) => isPlayerEntrant(player, p))) {
        continue;
      }
      tournamentCount += 1;
      if (tournament.status === "live" || tournament.status === "upcoming") {
        activeTournamentCount += 1;
      }
    }
    return { player, activeTournamentCount, tournamentCount };
  });

  const region = regionParam
    ? players.find(
        (player) => player.region.toLowerCase() === regionParam.toLowerCase()
      )?.region
    : undefined;
  const country = countryParam
    ? players.some((player) => player.country === countryParam)
      ? countryParam
      : undefined
    : undefined;

  return (
    <PlayerDirectory
      players={entries}
      initialGame={gameParam && isGameSlug(gameParam) ? gameParam : undefined}
      initialRegion={region}
      initialCountry={country}
      initialQuery={queryParam || undefined}
    />
  );
}
