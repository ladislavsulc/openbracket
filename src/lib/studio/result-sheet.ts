import type { BracketMatch, BracketRound, TournamentInput } from "@/lib/types";
import { formatSeries } from "@/lib/series-details";
import { columns } from "./columns";
import { advanceResult, playable, type Result } from "./scoring";
import { sides } from "./bracket";

type Event = Pick<TournamentInput, "game" | "teamSize" | "bracket">;
type Fixture = { match: BracketMatch; round: string; locked: boolean };
export type SheetEntry = {
  line: number;
  description: string;
  reason?: string;
  id?: string;
  round?: string;
  score?: Result;
};
export type SheetPreview = {
  entries: SheetEntry[];
  bracket: BracketRound[];
  count: number;
  blank: number;
  error?: string;
};
export const sheetLimit = 512;
export const sheetBytes = 512 * 1024;
const labels = ["Round", "Match ID", "Player A", "Score A", "Score B", "Player B", "Format"] as const;
type Label = (typeof labels)[number];
const plain: Label[] = ["Player A", "Score A", "Score B", "Player B"];
const lookup = new Map<string, Label>(labels.map((name) => [name.toLowerCase(), name]));
const keyed = (name: string) => name.trim().normalize("NFC").toLowerCase();
const pair = (left: string, right: string) => JSON.stringify([keyed(left), keyed(right)].sort());
const seriesName = (m: BracketMatch) => m.entrantA.label + " vs " + m.entrantB.label;

// Escape formula-like handles before opening the CSV in spreadsheet software.
// Reserve one leading apostrophe as this escape, including for literal quotes.
const formula = /^['=+@\-＝＋＠－]/;
const cellText = (name: string) => name.replace(/[\t\r\n]/g, " ").trim();
const protect = (name: string) => (formula.test(cellText(name)) ? "'" + cellText(name) : cellText(name));
const csv = (name: string) => '"' + protect(name).replaceAll('"', '""') + '"';
const original = (name: string) => (name.startsWith("'") && formula.test(name.slice(1)) ? name.slice(1) : name);

function fixtures(bracket: BracketRound[]): Fixture[] {
  return bracket.flatMap((r, i) => {
    const locked =
      (r.stage === "swiss" && i < bracket.length - 1) ||
      (r.stage === "group" && bracket.some((other) => other.stage === "playoffs"));
    return r.matches.map((match) => ({ match, round: r.title, locked }));
  });
}

function available({ match, locked }: Fixture) {
  return (
    !locked &&
    playable(match) &&
    match.status === "pending" &&
    !match.games?.length &&
    !sides.some((s) => match[s].score != null || match[s].winner)
  );
}

export function emptyResults(bracket: BracketRound[]) {
  const games = fixtures(bracket).filter(available);
  const records = games.map(({ match, round }) =>
    [round, match.id, match.entrantA.label, "", "", match.entrantB.label, formatSeries(match)]
      .map(csv)
      .join(","),
  );
  return { count: games.length, text: "\uFEFF" + [labels.join(","), ...records].join("\r\n") + "\r\n" };
}

type Input = {
  line: number;
  description: string;
  left: string;
  right: string;
  id?: string;
  round?: string;
  format?: string;
  a: string;
  b: string;
};
function readSheet(text: string) {
  const rows: Input[] = [];
  const issues: SheetEntry[] = [];
  let blank = 0;
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n|\r/)
    .map((text, index) => ({ text, line: index + 1 }))
    .filter((row) => row.text.trim());
  if (!lines.length) return { error: "Paste the scores or choose a CSV or TSV file." };
  if (lines.length > sheetLimit + 1) return { error: "Check up to " + sheetLimit + " rows at a time." };
  const separator = !lines[0].text.includes(",") && lines[0].text.includes(";") ? ";" : ",";
  const first = columns(lines[0].text, separator).map((c) => lookup.get(keyed(c)));
  let header = plain;
  const hasHeader = first.includes("Score A") || first.includes("Score B") || first.includes("Match ID");
  if (hasHeader) {
    if (
      first.includes(undefined) ||
      new Set(first).size !== first.length ||
      !plain.every((l) => first.includes(l))
    )
      return {
        error:
          "Check the header. Use Player A, Score A, Score B and Player B. Round, Match ID and Format are optional.",
      };
    header = first as Label[];
    lines.shift();
  }
  if (lines.length > sheetLimit) return { error: "Check up to " + sheetLimit + " rows at a time." };
  for (const { text, line } of lines) {
    const cells = columns(text, separator);
    if (!hasHeader && cells.length === 3) {
      const combined = cells[1].match(/^(\d{1,2})\s*[-–:]\s*(\d{1,2})$/);
      if (combined) cells.splice(1, 1, combined[1], combined[2]);
    }
    const description = text.slice(0, 132);
    if (cells.length !== header.length) {
      issues.push({ line, description, reason: "Check the number of columns and quotation marks." });
      continue;
    }
    const get = (name: Label) => cells[header.indexOf(name)] ?? "";
    const a = get("Score A"),
      b = get("Score B");
    if (!a && !b) {
      blank++;
      continue;
    }
    const name = (key: Label) => (hasHeader ? original(get(key)) : get(key));
    const left = name("Player A"),
      right = name("Player B");
    if (!left || !right || keyed(left) === keyed(right)) {
      issues.push({ line, description, reason: "Enter two different players or teams." });
      continue;
    }
    rows.push({
      line,
      description,
      left,
      right,
      a,
      b,
      id: name("Match ID"),
      round: name("Round"),
      format: get("Format"),
    });
  }
  if (!rows.length && !issues.length)
    return { error: "The sheet has no scores yet. Fill in both scores for at least one match." };
  return { rows, issues, blank };
}

// Bind rows to the draw as it stood when the host pasted. A later round
// unlocked by this very batch needs its own review with the real opponents.
export function previewResults(event: Event, text: string): SheetPreview {
  const unchanged = { entries: [], count: 0, blank: 0, bracket: event.bracket };
  if (text.length > sheetBytes) return { ...unchanged, error: "Use a file smaller than 512 KB." };
  const parsed = readSheet(text);
  if (!parsed.rows) return { ...unchanged, error: parsed.error };
  const byPair = new Map<string, Fixture[]>(),
    byId = new Map<string, Fixture>();
  for (const f of fixtures(event.bracket)) {
    if (byId.has(f.match.id)) return { ...unchanged, error: "Fix the repeated match IDs in this draw first." };
    byId.set(f.match.id, f);
    const key = pair(f.match.entrantA.label, f.match.entrantB.label);
    const all = byPair.get(key) ?? [];
    all.push(f);
    byPair.set(key, all);
  }
  const entries = parsed.issues;
  const groups = new Map<string, Input[]>();
  for (const row of parsed.rows) {
    const { line, description, id, round, left, right } = row;
    const matches = (byPair.get(pair(left, right)) ?? []).filter(
      (f) => (!id || id === f.match.id) && (!round || keyed(round) === keyed(f.round)),
    );
    if (matches.length !== 1) {
      entries.push({
        line,
        description,
        reason: matches.length
          ? "These opponents meet more than once. Add the Match ID or round."
          : "No matching pairing in the current draw. Check the names, round and match ID.",
      });
      continue;
    }
    const key = matches[0].match.id;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  let bracket = event.bracket,
    count = 0;
  const current = new Map(byId);
  for (const [id, rows] of groups) {
    const entry = byId.get(id)!;
    const { match, round, locked } = entry;
    const common = { id, round, description: seriesName(match) };
    if (rows.length > 1) {
      for (const row of rows)
        entries.push({
          ...common,
          line: row.line,
          reason: "Repeated match. Keep just one row for " + id + ".",
        });
      continue;
    }
    const row = rows[0];
    const skip = (reason: string) => entries.push({ ...common, line: row.line, reason });
    if (locked) {
      skip("A later draw depends on these standings. Review this match manually.");
      continue;
    }
    const latest = current.get(id)?.match;
    if (!available(entry) || !latest || latest !== match) {
      skip("This pairing is unresolved, already has a score or has changed. Check it in the draw.");
      continue;
    }
    if (row.format && keyed(row.format) !== keyed(formatSeries(match))) {
      skip("The format changed. This match is now " + formatSeries(match) + ".");
      continue;
    }
    if (![row.a, row.b].every((value) => /^(?:0|[1-9]\d?)$/.test(value) && Number(value) <= 15)) {
      skip("Enter both scores as whole numbers from 0 to 15.");
      continue;
    }
    const same = keyed(row.left) === keyed(match.entrantA.label);
    const result: Result = {
      matchId: id,
      a: Number(same ? row.a : row.b),
      b: Number(same ? row.b : row.a),
      status: "completed",
    };
    const next = advanceResult({ ...event, bracket }, match, result);
    if (!next.bracket) {
      skip(next.error);
      continue;
    }
    next.bracket.forEach((r, i) => {
      if (r === bracket[i]) return;
      for (const match of r.matches) current.set(match.id, { ...current.get(match.id)!, match });
    });
    bracket = next.bracket;
    count++;
    entries.push({
      ...common,
      line: row.line,
      score: result,
      description: match.entrantA.label + " " + result.a + "–" + result.b + " " + match.entrantB.label,
    });
  }
  entries.sort((a, b) => a.line - b.line);
  return { entries, bracket, count, blank: parsed.blank };
}
