import { civNames } from "../series-details";
import type { TournamentInput } from "../types";

// Labels double as the public values in JSON and version comparisons.
export const ruleModes = ["Random Map", "Empire Wars", "Death Match", "Regicide"] as const;
export const ruleSpeeds = ["Normal", "Fast", "Slow", "Casual"] as const;
export const ruleVictory = ["Conquest", "Standard"] as const;
export const transfers = ["See event rules", "Allowed", "Imperial Age only", "Not allowed"] as const;
export const mapChoices = ["See event rules", "Pool order", "Draft"] as const;
export const civChoices = ["See event rules", "Free choice", "No repeats per player", "Draft"] as const;
export type MatchRules = {
  mode: (typeof ruleModes)[number];
  speed: (typeof ruleSpeeds)[number];
  population: number;
  victory: (typeof ruleVictory)[number];
  delay: number;
  hidden: boolean;
  transfers: (typeof transfers)[number];
  games: number;
  maps: (typeof mapChoices)[number];
  opener?: string;
  mapBans: number;
  civilizations: (typeof civChoices)[number];
  civBans: number;
  first: "A" | "B";
};
export const initialRules: MatchRules = {
  mode: "Random Map",
  speed: "Normal",
  population: 200,
  victory: "Conquest",
  delay: 2,
  hidden: true,
  transfers: "See event rules",
  games: 3,
  maps: "See event rules",
  mapBans: 0,
  civilizations: "See event rules",
  civBans: 0,
  first: "A",
};
export const boardPath = "/games/aoe2/draft";
export const handbook = "https://www.ageofempires.com/news/tournament_handbook_ageiide/";
export const hasPicks = (r: MatchRules) => r.maps === "Draft" || r.civilizations === "Draft";
export const eventBoard = (event: string, match?: string) =>
  boardPath + "?" + new URLSearchParams({ event, ...(match && { match }) });
type Context = Pick<TournamentInput, "game" | "mapPool" | "bracket" | "teamSize"> & {
  matchRules?: MatchRules | null;
};

export function longestSeries(t: Pick<Context, "bracket">, defaultGames: number) {
  return t.bracket.reduce(
    (largest, r) => r.matches.reduce((n, m) => Math.max(n, m.bestOf), largest),
    defaultGames,
  );
}
export function rulesProblem(t: Context): string | undefined {
  const r = t.matchRules;
  if (!r) return;
  if (t.game !== "aoe2") return "Only AoE2 events can use these lobby settings.";
  const team = t.teamSize ?? 1;
  if (team > 4) return "Choose at most four players per side for an AoE2 lobby.";
  const count = longestSeries(t, r.games);
  if (r.maps !== "Draft" && (r.mapBans || r.opener)) return "Choose a map draft to use bans or a fixed opener.";
  if (r.civilizations !== "Draft" && r.civBans) return "Choose a civilization draft to use bans.";
  if (r.maps !== "See event rules") {
    const pool = t.mapPool.map((m) => m.name.trim());
    if (
      pool.some((m) => !m) ||
      new Set(pool.map((m) => m.normalize("NFKC").toLowerCase())).size !== pool.length
    )
      return "Every map in a series needs a different, non-empty name.";
    if (r.opener && !pool.includes(r.opener)) return "Choose the opening map from the current pool.";
    if (r.opener && count === 1 && r.mapBans)
      return "Remove the map bans for a one-game series with a fixed map.";
    const needed = count + 2 * r.mapBans;
    if (needed > pool.length)
      return (
        "Use at least " +
        needed +
        " maps for " +
        count +
        " " +
        (count === 1 ? "game" : "games") +
        (r.mapBans ? " and " + r.mapBans * 2 + " bans" : "") +
        ". The pool has " +
        pool.length +
        "."
      );
  }
  if (r.civilizations === "Draft" && 2 * (count * team + r.civBans) > civNames.length)
    return (
      "This draft needs " +
      2 * (count * team + r.civBans) +
      " civilizations. Only " +
      civNames.length +
      " are available. Reduce the bans, series length or team size."
    );
}
export function lobbyRows(r: MatchRules, team = 1): [string, string][] {
  const rows: [string, string][] = [
    ["Game mode", r.mode],
    ["Players", team + "v" + team],
    ["Game speed", r.speed],
    ["Population", String(r.population)],
    ["Victory", r.victory],
    ["Hide civilizations", r.hidden ? "On" : "Off"],
    ["Spectator delay", r.delay ? r.delay + (r.delay === 1 ? " minute" : " minutes") : "Off"],
  ];
  if (team > 1) rows.push(["Resource transfers", r.transfers]);
  return rows;
}
const bans = (n: number) => (n ? n + " " + (n === 1 ? "ban" : "bans") + " per side. " : "");
export function guideSteps(r: MatchRules, team = 1) {
  const rows: string[] = [];
  if (hasPicks(r)) {
    const role = r.first === "A" ? "top" : "bottom";
    const other = r.first === "A" ? "B" : "A";
    rows.push(
      "Side A is listed first in the draw. Side " +
        r.first +
        " (" +
        role +
        ") picks first." +
        (r.mapBans || r.civBans ? " Alternate bans, starting with side " + other + "." : ""),
    );
  }
  if (r.maps === "Draft")
    rows.push(
      (r.opener ? "Start on " + r.opener + ". " : "") +
        bans(r.mapBans) +
        "Alternate map picks in game order. A map can only be used once.",
    );
  if (r.maps === "Pool order") rows.push("Play maps in the published pool order, starting with the first map.");
  if (r.civilizations === "Draft")
    rows.push(
      bans(r.civBans) +
        "Take turns drafting civilizations in " +
        (r.first === "A" ? "A, B, B, A" : "B, A, A, B") +
        " order. Pick " +
        team +
        " per side for each possible game. " +
        "Each side can use its picks in any order, once per civilization.",
    );
  if (r.civilizations === "No repeats per player")
    rows.push("Each player can use a civilization only once in the series.");
  if (r.civilizations === "Free choice") rows.push("Players can choose any civilization, including repeats.");
  return rows;
}
export function brief(
  t: Pick<
    TournamentInput,
    "name" | "teamSize" | "matchRules" | "mapPool" | "links" | "gameVersion" | "specialRules"
  >,
  url?: string,
) {
  const r = t.matchRules;
  return [
    t.name,
    t.gameVersion && "Build · " + t.gameVersion,
    ...(r ? [...lobbyRows(r, t.teamSize).map(([k, v]) => k + " · " + v), ...guideSteps(r, t.teamSize)] : []),
    t.mapPool.length && "Maps · " + t.mapPool.map((m) => m.name).join(", "),
    ...t.mapPool
      .filter((m) => m.mode || m.note)
      .map((m) => [m.name, m.mode, m.note].filter(Boolean).join(" · ")),
    ...t.specialRules,
    t.links.rulebookUrl,
    url,
  ]
    .filter(Boolean)
    .join("\n");
}
