import type { Patch } from "./changes";
import type { TournamentInput } from "../types";

export type SuggestedEdit = {
  stamp: string;
  evidence: string;
  summary: string;
  actor: string;
  changes: Patch;
};
export type SuggestionSummary = Omit<SuggestedEdit, "changes"> & { id: string; createdAt: string };
export type SuggestionReview = {
  item: SuggestionSummary & Pick<SuggestedEdit, "changes">;
  current: TournamentInput;
  stamp: string;
};
export const suggestionsPath = (slug: string) => "/api/v1/tournaments/" + slug + "/suggestions";
