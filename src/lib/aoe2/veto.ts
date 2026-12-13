import { civNames } from "../series-details";
import type { TournamentInput } from "../types";
import { initialRules, rulesProblem, type MatchRules, boardPath } from "./match-rules";
import { asPoolItem, poolParam, readMapPool } from "./map-pool";

export type Side = "A" | "B";
export type Move = {
  pool: "maps" | "civilizations";
  action: "ban" | "pick";
  side: Side;
  game?: number;
};
export type Board = {
  title: string;
  event?: string;
  match?: string;
  url: string;
  rules: MatchRules;
  names: Record<Side, string>;
  games: number;
  all?: boolean;
  size: number;
  maps: string[];
};
export type Step = Move & { name: string; id: number };
export const samplePool = "arabia,arena,nomad,four-lakes,hideout,islands,megarandom";
export const practicePath = (slugs: string) => boardPath + "?pool=" + slugs;
export const other = (side: Side): Side => (side === "A" ? "B" : "A");
export const choices = (board: Board, pool: Move["pool"]) => (pool === "maps" ? board.maps : civNames);
export const boardKey = (b: Board) =>
  JSON.stringify([
    b.event,
    b.match,
    b.names.A,
    b.names.B,
    b.games,
    !!b.all,
    b.size,
    b.maps,
    b.rules.maps,
    b.rules.opener,
    b.rules.mapBans,
    b.rules.civilizations,
    b.rules.civBans,
    b.rules.first,
    b.rules.civilizations === "Draft" && civNames,
  ]);

// Detect stale shared turn indices after a host changes a map, a pairing or
// draft order. This is a checksum for link compatibility, never authorization.
export function fingerprint(b: Board) {
  let n = 2166136261;
  for (const c of boardKey(b)) n = Math.imul(n ^ c.codePointAt(0)!, 16777619);
  return (n >>> 0).toString(36);
}

export function turns(b: Board): Move[] {
  const { rules: r, games, size } = b;
  const first = r.first,
    second = other(first);
  const items: Move[] = [];
  function bans(pool: Move["pool"], n: number) {
    for (let i = 0; i < n; i++) for (const side of [second, first]) items.push({ pool, action: "ban", side });
  }
  if (r.maps === "Draft" && (games > 1 || !r.opener)) {
    bans("maps", r.mapBans);
    for (let i = 0; i < games - (r.opener ? 1 : 0); i++)
      items.push({
        pool: "maps",
        action: "pick",
        side: i % 2 ? second : first,
        game: i + (r.opener ? 2 : 1),
      });
  }
  if (r.civilizations === "Draft") {
    bans("civilizations", r.civBans);
    for (let i = 0; i < games * size * 2; i++)
      items.push({
        pool: "civilizations",
        action: "pick",
        side: i % 4 === 0 || i % 4 === 3 ? first : second,
      });
  }
  return items;
}

export function played(b: Board, sequence: number[]) {
  const plan = turns(b);
  if (sequence.length > plan.length) throw Error("There are more choices than this series allows.");
  const used = { maps: new Set(rulesOpener(b)), civilizations: new Set<string>() };
  return sequence.map((id, i): Step => {
    const move = plan[i];
    const name = choices(b, move.pool)[id];
    if (!Number.isInteger(id) || !name || used[move.pool].has(name))
      throw Error("The shared draft includes an unknown or repeated choice.");
    used[move.pool].add(name);
    return { ...move, id, name };
  });
}
function rulesOpener(b: Board) {
  return b.rules.opener ? [b.rules.opener] : [];
}
export function mapPlan(b: Board, steps: Step[]) {
  if (b.rules.maps === "Pool order") return b.maps.slice(0, b.games);
  if (b.rules.maps !== "Draft") return [];
  return [
    ...rulesOpener(b),
    ...steps.filter((s) => s.pool === "maps" && s.action === "pick").map((s) => s.name),
  ];
}
export const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
export function fragment(b: Board, sequence: number[]) {
  return "#v1." + fingerprint(b) + "." + sequence.map((id) => alphabet[id]).join("");
}
export function readSequence(b: Board, hash: string): number[] {
  if (!hash) return [];
  const parts = /^#v1\.([a-z0-9]{1,7})\.([\w-]{0,87})$/.exec(hash);
  if (!parts) throw Error("This draft link is incomplete. Ask for the latest link.");
  if (parts[1] !== fingerprint(b))
    throw Error("The players, pool or rules changed. These picks can’t be reused.");
  const sequence = Array.from(parts[2], (char) => alphabet.indexOf(char));
  played(b, sequence);
  return sequence;
}
export function textSummary(b: Board, steps: Step[]) {
  const lines = [b.title, b.names.A + " vs " + b.names.B, steps.length + " of " + turns(b).length + " choices"];
  const maps = mapPlan(b, steps);
  if (maps.length) lines.push("Map order · " + maps.join(" → "));
  for (const side of ["A", "B"] as const) {
    for (const [pool, action, label] of [
      ["maps", "ban", "map bans"],
      ["civilizations", "ban", "civ bans"],
      ["civilizations", "pick", "civs"],
    ] as const) {
      const picks = steps.filter((s) => s.side === side && s.pool === pool && s.action === action);
      if (picks.length) lines.push(b.names[side] + " · " + label + " · " + picks.map((s) => s.name).join(", "));
    }
  }
  return lines.join("\n");
}
export function eventDraft(t: TournamentInput, id?: string): Board {
  const r = t.matchRules;
  if (!r || t.game !== "aoe2") throw Error("This tournament has no published AoE2 lobby settings.");
  const issue = rulesProblem(t);
  if (issue) throw Error(issue);
  const match = id ? t.bracket.flatMap((r) => r.matches).find((m) => m.id === id) : undefined;
  if (id && !match) throw Error("The published draw no longer includes this match.");
  return {
    title: t.name,
    event: t.slug,
    match: id,
    url: boardPath + "?" + new URLSearchParams({ event: t.slug, ...(id && { match: id }) }),
    rules: r,
    games: match?.bestOf ?? r.games,
    all: match?.playAll,
    size: t.teamSize ?? 1,
    names: { A: match?.entrantA.label ?? "Side A", B: match?.entrantB.label ?? "Side B" },
    maps: t.mapPool.map((m) => m.name.trim()),
  };
}

export function practice(params: URLSearchParams): Board {
  const raw = params.get("pool") ?? samplePool;
  const pool = readMapPool(raw);
  if (!pool.length || poolParam(pool) !== raw)
    throw Error("Select at least one valid map. Remove unknown maps or duplicates.");
  function integer(key: string, fallback: number, min: number, max: number) {
    const raw = params.get(key);
    if (raw === null) return fallback;
    if (!/^\d{1,2}$/.test(raw) || +raw < min || +raw > max)
      throw Error("The draft setup is invalid. Check the game and ban counts.");
    return +raw;
  }
  const games = integer("games", Math.min(3, pool.length), 1, 15);
  const size = integer("team", 1, 1, 4);
  const maps = params.get("maps") !== "0";
  const civs = params.get("civs") !== "0";
  if (!maps && !civs) throw Error("Choose a map or civilization draft.");
  const opener = params.get("opener");
  if (opener && !pool.some((item) => item.slug === opener))
    throw Error("Choose the opener from the selected pool.");
  const mapBans = maps ? integer("mb", pool.length >= games + 2 ? 1 : 0, 0, 8) : 0;
  const civBans = civs ? integer("cb", 1, 0, 8) : 0;
  const r: MatchRules = {
    ...initialRules,
    games,
    maps: maps ? "Draft" : "See event rules",
    civilizations: civs ? "Draft" : "See event rules",
    opener: maps && opener ? pool.find((m) => m.slug === opener)!.name : undefined,
    mapBans,
    civBans,
    first: params.get("first") === "B" ? "B" : "A",
  };
  const problem = rulesProblem({
    game: "aoe2",
    teamSize: size,
    matchRules: r,
    mapPool: pool.map(asPoolItem),
    bracket: [],
  });
  if (problem) throw Error(problem);
  const q = new URLSearchParams({
    pool: poolParam(pool),
    team: String(size),
    games: String(games),
    maps: maps ? "1" : "0",
    civs: civs ? "1" : "0",
    mb: String(mapBans),
    cb: String(civBans),
    first: r.first,
  });
  if (r.opener && opener) q.set("opener", opener);
  return {
    title: "Practice draft",
    url: boardPath + "?" + q,
    rules: r,
    names: { A: "Side A", B: "Side B" },
    games,
    size,
    maps: pool.map((m) => m.name),
  };
}
