"use client";

import { Opening, useCurrentPage } from "./current-page";
import { TournamentView } from "./tournament-view";

export function CurrentTournament() {
  const data = useCurrentPage("tournament");
  return data ? <TournamentView {...data.props} /> : <Opening label="tournament" />;
}
