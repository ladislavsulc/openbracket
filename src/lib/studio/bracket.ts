import { logProblem } from "../series-details";
import type { BracketMatch as Match, BracketRound as Round, Participant, TournamentFormat } from "@/lib/types";

export type Slot = Match["entrantA"];
export type Side = "entrantA" | "entrantB";
type Source = NonNullable<Slot["from"]>;
export const sides: Side[] = ["entrantA", "entrantB"];
export const byes = (m: Match) => sides.some((side) => m[side].label === "BYE");
export const pending = (label: string) =>
  !label.trim() || /^(?:TBD|winner|loser|to be determined)\b/i.test(label);
export const winsNeeded = (games: number) => Math.floor(games / 2) + 1;
export const slot = (p?: Participant): Slot =>
  p ? { label: p.name, country: p.country, seed: p.seed, score: null } : { label: "TBD", score: null };

export function ordered(players: Participant[]) {
  const rank = (p: Participant) => (/^\d+$/.test(p.seed ?? "") ? Number(p.seed) : Infinity);
  return [...players].sort((a, b) => rank(a) - rank(b));
}

function winner(match: Match): Side | undefined {
  if (match.status !== "completed") return;
  if (match.entrantA.winner) return "entrantA";
  if (match.entrantB.winner) return "entrantB";
  const a = match.entrantA.score,
    b = match.entrantB.score;
  if (a == null || b == null || a === b) return;
  return a > b ? "entrantA" : "entrantB";
}

export function scoreProblem(m: Match): string | undefined {
  const a = m.entrantA.score,
    b = m.entrantB.score;
  const target = winsNeeded(m.bestOf);
  if (byes(m)) return;
  if (sides.some((s) => !m[s].label.trim())) return "Choose both entrants or use TBD.";
  if (!pending(m.entrantA.label) && m.entrantA.label === m.entrantB.label)
    return "Choose two different opponents.";
  if (m.status !== "pending" && sides.some((s) => pending(m[s].label))) return "Choose both entrants first.";
  const problem = logProblem(m);
  if (problem) return problem;
  if (m.ruling) return;
  if (m.playAll) {
    const count = (a ?? 0) + (b ?? 0);
    if (m.status === "completed" && (a == null || b == null || count !== m.bestOf))
      return `Record all ${m.bestOf} games.`;
    if (m.status === "live" && count === m.bestOf) return "All games are recorded. Finish the match.";
    return;
  }
  if ((a ?? 0) > target || (b ?? 0) > target || (a === target && b === target)) {
    return `Best of ${m.bestOf} ends when one side reaches ${target}.`;
  }
  // Historical records sometimes report only the winner's score. Leave
  // the other side unknown rather than inventing a shutout.
  if (
    m.status === "completed" &&
    ((a === target && m.entrantA.winner && b == null) || (b === target && m.entrantB.winner && a == null))
  )
    return;
  if (m.status === "completed" && (a == null || b == null || Math.max(a, b) !== target || a === b)) {
    return `Enter a winning score of ${target} and the opponent’s score.`;
  }
  if (m.status === "live" && (a === target || b === target))
    return "The winning score has been reached. Finish the match.";
}

function reset(m: Match): Match {
  return {
    ...m,
    status: "pending",
    games: undefined,
    ruling: undefined,
    playedOn: undefined,
    entrantA: { ...m.entrantA, score: null, winner: undefined },
    entrantB: { ...m.entrantB, score: null, winner: undefined },
  };
}

function resolveResult(m: Match): Match {
  let next = m;
  let side: Side | undefined;
  if (byes(m)) {
    next = reset(m);
    side = m.entrantB.label === "BYE" ? "entrantA" : "entrantB";
    if (pending(m[side].label)) side = undefined;
    if (side) next.status = "completed";
  } else if (m.status === "completed" && !scoreProblem(m)) {
    if (m.ruling) side = m.ruling.winner === "A" ? "entrantA" : "entrantB";
    else if (m.entrantA.score !== m.entrantB.score)
      side = (m.entrantA.score ?? 0) > (m.entrantB.score ?? 0) ? "entrantA" : "entrantB";
  }
  return {
    ...next,
    entrantA: { ...next.entrantA, winner: side === "entrantA" || undefined },
    entrantB: { ...next.entrantB, winner: side === "entrantB" || undefined },
  };
}

function feeder(from: Source, source?: Match): Slot {
  const victor = source && winner(source);
  if (source && victor) {
    const side = from.result === "winner" ? victor : victor === "entrantA" ? "entrantB" : "entrantA";
    const { label, seed, country } = source[side];
    return { label, seed, country, score: null, from };
  }
  return { label: (from.result === "winner" ? "Winner " : "Loser ") + from.id, score: null, from };
}

function link(source: Match, target: string, result: Source["result"] = "winner") {
  if (result === "winner") source.nextMatchId = target;
  return feeder({ id: source.id, result }, source);
}

function legacyLink(m: Match, side: Side, incoming: Match[]): Source | undefined {
  // Earlier brackets only recorded nextMatchId. Require an unambiguous
  // receiving slot. A manually placed third-place match must stay untouched.
  const label = m[side].label;
  const explicit = incoming.find((src) => label.toLowerCase() === ("winner " + src.id).toLowerCase());
  if (explicit) return { id: explicit.id, result: "winner" };
  if (incoming.length !== 2) return;
  const source = incoming[side === "entrantA" ? 0 : 1];
  const old = winner(source);
  if (label === "TBD" || (old && label === source[old].label)) return { id: source.id, result: "winner" };
}

// Generated rounds are topological. Only follow a changed outcome, never
// recompute unrelated matches in a hand-authored historical draw.
export function editMatch(rounds: Round[], id: string, patch: Partial<Match>): Round[] {
  const touched = new Map<string, Match>();
  const incoming = new Map<string, Match[]>();
  for (const round of rounds)
    for (const m of round.matches) {
      if (m.nextMatchId) {
        const feed = incoming.get(m.nextMatchId) ?? [];
        feed.push(m);
        incoming.set(m.nextMatchId, feed);
      }
    }
  return rounds.map((round) => {
    let modified = false;
    const matches = round.matches.map((original) => {
      let m = original;
      if (original.id === id) {
        m = { ...original, ...patch };
        if (sides.some((s) => original[s].label !== m[s].label)) m = reset(m);
        if (m.status === "completed" && scoreProblem(m)) m.status = "pending";
        m = resolveResult(m);
      } else if (touched.size) {
        for (const side of sides) {
          const from = m[side].from ?? legacyLink(original, side, incoming.get(m.id) ?? []);
          const source = from && touched.get(from.id);
          if (!from || !source) continue;
          const next = feeder(from, source);
          const sameName = next.label === m[side].label;
          if (sameName && m[side].seed === next.seed && m[side].country === next.country) continue;
          m = sameName
            ? { ...m, [side]: { ...m[side], seed: next.seed, country: next.country, from } }
            : resolveResult(reset({ ...m, [side]: next }));
        }
      }
      if (m !== original) {
        touched.set(m.id, m);
        modified = true;
      }
      return m;
    });
    return modified ? { ...round, matches } : round;
  });
}

function pair(roundId: string, order: number, bestOf: number, a: Slot, b: Slot, group?: string): Match {
  return resolveResult({
    id: roundId + "-" + (order + 1),
    roundId,
    order,
    bestOf,
    status: "pending",
    entrantA: a,
    entrantB: b,
    group,
  });
}

function seeds(size: number) {
  let order = [1, 2];
  for (let n = 4; n <= size; n *= 2) order = order.flatMap((s) => [s, n + 1 - s]);
  return order;
}

export type DrawSettings = {
  bestOf: number;
  finalBestOf: number;
  groups: number;
  playAll?: boolean;
  // Leave places open when registration is still running.
  openSlots: number;
};

export const defaults: DrawSettings = { bestOf: 3, finalBestOf: 5, groups: 2, openSlots: 0 };
const bye = () => ({ label: "BYE", score: null });
const roundLabel = (n: number) =>
  n === 2 ? "Grand final" : n === 4 ? "Semifinals" : n === 8 ? "Quarterfinals" : "Round of " + n;

export function knockout(
  players: Participant[],
  config: DrawSettings = defaults,
  double = false,
  prefix = "R",
): Round[] {
  const count = players.length + config.openSlots;
  if (!Number.isInteger(count) || count < 2 || count > 512 || config.openSlots < 0)
    throw new Error("Choose 2 to 512 places.");
  if (double && (count < 4 || count > 64)) throw new Error("Double elimination supports 4 to 64 places.");
  const sorted = ordered(players);
  const size = 2 ** Math.ceil(Math.log2(count));
  const order = seeds(size).map((seed) => {
    if (seed > count) return bye();
    const entrant = sorted[seed - 1];
    return { ...slot(entrant), seed: entrant?.seed || String(seed) };
  });
  const result: Round[] = [];
  let previous: Match[] = [];
  for (let n = size, r = 1; n >= 2; n /= 2, r++) {
    const id = (double ? "U" : prefix) + r;
    const bestOf = n === 2 && !double ? config.finalBestOf : config.bestOf;
    const matches = Array.from({ length: n / 2 }, (_, index) => {
      const to = id + "-" + (index + 1);
      const get = (i: number) => (r === 1 ? order[i] : link(previous[i], to));
      return pair(id, index, bestOf, get(index * 2), get(index * 2 + 1));
    });
    result.push({
      id,
      title: double ? (n === 2 ? "Upper final" : "Upper round " + r) : roundLabel(n),
      bestOf,
      matches,
      stage: double ? "upper" : "playoffs",
    });
    previous = matches;
  }
  if (!double) return result;

  // Each pair of upper rounds feeds a consolidation round and a drop
  // round. Cross the incoming losers to avoid immediate return matches.
  const upper = result.slice();
  let lower: Match[] = [];
  for (let r = 0; r < upper.length - 1; r++) {
    const id = "L" + (2 * r + 1);
    const count = upper[r + 1].matches.length;
    const consolidation = Array.from({ length: count }, (_, i) => {
      const to = id + "-" + (i + 1);
      const get = (k: number) => (r ? link(lower[k], to) : link(upper[0].matches[k], to, "loser"));
      return pair(id, i, config.bestOf, get(2 * i), get(2 * i + 1));
    });
    result.push({
      id,
      stage: "lower",
      title: "Lower round " + (2 * r + 1),
      bestOf: config.bestOf,
      matches: consolidation,
    });
    const drop = "L" + (2 * r + 2);
    lower = upper[r + 1].matches.map((m, i) => {
      const to = drop + "-" + (i + 1);
      return pair(drop, i, config.bestOf, link(consolidation[count - 1 - i], to), link(m, to, "loser"));
    });
    result.push({
      id: drop,
      stage: "lower",
      title: count === 1 ? "Lower final" : "Lower round " + (2 * r + 2),
      bestOf: config.bestOf,
      matches: lower,
    });
  }
  result.push({
    id: "GF",
    stage: "final",
    title: "Grand final",
    bestOf: config.finalBestOf,
    matches: [pair("GF", 0, config.finalBestOf, link(previous[0], "GF-1"), link(lower[0], "GF-1"))],
  });
  return result;
}

function fixtures(players: Participant[]) {
  const ring: (Participant | null)[] = [...players];
  if (ring.length % 2) ring.push(null);
  return Array.from({ length: ring.length - 1 }, () => {
    const matches: [Participant, Participant][] = [];
    for (let i = 0; i < ring.length / 2; i++) {
      const a = ring[i],
        b = ring[ring.length - 1 - i];
      if (a && b) matches.push([a, b]);
    }
    ring.splice(1, 0, ring.pop()!);
    return matches;
  });
}

export function league(players: Participant[], config: DrawSettings, groups = 1): Round[] {
  if (![1, 2, 4, 8, 16].includes(groups) || players.length < 2 * groups || players.length > 16 * groups) {
    throw new Error("Choose 2 to 16 entrants per group.");
  }
  const split = Array.from({ length: groups }, (): Participant[] => []);
  ordered(players).forEach((p, i) => {
    const group = Math.floor(i / groups) % 2 ? groups - 1 - (i % groups) : i % groups;
    split[group].push(p);
  });
  const calendar = split.map(fixtures);
  return Array.from({ length: Math.max(...calendar.map((c) => c.length)) }, (_, index) => {
    const id = "D" + (index + 1);
    const matches: Match[] = [];
    calendar.forEach((schedule, group) => {
      for (const [a, b] of schedule[index] ?? []) {
        matches.push(
          pair(
            id,
            matches.length,
            config.bestOf,
            slot(a),
            slot(b),
            groups > 1 ? "Group " + String.fromCharCode(65 + group) : undefined,
          ),
        );
      }
    });
    return {
      id,
      title: (groups > 1 ? "Groups" : "Round robin") + " · Day " + (index + 1),
      bestOf: config.bestOf,
      matches: config.playAll ? matches.map((m) => ({ ...m, playAll: true })) : matches,
      stage: groups > 1 ? "group" : "league",
    };
  });
}

export type Standing = {
  label: string;
  seed?: string;
  country?: string;
  played: number;
  won: number;
  lost: number;
  drawn: number;
  gamesFor: number;
  gamesAgainst: number;
  byes: number;
};

export const points = (row: Standing) => row.won + row.byes + row.drawn / 2;

export function standings(rounds: Round[]) {
  const groups = new Map<string, Map<string, Standing>>();
  for (const round of rounds) {
    if (!["league", "group", "swiss"].includes(round.stage ?? "")) continue;
    for (const m of round.matches) {
      const group = m.group ?? (round.stage === "swiss" ? "Swiss" : "League");
      const entries = groups.get(group) ?? new Map<string, Standing>();
      groups.set(group, entries);
      for (const side of sides) {
        const { label, seed, country, score } = m[side];
        if (pending(label) || label === "BYE") continue;
        const row = entries.get(label) ?? {
          label,
          seed,
          country,
          played: 0,
          won: 0,
          lost: 0,
          drawn: 0,
          gamesFor: 0,
          gamesAgainst: 0,
          byes: 0,
        };
        entries.set(label, row);
        const victor = winner(m);
        if (m.status !== "completed" || (!victor && (!m.playAll || scoreProblem(m)))) continue;
        if (byes(m)) {
          row.byes++;
          continue;
        }
        row.played++;
        if (!victor) row.drawn++;
        else if (victor === side) row.won++;
        else row.lost++;
        row.gamesFor += score ?? 0;
        row.gamesAgainst += m[side === "entrantA" ? "entrantB" : "entrantA"].score ?? 0;
      }
    }
  }
  return [...groups].map(([group, entries]) => ({
    group,
    rows: [...entries.values()].sort(
      (a, b) =>
        points(b) - points(a) ||
        b.gamesFor - b.gamesAgainst - (a.gamesFor - a.gamesAgainst) ||
        b.gamesFor - a.gamesFor ||
        Number(a.seed) - Number(b.seed) ||
        a.label.localeCompare(b.label, "en"),
    ),
  }));
}

export function swissRound(players: Participant[], rounds: Round[], bestOf: number): Round {
  if (players.length < 2 || players.length > 128) throw new Error("Swiss supports 2 to 128 entrants.");
  if (rounds.some((r) => r.stage !== "swiss" || r.matches.some((m) => m.status !== "completed"))) {
    throw new Error("Finish the current Swiss round before pairing another.");
  }
  if (rounds.length >= 16) throw new Error("Use up to 16 Swiss rounds before playoffs.");
  const byName = new Map(players.map((p) => [p.name, p]));
  const table = standings(rounds)[0]?.rows;
  if (table && (table.length !== players.length || table.some((p) => !byName.has(p.label)))) {
    throw new Error("The roster changed. Check the Swiss standings before pairing.");
  }
  const ranked = table ? table.map((p) => byName.get(p.label)!) : ordered(players);
  const known = new Map<string, Set<string>>();
  for (const m of rounds.flatMap((r) => r.matches)) {
    for (const s of sides) {
      const opponents = known.get(m[s].label) ?? new Set<string>();
      opponents.add(m[s === "entrantA" ? "entrantB" : "entrantA"].label);
      known.set(m[s].label, opponents);
    }
  }
  const id = "S" + (rounds.length + 1);
  // Start with a seeded top-half/bottom-half split. Then pair close
  // standings first with bounded backtracking to avoid rematches.
  let attempts = 0;
  function draw(rest: Participant[]): [Participant, Participant][] | null {
    if (rest.length === 0) return [];
    if (++attempts > 2500) return null;
    const [a, ...tail] = rest;
    for (let i = 0; i < tail.length; i++) {
      if (known.get(a.name)?.has(tail[i].name)) continue;
      const next = draw([...tail.slice(0, i), ...tail.slice(i + 1)]);
      if (next) return [[a, tail[i]], ...next];
    }
    return null;
  }
  let pairs: [Participant, Participant][] | null = null;
  let free: Participant | undefined;
  const candidates =
    ranked.length % 2 ? [...ranked].reverse().filter((p) => !known.get(p.name)?.has("BYE")) : [undefined];
  for (const candidate of candidates) {
    const pool = ranked.filter((p) => p !== candidate);
    pairs = rounds.length
      ? draw(pool)
      : pool.slice(0, pool.length / 2).map((a, i) => [a, pool[pool.length / 2 + i]]);
    if (pairs) {
      free = candidate;
      break;
    }
  }
  if (!pairs) throw new Error("No repeat-free round found. Review pairings manually or start playoffs.");
  const matches = pairs.map(([a, b], i) => pair(id, i, bestOf, slot(a), slot(b)));
  if (free) matches.push(pair(id, matches.length, bestOf, slot(free), bye()));
  return { id, title: "Swiss round " + (rounds.length + 1), stage: "swiss", bestOf, matches };
}

export function playoffs(rounds: Round[], config: DrawSettings, places: number): Round[] {
  if (rounds.some((r) => r.matches.some((m) => m.status !== "completed"))) {
    throw new Error("Finish every group or Swiss match first.");
  }
  const table = standings(rounds);
  if (!table.length || table.some((group) => group.rows.length < places) || places < 1) {
    throw new Error("Check how many entrants can advance from each table.");
  }
  // Alternate groups across the seeding line, so the first two qualifiers
  // from one group cannot meet again in the opening round.
  const ranked = Array.from({ length: places }, (_, i) => table.map((g) => g.rows[i])).flat();
  return knockout(
    ranked.map((row, i) => ({
      id: "q" + i,
      name: row.label,
      country: row.country,
      seed: String(i + 1),
      confirmed: true,
    })),
    { ...config, openSlots: 0 },
    false,
    "P",
  );
}

export function buildDraw(players: Participant[], format: TournamentFormat, options: DrawSettings = defaults) {
  if (
    players.some((p) => pending(p.name) || p.name === "BYE") ||
    new Set(players.map((p) => p.name.trim().toLowerCase())).size !== players.length
  ) {
    throw new Error("Add unique names for all entrants or remove the empty rows.");
  }
  if (format === "groups-playoffs") return league(players, options, options.groups);
  if (format === "round-robin") return league(players, options);
  if (format === "swiss-playoffs") return [swissRound(players, [], options.bestOf)];
  return knockout(players, options, format === "double-elimination");
}
