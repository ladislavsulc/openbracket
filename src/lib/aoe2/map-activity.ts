import keys from "@/content/aoe2/map-keys.json";
import usage from "@/content/aoe2/lobby-counts.json";
import { stats, teamStats } from "./stats";

const catalog = new Map(Object.entries(keys).map(([id, name]) => [name, id]));
const lobbies: Record<string, number> = usage.lobbyCounts;
export const mapTimestamps = [usage.start, usage.end] as const;
export const lobbyGames = Object.keys(keys).reduce((sum, key) => sum + (lobbies[key] || 0), 0);
export const unmappedKeys = Object.keys(lobbies).filter((id) => !Object.hasOwn(keys, id));
export function mapActivity(name: string) {
  const id = catalog.get(name);
  const family = id?.startsWith("rwm_")
    ? "Real World"
    : id?.startsWith("sm_")
      ? "Special"
      : id?.startsWith("cm_")
        ? "Classic"
        : id
          ? "Random Map"
          : "Custom";
  const solo = stats.mapTotals[stats.mapNames.indexOf(name)] ?? 0;
  const team = teamStats.mapTotals[teamStats.mapNames.indexOf(name)] ?? 0;
  const lobby = id ? (lobbies[id] ?? 0) : 0;
  return { id, family, solo, team, lobby, ranked: solo + team };
}
