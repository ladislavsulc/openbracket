"use client";

import { Opening, useCurrentPage } from "./current-page";
import { PlayerView } from "./player-view";

export function CurrentPlayer() {
  const data = useCurrentPage("player");
  return data ? <PlayerView {...data.props} /> : <Opening label="player" />;
}
