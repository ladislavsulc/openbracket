import { eloBySlug, entrantSlug, playerKey, rankedId } from "../aoe2/identity";
import { linkedEventId } from "../aoe2/calendar";
import type { ScoreSheet, SeriesRow } from "../aoe2/series";
import { isTeam } from "../lineups";
import type { BracketMatch, BracketRound, Participant, TournamentInput } from "../types";
import { editMatch, pending, scoreProblem, slot } from "./bracket";
import { profileId } from "./roster";

type Suggestion = {
  key: number;
  row: SeriesRow;
  match: BracketMatch;
  title: string;
};
export type Comparison = {
  empty: boolean;
  retainFinal?: boolean;
  candidates: Suggestion[];
  agreed: number;
  notices: { reason: string; row: SeriesRow }[];
};

const pair = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)].join("/");
const key = (name: string) => playerKey(name, "aoe2");

function archiveId(p: Participant) {
  if (p.eventOnly || rankedId(p.profileUrl)) return;
  const link = profileId(p);
  if (link) return link;
  // A local, reviewed profile slug can be used for older native events.
  if (p.profileUrl && !p.profileUrl.startsWith("/players/")) return;
  const slug = entrantSlug(p.name, "aoe2");
  if (p.profileUrl && p.profileUrl !== "/players/" + slug) return;
  return eloBySlug.get(slug);
}

function projection(row: SeriesRow, match: BracketMatch, first: number) {
  const flipped = row[3] !== first;
  const a = flipped ? row[6] : row[5],
    b = flipped ? row[5] : row[6];
  const winner = row[7] === first ? "A" : "B";
  const ruling =
    row[12] === "admin" || row[12] === "forfeit" ? ({ type: row[12], winner } as const) : undefined;
  const noGames = ruling && !a && !b;
  return {
    ...match,
    status: "completed" as const,
    playedOn: row[0] ?? match.playedOn,
    ruling,
    entrantA: { ...match.entrantA, score: noGames ? null : a, winner: winner === "A" || undefined },
    entrantB: { ...match.entrantB, score: noGames ? null : b, winner: winner === "B" || undefined },
  };
}

function unchanged(original: BracketMatch, next: BracketMatch) {
  if (original.status !== "completed" || original.ruling?.type !== next.ruling?.type) return false;
  const a = original.entrantA,
    b = original.entrantB;
  if ((a.winner && b.winner) || original.ruling?.winner !== next.ruling?.winner) return false;
  const left = original.ruling
    ? original.ruling.winner === "A"
    : a.winner || (!b.winner && (a.score ?? 0) > (b.score ?? 0));
  return (
    a.score === next.entrantA.score && b.score === next.entrantB.score && left === Boolean(next.entrantA.winner)
  );
}

// Empty drafts may import fully specified series as standalone results. Never
// guess seeds or progression. Existing draws only receive scores for a
// one-to-one pairing whose entrants, series length and dates agree.
export function compareSheet(t: TournamentInput, sheet: ScoreSheet): Comparison {
  if (t.bracket.length === 1 && t.status === "completed") {
    const earlier = missingRounds(t, sheet);
    if (earlier) return earlier;
  }
  const empty = !t.bracket.length;
  const result: Comparison = { empty, candidates: [], agreed: 0, notices: [] };
  const existing = new Map<string, { match: BracketMatch; title: string; first: number }[]>();
  const byName = new Map<string, number | null>();
  const entrants = new Map<number, Participant | null>();
  for (const p of t.participants) {
    const id = archiveId(p);
    if (!id) continue;
    const name = key(p.name);
    byName.set(name, byName.has(name) ? null : id);
    entrants.set(id, entrants.has(id) ? null : p);
  }
  for (const round of t.bracket)
    for (const match of round.matches) {
      const a = byName.get(key(match.entrantA.label)),
        b = byName.get(key(match.entrantB.label));
      if (!a || !b) continue;
      const id = pair(a, b);
      const list = existing.get(id) ?? [];
      list.push({ match, title: round.title, first: a });
      existing.set(id, list);
    }
  const occurrences = new Map<string, number>();
  for (const row of sheet.rows) {
    const id = pair(row[3], row[4]);
    occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
  }
  for (const [i, row] of sheet.rows.entries()) {
    const [day, stage, length, a, b, sa, sb, win, , , , , decision] = row;
    const left = entrants.get(a),
      right = entrants.get(b);
    const skip = (reason: string) => {
      result.notices.push({ reason, row });
    };
    if (t.game !== "aoe2" || isTeam(t) || linkedEventId(t) !== sheet.id) {
      skip("Different event or team format");
      continue;
    }
    if (
      !left ||
      !right ||
      a === b ||
      byName.get(key(left.name)) !== a ||
      byName.get(key(right.name)) !== b ||
      pending(left.name) ||
      pending(right.name)
    ) {
      skip("Check the roster IDs");
      continue;
    }
    if (day && ((t.startDate && day < t.startDate) || (t.endDate && day > t.endDate))) {
      skip("Outside event dates");
      continue;
    }
    if ((win !== a && win !== b) || decision === "other" || (!decision && (win === a ? sa <= sb : sb <= sa))) {
      skip("Unresolved score or decision");
      continue;
    }
    const uid = pair(a, b);
    let match: BracketMatch, title: string, first: number;
    if (empty) {
      if (!stage || !length || length % 2 !== 1 || length > 15 || stage.length > 120 || length < 1) {
        skip("Missing round or best-of length");
        continue;
      }
      first = a;
      match = {
        id: "E" + sheet.id + "-" + (i + 1),
        roundId: "source",
        order: 0,
        bestOf: length,
        entrantA: slot(left),
        entrantB: slot(right),
        status: "pending",
      };
      title = stage;
    } else {
      const pairs = existing.get(uid);
      if (!pairs?.length) {
        skip("No matching pairing");
        continue;
      }
      if (pairs.length !== 1 || occurrences.get(uid) !== 1) {
        const dates = pairs.filter(
          (p) => day && (p.match.playedOn ?? p.match.scheduledAt?.slice(0, 10)) === day,
        );
        if (dates.length === 1 && unchanged(dates[0].match, projection(row, dates[0].match, dates[0].first)))
          result.agreed++;
        else skip("Repeat meeting");
        continue;
      }
      ({ match, title, first } = pairs[0]);
      const scheduled = match.playedOn ?? match.scheduledAt?.slice(0, 10);
      if (scheduled && day && scheduled !== day) {
        skip("Different scheduled day");
        continue;
      }
      if (match.playAll || (length && length !== match.bestOf)) {
        skip("Different series format");
        continue;
      }
    }
    const projected = projection(row, match, first);
    if (unchanged(match, projected)) {
      result.agreed++;
      continue;
    }
    if (
      match.status !== "pending" ||
      match.games?.length ||
      match.ruling ||
      match.entrantA.score != null ||
      match.entrantB.score != null
    ) {
      skip("Already started or scored");
      continue;
    }
    if (
      match.entrantA.from ||
      match.entrantB.from ||
      match.nextMatchId ||
      t.bracket.some(
        (r) =>
          (r.stage && ["group", "swiss", "league"].includes(r.stage)) ||
          r.matches.some((m) => m.entrantA.from?.id === match.id || m.entrantB.from?.id === match.id),
      )
    ) {
      skip("Review linked rounds manually");
      continue;
    }
    if (scoreProblem(projected)) {
      skip("Score doesn’t fit this series");
      continue;
    }
    result.candidates.push({ key: i, row, match: projected, title });
  }
  return result;
}

// A completed page sometimes contains the published final alone. Require
// independent agreement on the dated final before offering the other rounds.
// Keep this path separate from filling a pending or linked draw.
const championship = (name: string | null) => /^(?:grand[- ]?)?finals?$/i.test(name?.trim() ?? "");
function missingRounds(t: TournamentInput, sheet: ScoreSheet): Comparison | undefined {
  const [last] = t.bracket;
  if (
    !championship(last.title) ||
    (last.stage && !["final", "playoffs"].includes(last.stage)) ||
    last.matches.length !== 1 ||
    sheet.placement === "conflict" ||
    sheet.rows.length < 2 ||
    sheet.rows.filter((row) => championship(row[1])).length !== 1
  )
    return;
  const [match] = last.matches;
  const day = match.playedOn ?? match.scheduledAt?.slice(0, 10);
  if (
    !day ||
    match.status !== "completed" ||
    match.playAll ||
    match.group ||
    match.nextMatchId ||
    match.entrantA.from ||
    match.entrantB.from ||
    scoreProblem(match)
  )
    return;
  const archived = compareSheet({ ...t, bracket: [] }, sheet);
  const title = archived.candidates.find((c) => championship(c.title));
  if (!title || title.row[0] !== day || title.match.bestOf !== match.bestOf) return;
  const left = key(match.entrantA.label),
    right = key(match.entrantB.label);
  const a = key(title.match.entrantA.label),
    b = key(title.match.entrantB.label);
  const first = left === a && right === b ? title.row[3] : left === b && right === a ? title.row[4] : undefined;
  if (!first || !unchanged(match, projection(title.row, match, first))) return;
  const candidates: Suggestion[] = [];
  const notices = archived.notices.slice();
  const identity = ({ row, title }: Suggestion) => [row[0], title, pair(row[3], row[4])].join("|");
  const counts = new Map<string, number>();
  for (const item of archived.candidates) counts.set(identity(item), (counts.get(identity(item)) ?? 0) + 1);
  for (const item of archived.candidates) {
    if (item === title) continue;
    const { row } = item;
    if (!row[0] || row[0] > day) notices.push({ reason: "Cannot date this round before the final", row });
    else if (counts.get(identity(item)) !== 1) notices.push({ reason: "Repeat meeting in this stage", row });
    else candidates.push(item);
  }
  if (!candidates.length) return;
  return { empty: false, retainFinal: true, agreed: 1, candidates, notices };
}

export function importSheet(t: TournamentInput, sheet: ScoreSheet, selected: ReadonlySet<number>) {
  const check = compareSheet(t, sheet);
  const changes = check.candidates.filter((c) => selected.has(c.key));
  if (!changes.length || changes.length !== selected.size)
    throw Error("The draw changed. Review these matches again.");
  if (!check.empty && !check.retainFinal) {
    let result = t.bracket;
    for (const c of changes) {
      const { entrantA, entrantB, ruling, playedOn, status } = c.match;
      result = editMatch(result, c.match.id, { entrantA, entrantB, ruling, playedOn, status });
    }
    return result;
  }
  const rounds: BracketRound[] = [];
  const groups = new Map<string, BracketRound>();
  const final = check.retainFinal ? t.bracket[0] : undefined;
  const matchIds = new Set(final?.matches.map((m) => m.id));
  let nextId = 1;
  for (const item of changes.reverse().sort((a, b) => (a.row[0] ?? "").localeCompare(b.row[0] ?? ""))) {
    const { title, match } = item;
    const group = [title, match.bestOf].join("/");
    let round = groups.get(group);
    if (!round || round.matches.length >= 256) {
      if ("stage-" + nextId === final?.id) nextId++;
      round = { id: "stage-" + nextId++, title, bestOf: match.bestOf, matches: [] };
      groups.set(group, round);
      rounds.push(round);
    }
    let id = match.id;
    while (matchIds.has(id)) id = "E" + id;
    matchIds.add(id);
    round.matches.push({ ...match, id, roundId: round.id, order: round.matches.length });
  }
  if (final) rounds.push(final);
  if (rounds.length > 32) throw Error("The selection exceeds 32 rounds. Choose fewer stages.");
  return rounds;
}
