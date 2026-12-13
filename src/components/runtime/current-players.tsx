"use client";

import { Opening, useCurrentPage } from "./current-page";
import { PlayerDirectory } from "@/components/players/player-directory";

export function CurrentPlayers() {
  const data = useCurrentPage("players");
  return data ? <PlayerDirectory {...data.props} /> : <Opening label="players" />;
}
