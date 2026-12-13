import type { LadderRow } from "./ladder";
import registry from "@/content/aoe2/account-links.json";
import linked from "@/content/aoe2/linked-ladders.json";

export const accountReference =
  "https://github.com/SiegeEngineers/aoc-reference-data/blob/" + registry.revision + "/data/players.yaml";
export const accountCheck = registry.checked;
export const accountDate = linked.date;
export const accountSource = (line: number) => accountReference + "#L" + line;
export const activeAccounts = linked.rows.filter((row) => row.state === "active" && row.boards?.length);
export const changedAccounts = linked.rows.filter((row) => row.state === "review");
export const accountsByElo = new Map(activeAccounts.map((row) => [row.id, row]));
export const accountsByProfile = new Map(activeAccounts.map((row) => [row.profile, row]));

// Keep a reviewed pair reserved even while an account has dropped off the
// ladder or its public handle has changed. Only an explicit re-review may
// assign it to someone else. Never infer identity from display names.
const eloToRanked = new Map(linked.rows.map((row) => [row.id, row.profile]));
const rankedToElo = new Map(linked.rows.map((row) => [row.profile, row.id]));
export function accountConflict(elo: number | undefined, profile: number | undefined) {
  if (!profile) return false;
  const owner = rankedToElo.get(profile);
  if (owner && owner !== elo) return true;
  return !!elo && eloToRanked.has(elo) && eloToRanked.get(elo) !== profile;
}

// Project only reviewed rows for the selected mode. This filter needs no
// full-board download, and the rank stays the actual worldwide position.
export function linkedBoard(mode: string) {
  return activeAccounts
    .flatMap((account) => {
      const row = account.boards?.find((item) => item.mode === mode);
      if (!row || !account.name || !account.country) return [];
      return [
        [
          row.rank,
          account.profile,
          account.name,
          account.country,
          row.rating,
          row.peak,
          row.wins,
          row.losses,
          row.streak,
          row.last,
        ] as LadderRow,
      ];
    })
    .sort((a, b) => a[0] - b[0]);
}
