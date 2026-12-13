import type { Match } from "./series";

export type DrawRound = { label: string; matches: Match[]; next: (number | null)[] };
export type DrawLane = { label: string; rounds: DrawRound[] };
type Lane = "upper" | "lower" | "main";
type Stage = { label: string; order: number; lane: Lane };
const sections = { upper: "Upper bracket", lower: "Lower bracket", main: "Playoffs" };
const names = { two: 2, four: 4, six: 6, eight: 8, twelve: 12, sixteen: 16 };
const group = /^(Group [a-z0-9]{1,3})(?:\s*\||$)/i;
const championship = /^(?:grand )?final(?:e|s)?$/i;
const bronze = /^(?:bronze[- ]match|third[- ]place(?: match)?|3rd[- ]place(?: match)?)$/i;
const root = /^(?:(?:Playoffs|Final Stage|Grand Finals|Double-elimination Stage|Top (?:8|16|32|64|128)) \| )/i;
const labelOf = (match: Match) => (match.stage ?? "").trim().replace(root, "");

// Recognize only named knockout rounds. Generic labels such as "K.O. Phase"
// may span many rounds, so the order the source lists them in is insufficient.
function readStage(value: string): Stage | undefined {
  const part = value
    .replace(/^(?:WB|LB|Upper Bracket|Lower Bracket)\s*(?:\|\s*)?/i, "")
    .replace(/\s*\((?:winner|loser|upper|lower) bracket\)$/i, "")
    .trim()
    .toLowerCase();
  const lane: Lane = /^(?:wb|upper bracket)\b|\((?:winner|upper) bracket\)$/i.test(value)
    ? "upper"
    : /^(?:lb|lower bracket)\b|\((?:loser|lower) bracket\)$/i.test(value)
      ? "lower"
      : "main";
  if (championship.test(part))
    return { lane, label: part.startsWith("grand") ? "Grand final" : "Final", order: 0 };
  if (/^semi[- ]?final(?:s|e)?$/.test(part)) return { lane, label: "Semifinals", order: -30 };
  if (/^quarter[- ]?final(?:s|e)?$/.test(part)) return { lane, label: "Quarterfinals", order: -80 };
  const match = part.match(/^(?:(first|second) )?(?:round of |ro)(\d{1,3}|two|four|six|eight|twelve|sixteen)$/);
  if (!match) return;
  const n = Number(match[2]) || names[match[2] as keyof typeof names];
  if (!n || n < 2 || n > 512) return;
  const suffix = match[1] === "second" ? 2 : match[1] === "first" ? 1 : 0;
  return { lane, label: "Round of " + n + (suffix ? " · " + suffix : ""), order: -10 * n + suffix };
}

export const inSeries = (m: Match, id: number) => m.left.id === id || m.right.id === id;
function nextSlot(m: Match, following: Match[]) {
  const winner = m.winner;
  if (!winner || !inSeries(m, winner) || m.decision === "other") return -1;
  if (!m.decision && (m.left.id === winner ? m.left.score <= m.right.score : m.right.score <= m.left.score))
    return -1;
  return following.findIndex((row) => inSeries(row, winner) && (!row.date || !m.date || m.date <= row.date));
}

function laneRounds(groups: Map<number, DrawRound>): DrawRound[] {
  const rounds = Array.from(groups)
    .sort(([a], [b]) => a - b)
    .map(([, r]) => r);
  // A participant appearing twice in a named round can mean a reset, two
  // separate qualifiers or repeated rounds. Keep the source list in that case.
  if (
    rounds.some((r) => new Set(r.matches.flatMap((m) => [m.left.id, m.right.id])).size !== 2 * r.matches.length)
  )
    return [];
  for (let i = rounds.length - 2; i >= 0; i--) {
    const next = rounds[i + 1].matches;
    const slot = (m: Match) => {
      const index = nextSlot(m, next);
      return index < 0 ? Infinity : 2 * index + Number(next[index].right.id === m.winner);
    };
    rounds[i].matches.sort((a, b) => slot(a) - slot(b));
    rounds[i].next = rounds[i].matches.map((m) => {
      const index = nextSlot(m, next);
      return index < 0 ? null : index;
    });
  }
  return rounds;
}

export function competitionDraw(matches: Match[]) {
  const byLane: Record<Lane, Map<number, DrawRound>> = { upper: new Map(), lower: new Map(), main: new Map() };
  const groups = new Map<string, Match[]>();
  const medals: Match[] = [],
    finals: Match[] = [];
  for (const match of matches) {
    const label = labelOf(match);
    const pool = label.match(group)?.[1];
    if (pool) {
      const list = groups.get(pool) ?? [];
      list.push(match);
      groups.set(pool, list);
      continue;
    }
    if (bronze.test(label)) {
      medals.push(match);
      continue;
    }
    if (championship.test(label)) {
      finals.push(match);
      continue;
    }
    const stage = readStage(label);
    if (!stage) continue;
    const into = byLane[stage.lane];
    const column = into.get(stage.order) ?? { label: stage.label, matches: [], next: [] };
    column.matches.push(match);
    into.set(stage.order, column);
  }
  const split = !!(byLane.upper.size || byLane.lower.size);
  if (!split && finals.length) {
    byLane.main.set(0, { label: finals.length === 1 ? "Final" : "Finals", matches: finals, next: [] });
  }
  const lanes: DrawLane[] = [];
  for (const lane of ["upper", "lower", "main"] as const) {
    const rounds = laneRounds(byLane[lane]);
    const links = rounds.some((r) => r.next.some((n) => n !== null));
    if (links || (split && lane !== "main" && rounds.length)) lanes.push({ label: sections[lane], rounds });
  }
  const last = lanes.length ? [...(split ? finals : []), ...medals] : [];
  const visible = lanes.flatMap((l) => l.rounds.flatMap((r) => r.matches)).concat(last);
  const pools = Array.from(groups, ([name, items]) => ({ name, matches: items })).sort((a, b) =>
    a.name.localeCompare(b.name, "en", { numeric: true }),
  );
  return { lanes, last, visible, pools };
}

export type Performance = {
  id: number;
  name: string;
  total: number;
  wins: number;
  losses: number;
  unresolved: number;
  gameWins: number;
  gameLosses: number;
  delta: number | null;
  rated: number;
};

/** A player’s series on record. This intentionally does not rank players in
 * the event – tiebreaks, walkovers and starting advantages vary by organizer. */
export function performance(matches: Match[]) {
  const table = new Map<number, Performance>();
  for (const match of matches) {
    for (const [a, b] of [
      [match.left, match.right],
      [match.right, match.left],
    ]) {
      const record = table.get(a.id) ?? {
        id: a.id,
        name: a.name,
        total: 0,
        wins: 0,
        losses: 0,
        unresolved: 0,
        gameWins: 0,
        gameLosses: 0,
        delta: null,
        rated: 0,
      };
      record.total++;
      if (match.winner === a.id) record.wins++;
      else if (match.winner === b.id) record.losses++;
      else record.unresolved++;
      if (!match.unscored) {
        record.gameWins += a.score;
        record.gameLosses += b.score;
      }
      if (a.change != null) {
        record.delta = (record.delta ?? 0) + a.change;
        record.rated++;
      }
      table.set(a.id, record);
    }
  }
  return [...table.values()].sort(
    (a, b) =>
      b.wins - a.wins ||
      a.losses - b.losses ||
      b.gameWins - b.gameLosses - (a.gameWins - a.gameLosses) ||
      a.name.localeCompare(b.name, "en"),
  );
}
