import { individuals } from "./lineups";
import { playerKey, rankedId } from "./aoe2/identity";
import { asNative } from "./aoe2/calendar";
import type { Participant, PlayerRecord, TournamentRecord } from "./types";

function profileSlugOf(url: string | undefined): string | null {
  return url?.match(/\/players\/([a-z0-9-]+)/i)?.[1]?.toLowerCase() ?? null;
}

function isPlayerEntrant(
  player: PlayerRecord,
  entrant: Pick<Participant, "id" | "name" | "profileUrl" | "eventOnly">,
): boolean {
  if (entrant.eventOnly || rankedId(entrant.profileUrl)) return false;
  const name = playerKey(entrant.name, player.game);
  return (
    entrant.id === player.slug ||
    profileSlugOf(entrant.profileUrl) === player.slug ||
    name === playerKey(player.name, player.game) ||
    (player.fullName !== undefined && name === player.fullName.toLowerCase())
  );
}

export function directoryData(players: PlayerRecord[], tournaments: TournamentRecord[]) {
  const local = tournaments.filter((t) => t.game === "aoe2").map(asNative);

  const rosters = tournaments.map((t) => ({ tournament: t, people: individuals(t) }));
  const entries = players.map((player) => {
    let activeTournamentCount = 0;
    let tournamentCount = 0;
    for (const { tournament, people } of rosters) {
      if (tournament.game !== player.game) continue;
      if (!people.some((p) => isPlayerEntrant(player, p))) {
        continue;
      }
      tournamentCount += 1;
      if (tournament.status === "live" || tournament.status === "upcoming") {
        activeTournamentCount += 1;
      }
    }
    return { player, activeTournamentCount, tournamentCount };
  });

  return { players: entries, local };
}
