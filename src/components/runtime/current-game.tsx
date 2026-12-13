"use client";

import { Opening, useCurrentPage } from "./current-page";
import { GameView } from "./game-view";

export function CurrentGame() {
  const data = useCurrentPage("game");
  return data ? <GameView {...data.props} /> : <Opening label="game" />;
}
