import type { GameSlug, Tier } from "./types";

export interface GameConfig {
  slug: GameSlug;
  name: string;
  shortName: string;
  genre: string;
  accent: string;
  accentSoft: string;
  description: string;
  /**
   * Published, transparent USD prize pool benchmarks used by the deterministic
   * tier calculator to normalize each game's competitive economy fairly.
   */
  prizeBenchmarksUsd: {
    S: number;
    A: number;
    B: number;
    C: number;
  };
  /**
   * Default homepage visibility lead-time window in days before start date.
   * Documented publicly on /rules and returned by the API.
   */
  homepageWindowDays: Record<Tier, number>;
  officialSite: string;
  statsProviders: { label: string; url: string }[];
}

export const GAMES: Record<GameSlug, GameConfig> = {
  aoe2: {
    slug: "aoe2",
    name: "Age of Empires II: DE",
    shortName: "AoE2",
    genre: "Real-Time Strategy",
    accent: "#c8a45d",
    accentSoft: "rgba(200, 164, 93, 0.16)",
    description:
      "Classic 1v1 and team-game RTS with thriving community-funded invitationals, custom RMS maps, and global leagues.",
    prizeBenchmarksUsd: { S: 30000, A: 4000, B: 1000, C: 250 },
    homepageWindowDays: { S: 90, A: 45, B: 21, C: 14, Community: 7 },
    officialSite: "https://www.ageofempires.com/games/aoeiide/",
    statsProviders: [
      { label: "AoE2 Insights", url: "https://www.aoe2insights.com/" },
      { label: "AoE2 Companion", url: "https://www.aoe2companion.com/" },
    ],
  },
  sc2: {
    slug: "sc2",
    name: "StarCraft II",
    shortName: "SC2",
    genre: "Real-Time Strategy",
    accent: "#67a9f5",
    accentSoft: "rgba(103, 169, 245, 0.13)",
    description:
      "High-speed competitive sci-fi RTS powered by global circuit majors, regional qualifiers, and community cups.",
    prizeBenchmarksUsd: { S: 100000, A: 15000, B: 3000, C: 500 },
    homepageWindowDays: { S: 90, A: 45, B: 21, C: 14, Community: 7 },
    officialSite: "https://starcraft2.blizzard.com/",
    statsProviders: [
      { label: "Aligulac", url: "https://aligulac.com/" },
    ],
  },
  cs2: {
    slug: "cs2",
    name: "Counter-Strike 2",
    shortName: "CS2",
    genre: "Tactical FPS",
    accent: "#e89c31",
    accentSoft: "rgba(232, 156, 49, 0.16)",
    description:
      "5v5 tactical shooter anchored by international arena majors, regional circuits, and open qualifier brackets.",
    prizeBenchmarksUsd: { S: 250000, A: 40000, B: 10000, C: 2000 },
    homepageWindowDays: { S: 90, A: 45, B: 21, C: 14, Community: 7 },
    officialSite: "https://www.counter-strike.net/",
    statsProviders: [
      { label: "HLTV Rankings", url: "https://www.hltv.org/ranking/teams" },
    ],
  },
  dota2: {
    slug: "dota2",
    name: "Dota 2",
    shortName: "Dota 2",
    genre: "MOBA",
    accent: "#f27468",
    accentSoft: "rgba(242, 116, 104, 0.12)",
    description:
      "5v5 strategic MOBA featuring massive international LAN brackets, regional leagues, and community tournaments.",
    prizeBenchmarksUsd: { S: 250000, A: 40000, B: 10000, C: 2000 },
    homepageWindowDays: { S: 90, A: 45, B: 21, C: 14, Community: 7 },
    officialSite: "https://www.dota2.com/",
    statsProviders: [
      { label: "OpenDota", url: "https://www.opendota.com/" },
      { label: "Dotabuff", url: "https://www.dotabuff.com/" },
    ],
  },
  valorant: {
    slug: "valorant",
    name: "VALORANT",
    shortName: "VAL",
    genre: "Tactical FPS",
    accent: "#ff6b78",
    accentSoft: "rgba(255, 107, 120, 0.12)",
    description:
      "Agent-based tactical shooter spanning international Masters LANs, Challengers circuits, and off-season invitationals.",
    prizeBenchmarksUsd: { S: 200000, A: 30000, B: 7500, C: 1500 },
    homepageWindowDays: { S: 90, A: 45, B: 21, C: 14, Community: 7 },
    officialSite: "https://playvalorant.com/",
    statsProviders: [
      { label: "VLR.gg", url: "https://www.vlr.gg/" },
    ],
  },
};

export const GAME_LIST: GameConfig[] = Object.values(GAMES);

export function isGameSlug(value: string): value is GameSlug {
  return Object.hasOwn(GAMES, value);
}
