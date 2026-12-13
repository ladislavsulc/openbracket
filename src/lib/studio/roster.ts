import { columns } from "./columns";
import { aliasesOf, playerKey } from "@/lib/aoe2/identity";
import type { Competitor } from "@/lib/aoe2/catalog";
import { asMember, lineupProblem, maxLineup } from "../lineups";
import type { Participant, GameSlug, TeamMember } from "../types";
import { asEntrant } from "./draft";

export const profileId = (p: Pick<Participant, "profileUrl">) =>
  Number(p.profileUrl?.match(/^\/games\/aoe2\/players\/(\d+)$/)?.[1]) || undefined;

export function entrantIndex(players: Competitor[]) {
  const index = new Map<string, Competitor | null>();
  for (const p of players) {
    for (const name of [p.name, ...aliasesOf(p)]) {
      const key = playerKey(name, "aoe2");
      // Never resolve an alias that another player also uses.
      if (key) index.set(key, index.has(key) && index.get(key)?.id !== p.id ? null : p);
    }
  }
  return index;
}

export function previewRoster(
  text: string,
  roster: Participant[],
  game: GameSlug,
  index: Map<string, Competitor | null>,
) {
  const keys = new Set(roster.map((p) => playerKey(p.name, game)));
  const ids = new Set(roster.map((p) => p.id));
  const linked = new Set(roster.map(profileId).filter(Boolean));
  const pending: Participant[] = [];
  const problems: string[] = [];
  const duplicates: string[] = [];
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 513) return { pending, duplicates, problems: ["Use up to 512 entrants at a time."] };
  let header: string[] | undefined;
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const tokens = columns(line);
    if (
      !i &&
      /^(name|player|participant|country|seed|team)$/i.test(tokens[0]) &&
      tokens.length > 1 &&
      tokens.every((t) => /^(name|player|participant|country|seed|team)$/i.test(t))
    ) {
      header = tokens.map((t) => t.toLowerCase().replace(/^(player|participant)$/, "name"));
      continue;
    }
    const [name, rawCountry, rawSeed, team] = !header
      ? tokens
      : ["name", "country", "seed", "team"].map((k) => tokens[header!.indexOf(k)]);
    const country = rawCountry?.toUpperCase();
    if (
      !name ||
      tokens.length > 4 ||
      name.length > 160 ||
      (country && !/^[A-Z]{2,3}$/.test(country)) ||
      (rawSeed?.length ?? 0) > 32 ||
      (team?.length ?? 0) > 120
    ) {
      problems.push("Check row " + (i + 1) + " for a name, country code, seed and team.");
      continue;
    }
    const key = playerKey(name, game);
    const p = game === "aoe2" && index.get(key);
    const entry = p
      ? asEntrant(p)
      : {
          name,
          id: "",
          confirmed: true,
          country: undefined,
          team: undefined,
          eventOnly: game === "aoe2" ? (true as const) : undefined,
        };
    const canonical = playerKey(entry.name, game);
    if (keys.has(key) || keys.has(canonical) || (p && linked.has(p.id)) || (entry.id && ids.has(entry.id))) {
      duplicates.push(name);
      continue;
    }
    keys.add(key);
    keys.add(canonical);
    if (p) linked.add(p.id);
    if (entry.id) ids.add(entry.id);
    pending.push({
      ...entry,
      seed: rawSeed || String(roster.length + pending.length + 1),
      country: country || entry.country,
      team: team || entry.team,
    });
  }
  if (pending.length + roster.length > 512) problems.push("The combined field exceeds 512 entrants.");
  return { pending, duplicates, problems };
}

// A plain team name announces an empty roster. Optional CSV / spreadsheet
// columns after the team are starters in order, then substitutes.
export function previewTeams(
  text: string,
  roster: Participant[],
  game: GameSlug,
  size: number,
  index: Map<string, Competitor | null>,
) {
  const keys = new Set(roster.map((p) => playerKey(p.name, game)));
  const pending: Participant[] = [];
  const problems: string[] = [];
  const duplicates: string[] = [];
  const lines = text.trim().split(/\r?\n/);
  if (lines.length > 513) return { pending, duplicates, problems: ["Use up to 512 teams at a time."] };
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const [name, ...players] = columns(line);
    if (
      !i &&
      /^(?:team|team name)$/i.test(name ?? "") &&
      players.length &&
      players.every((p) => /^(?:player|member|sub(?:stitute)?|starter) *\d*$/i.test(p))
    )
      continue;
    const names = players.filter(Boolean);
    if (!name || name.length > 160 || names.length > maxLineup || names.some((n) => n.length > 160)) {
      problems.push("Check row " + (i + 1) + " for a team name and up to " + maxLineup + " players.");
      continue;
    }
    const key = playerKey(name, game);
    if (keys.has(key)) {
      duplicates.push(name);
      continue;
    }
    keys.add(key);
    const members: TeamMember[] = [];
    for (const label of names) {
      const match = game === "aoe2" && index.get(playerKey(label, game));
      members.push(
        asMember(
          match ? asEntrant(match) : { name: label, eventOnly: game === "aoe2" ? true : undefined },
          members,
          size,
        ),
      );
    }
    pending.push({ name, members, id: "", confirmed: true, seed: String(roster.length + pending.length + 1) });
  }
  if (pending.length + roster.length > 512) problems.push("The combined field exceeds 512 teams.");
  const problem = lineupProblem({ game, teamSize: size, participants: [...roster, ...pending] });
  if (problem) problems.push(problem);
  return { pending, problems, duplicates };
}
