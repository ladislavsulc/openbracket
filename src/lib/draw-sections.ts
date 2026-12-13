import type { BracketRound, Participant } from "./types";
import { pending, sides } from "./studio/bracket";

export type DrawSection = {
  key: string;
  title: string;
  rounds: BracketRound[];
  table: BracketRound[];
  matches: number;
  live: number;
  names: Set<string>;
};
const matchCount = (rounds: BracketRound[]) => rounds.reduce((n, r) => n + r.matches.length, 0);
const treeLimit = 128;
const pageSize = 32;

// Preserve the match IDs and links the host published. In long brackets
// the last connected rounds stay together. Full draw is always available.
export function drawSections(rounds: BracketRound[]): DrawSection[] {
  const groups = new Map<string, BracketRound[]>();
  const rest: BracketRound[] = [];
  for (const round of rounds) {
    if (round.stage !== "group") {
      rest.push(round);
      continue;
    }
    const buckets = new Map<string, BracketRound["matches"]>();
    for (const match of round.matches) {
      const label = match.group ?? "";
      const bucket = buckets.get(label) ?? [];
      bucket.push(match);
      buckets.set(label, bucket);
    }
    for (const [name, matches] of buckets) {
      const row = { ...round, matches };
      if (!name) {
        rest.push(row);
        continue;
      }
      const group = groups.get(name) ?? [];
      group.push(row);
      groups.set(name, group);
    }
  }
  if (groups.size + (rest.length ? 1 : 0) < 2 && matchCount(rounds) <= treeLimit) return [];
  const sections: DrawSection[] = [];
  function append(key: string, title: string, subset: BracketRound[], table: BracketRound[]) {
    const names = new Set<string>();
    let live = 0,
      matches = 0;
    for (const round of subset)
      for (const m of round.matches) {
        if (m.status === "live") live++;
        if (m.entrantA.label !== "BYE" && m.entrantB.label !== "BYE") matches++;
        for (const side of sides) {
          const label = m[side].label;
          if (label !== "BYE" && !pending(label)) names.add(label);
        }
      }
    sections.push({ key, title, rounds: subset, table, matches, live, names });
  }
  function partition(key: string, name: string, part: BracketRound[]) {
    let remaining = matchCount(part);
    if (remaining <= treeLimit) {
      append(key, name, part, part);
      return;
    }
    const prefix = groups.size ? name + " · " : "";
    for (const [index, round] of part.entries()) {
      if (remaining <= treeLimit && round.matches.length <= pageSize) {
        const last = part.at(-1)!;
        const span = round === last ? round.title : round.title + " – " + last.title;
        append(key + "-end", prefix + span, part.slice(index), part);
        break;
      }
      const ordered = [...round.matches].sort((a, b) => a.order - b.order);
      for (let i = 0; i < ordered.length; i += pageSize) {
        const matches = ordered.slice(i, i + pageSize);
        const range = ordered.length > pageSize ? " · " + (i + 1) + "–" + (i + matches.length) : "";
        append(
          key + "-" + (index + 1) + "-" + (i + 1),
          prefix + round.title + range,
          [{ ...round, matches }],
          part,
        );
      }
      remaining -= ordered.length;
    }
  }
  let i = 0;
  for (const [label, group] of groups) partition("group-" + ++i, label, group);
  if (rest.length)
    partition("rounds", rest.every((r) => r.stage === "playoffs") ? "Playoffs" : "Other rounds", rest);
  return sections;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
export function sectionMatches(parts: DrawSection[], people: readonly Participant[], query: string) {
  const term = fold(query);
  if (!term) return [];
  const members = new Map(people.filter((p) => p.members?.length).map((p) => [p.name, p.members!]));
  const results: { part: DrawSection; name: string; label: string; score: number }[] = [];
  for (const part of parts)
    for (const label of part.names) {
      const hits = [label, ...(members.get(label) ?? []).map((p) => p.name)]
        .map((value) => ({ value, key: fold(value) }))
        .filter((p) => p.key.includes(term));
      if (!hits.length) continue;
      const best = hits.find((p) => p.key === term) ?? hits.find((p) => p.key.startsWith(term)) ?? hits[0];
      results.push({
        part,
        label,
        name: best.value === label ? label : best.value + " · " + label,
        score: best.key === term ? 3 : best.key.startsWith(term) ? 2 : 1,
      });
    }
  return results.sort((a, b) => b.score - a.score);
}
