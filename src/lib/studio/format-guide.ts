import type { TournamentFormat, TournamentInput } from "@/lib/types";
import { GAMES } from "@/lib/games";
import { byes, buildDraw, defaults, knockout } from "./bracket";

const limits = {
  "single-elimination": [2, 512],
  "round-robin": [2, 16],
  "groups-playoffs": [4, 256],
  "double-elimination": [4, 64],
  "swiss-playoffs": [4, 128],
} as const satisfies Record<TournamentFormat, readonly [number, number]>;

export const guideFormats = Object.keys(limits) as TournamentFormat[];

export function recommendedGroups(n: number) {
  // Target pools of four or five with at least two entrants in each pool.
  return [2, 4, 8, 16].find((g) => n / g <= 5 && n >= g * 2) ?? (n < 4 ? 2 : 16);
}

export const groupPlaces = (smallest: number) => (smallest > 2 ? 2 : 1);
export const swissPlaces = (n: number) => (n > 32 ? 16 : n > 16 ? 8 : n > 4 ? 4 : 2);
export const swissDays = (n: number) => Math.ceil(Math.log2(n));

export interface Estimate {
  format: TournamentFormat;
  path: string;
  matches: number;
  slots: number;
  firstStage: number;
  minutes: number;
}
export function formatEstimate(
  format: TournamentFormat,
  count: number,
  parallel: number,
  duration: number,
): Estimate | string {
  const [min, max] = limits[format];
  if (!Number.isInteger(count) || count < min || count > max)
    return "Choose " + min + " to " + max + " entrants.";
  if (!Number.isInteger(parallel) || parallel < 1 || parallel > 64)
    return "Choose 1 to 64 simultaneous series.";
  if (!Number.isInteger(duration) || duration < 5 || duration > 1440)
    return "Allow 5 to 1,440 minutes per series.";

  const entries = Array.from({ length: count }, (_, i) => ({
    id: "p" + i,
    name: "Entry " + i,
    confirmed: true,
  }));
  const groups = recommendedGroups(count);
  const qualifiers = groupPlaces(Math.floor(count / groups));
  const playoffs =
    format === "groups-playoffs" ? qualifiers * groups : format === "swiss-playoffs" ? swissPlaces(count) : 0;
  // Use real pairing counts. This includes uneven groups and accounts for automatic advances
  // in both halves of a double-elimination bracket. Swiss pairings depend on prior results.
  const playing = (draw: ReturnType<typeof buildDraw>) =>
    draw.map((r) => r.matches.filter((m) => !byes(m)).length);
  const stages =
    format === "swiss-playoffs"
      ? Array<number>(swissDays(count)).fill(Math.floor(count / 2))
      : playing(buildDraw(entries, format, { ...defaults, groups }));
  const rounds = playoffs ? [...stages, ...playing(knockout(entries.slice(0, playoffs)))] : stages;
  const path = {
    "single-elimination": "Win to advance. One loss ends the run.",
    "double-elimination": "Upper and lower brackets. One grand final.",
    "round-robin":
      "Everyone plays " + (count - 1) + (count === 2 ? " opponent." : " opponents.") + " Best record wins.",
    "groups-playoffs": groups + " groups. Top " + qualifiers + " per group enter playoffs.",
    "swiss-playoffs": stages.length + " rounds against similar records. Top " + playoffs + " advance.",
  }[format];
  const matches = rounds.reduce((n, k) => n + k, 0);
  const slots = rounds.reduce((n, k) => n + Math.ceil(k / parallel), 0);
  return { format, path, matches, slots, firstStage: stages.length, minutes: slots * duration };
}

export function draftIntro(data: TournamentInput) {
  const name = data.name.trim();
  if (
    !name ||
    name.length > 140 ||
    data.participantCount < 2 ||
    data.participantCount > 512 ||
    !Number.isInteger(data.participantCount)
  )
    return "";
  const teams = (data.teamSize ?? 1) > 1;
  const field = data.participantCount + (teams ? " teams of " + data.teamSize : " players");
  const format: Record<TournamentFormat, string> = {
    "single-elimination": "a single-elimination bracket",
    "double-elimination": "a double-elimination bracket",
    "round-robin": "a round robin",
    "groups-playoffs": "a group stage followed by knockout playoffs",
    "swiss-playoffs": "a Swiss stage followed by knockout playoffs",
  };
  const host = data.organizers
    .map((o) => o.trim())
    .filter(Boolean)
    .join(" and ");
  const sentence =
    (host && host.length < 280 ? "Hosted by " + host + ", " : "") +
    name +
    " is " +
    (data.isLan ? "a LAN" : "a") +
    " tournament for " +
    GAMES[data.game].name +
    ".";
  return sentence + " The field of " + field + " will compete in " + format[data.format] + ".";
}
