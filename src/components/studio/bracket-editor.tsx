"use client";

import { useState } from "react";
import type { BracketMatch, BracketRound, Participant } from "@/lib/types";

export interface BracketEditorProps {
  rounds: BracketRound[];
  participants: Participant[];
  onChange: (rounds: BracketRound[]) => void;
}

type BracketSize = 4 | 8 | 16;
type EntrantSide = "A" | "B";

const BRACKET_SIZES: readonly BracketSize[] = [4, 8, 16];
const TBD = "TBD";

/** Standard seeding order: slot i receives the participant seeded SEED_ORDER[size][i]. */
const SEED_ORDER: Record<BracketSize, number[]> = {
  4: [1, 4, 2, 3],
  8: [1, 8, 4, 5, 2, 7, 3, 6],
  16: [1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11],
};

const ROUND_TITLES: Record<BracketSize, string[]> = {
  4: ["Semifinals", "Grand Final"],
  8: ["Quarterfinals", "Semifinals", "Grand Final"],
  16: ["Round of 16", "Quarterfinals", "Semifinals", "Grand Final"],
};

const BEST_OF_OPTIONS = [1, 3, 5, 7, 9];

const STATUS_STYLES: Record<BracketMatch["status"], string> = {
  pending: "border-line text-pewter",
  live: "border-crimson text-crimson",
  completed: "border-emerald text-emerald",
};

const fieldClass =
  "rounded-md border border-line bg-ground px-2 py-1 text-sm text-chalk outline-none transition-colors placeholder:text-meta focus:border-ice";
const selectClass =
  "rounded-md border bg-ground px-1.5 py-1 text-xs outline-none transition-colors focus:border-ice";
const buttonClass =
  "rounded-md px-3 py-1.5 text-xs font-semibold text-amber transition-colors hover:bg-amber/10 disabled:cursor-not-allowed disabled:text-pewter/50 disabled:hover:bg-transparent";
const primaryButtonClass =
  "rounded-lg bg-amber px-4 py-2 text-sm font-semibold text-ground transition-colors hover:bg-amber/90";
const confirmDangerButtonClass =
  "rounded-lg bg-crimson px-4 py-2 text-sm font-semibold text-chalk transition-colors hover:bg-crimson/90";
const confirmCancelButtonClass =
  "rounded-lg border border-line px-4 py-2 text-sm font-semibold text-pewter transition-colors hover:border-ice hover:text-chalk";

function seedRank(participant: Participant): number {
  const seed = Number.parseInt(participant.seed ?? "", 10);
  return Number.isNaN(seed) ? Number.MAX_SAFE_INTEGER : seed;
}

export function buildSingleEliminationBracket(
  participants: Participant[],
  size: BracketSize
): BracketRound[] {
  const sorted = [...participants].sort((a, b) => seedRank(a) - seedRank(b));
  const titles = ROUND_TITLES[size];
  const rounds: BracketRound[] = [];
  let matchCount = size / 2;

  for (const [roundIndex, title] of titles.entries()) {
    const roundId = `r${roundIndex + 1}`;
    const isFinal = roundIndex === titles.length - 1;
    const bestOf = isFinal ? 5 : 3;

    const matches: BracketMatch[] = Array.from(
      { length: matchCount },
      (_, index): BracketMatch => {
        const seedA = SEED_ORDER[size][index * 2];
        const seedB = SEED_ORDER[size][index * 2 + 1];
        const entrantA = sorted[seedA - 1];
        const entrantB = sorted[seedB - 1];
        return {
          id: `m-${roundId}-${index + 1}`,
          roundId,
          order: index,
          bestOf,
          status: "pending",
          entrantA: entrantA
            ? {
                label: entrantA.name,
                seed: entrantA.seed ?? String(seedA),
                country: entrantA.country,
                score: null,
              }
            : { label: TBD, score: null },
          entrantB: entrantB
            ? {
                label: entrantB.name,
                seed: entrantB.seed ?? String(seedB),
                country: entrantB.country,
                score: null,
              }
            : { label: TBD, score: null },
          nextMatchId: isFinal
            ? undefined
            : `m-r${roundIndex + 2}-${Math.floor(index / 2) + 1}`,
        };
      }
    );

    rounds.push({ id: roundId, title, bestOf, matches });
    matchCount = Math.max(1, matchCount / 2);
  }

  return rounds;
}

function winningSide(match: BracketMatch): EntrantSide | null {
  const { score: scoreA } = match.entrantA;
  const { score: scoreB } = match.entrantB;
  if (scoreA == null || scoreB == null || scoreA === scoreB) return null;
  return scoreA > scoreB ? "A" : "B";
}

function defaultSize(participantCount: number): BracketSize {
  return (
    BRACKET_SIZES.filter((size) => size <= participantCount).at(-1) ?? 4
  );
}

interface EntrantRowProps {
  side: EntrantSide;
  entrant: BracketMatch["entrantA"];
  onPatch: (patch: Partial<BracketMatch["entrantA"]>) => void;
  onScore: (score: number | null) => void;
}

function EntrantRow({ side, entrant, onPatch, onScore }: EntrantRowProps) {
  const sideLabel = side === "A" ? "Entrant A" : "Entrant B";
  const isWinner = entrant.winner === true;
  return (
    <div
      className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 transition-colors ${
        isWinner ? "border-amber/60 bg-amber/10" : "border-transparent"
      }`}
    >
      <input
        aria-label={`${sideLabel} name`}
        value={entrant.label}
        onChange={(event) => onPatch({ label: event.target.value })}
        placeholder={TBD}
        className={`${fieldClass} min-w-0 flex-1`}
      />
      <input
        aria-label={`${sideLabel} seed`}
        value={entrant.seed ?? ""}
        onChange={(event) => onPatch({ seed: event.target.value })}
        placeholder="#"
        className={`${fieldClass} w-12 text-center`}
      />
      <input
        aria-label={`${sideLabel} score`}
        type="number"
        min={0}
        inputMode="numeric"
        value={entrant.score ?? ""}
        onChange={(event) => {
          const raw = event.target.value;
          const score = Number(raw);
          onScore(raw === "" || !Number.isFinite(score) ? null : Math.max(0, score));
        }}
        className={`${fieldClass} w-14 text-right font-mono tabular-nums`}
      />
    </div>
  );
}

interface MatchCardProps {
  match: BracketMatch;
  nextRoundTitle: string | null;
  onPatch: (patch: Partial<BracketMatch>) => void;
  onScore: (side: EntrantSide, score: number | null) => void;
  onAdvance: () => void;
}

function MatchCard({ match, nextRoundTitle, onPatch, onScore, onAdvance }: MatchCardProps) {
  const side = winningSide(match);
  const winner = side === "A" ? match.entrantA : side === "B" ? match.entrantB : null;

  return (
    <article className="rounded-lg border border-line bg-elevated p-3">
      <header className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-pewter">
          Match {match.order + 1}
        </span>
        <div className="flex gap-1.5">
          <select
            aria-label={`Match ${match.order + 1} status`}
            value={match.status}
            onChange={(event) =>
              onPatch({ status: event.target.value as BracketMatch["status"] })
            }
            className={`${selectClass} ${STATUS_STYLES[match.status]}`}
          >
            <option value="pending">Pending</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
          </select>
          <select
            aria-label={`Match ${match.order + 1} best of`}
            value={match.bestOf}
            onChange={(event) => onPatch({ bestOf: Number(event.target.value) })}
            className={`${selectClass} border-line text-pewter`}
          >
            {BEST_OF_OPTIONS.map((n) => (
              <option key={n} value={n}>
                Bo{n}
              </option>
            ))}
          </select>
        </div>
      </header>

      <div className="space-y-1.5">
        <EntrantRow
          side="A"
          entrant={match.entrantA}
          onPatch={(patch) => onPatch({ entrantA: { ...match.entrantA, ...patch } })}
          onScore={(score) => onScore("A", score)}
        />
        <EntrantRow
          side="B"
          entrant={match.entrantB}
          onPatch={(patch) => onPatch({ entrantB: { ...match.entrantB, ...patch } })}
          onScore={(score) => onScore("B", score)}
        />
      </div>

      <footer className="mt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onAdvance}
          disabled={!winner}
          title={
            winner
              ? `Advance ${winner.label} to the next round`
              : "Enter a decisive score to advance a winner"
          }
          className={buttonClass}
        >
          Advance Winner
        </button>
        <span className="truncate text-xs text-pewter">
          {nextRoundTitle ? `→ ${nextRoundTitle}` : "Final"}
        </span>
      </footer>
    </article>
  );
}

export function BracketEditor({ rounds, participants, onChange }: BracketEditorProps) {
  const [size, setSize] = useState<BracketSize>(defaultSize(participants.length));
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);

  const generate = () => {
    onChange(buildSingleEliminationBracket(participants, size));
    setConfirmOverwrite(false);
  };

  const matchCount = rounds.reduce((sum, round) => sum + round.matches.length, 0);
  const completedCount = rounds.reduce(
    (sum, round) => sum + round.matches.filter((m) => m.status === "completed").length,
    0
  );

  const updateMatch = (
    roundIndex: number,
    matchId: string,
    updater: (match: BracketMatch) => BracketMatch
  ) =>
    onChange(
      rounds.map((round, index) =>
        index !== roundIndex
          ? round
          : { ...round, matches: round.matches.map((m) => (m.id === matchId ? updater(m) : m)) }
      )
    );

  const patchMatch = (roundIndex: number, matchId: string, patch: Partial<BracketMatch>) =>
    updateMatch(roundIndex, matchId, (m) => ({ ...m, ...patch }));

  const setScore = (roundIndex: number, matchId: string, side: EntrantSide, score: number | null) =>
    updateMatch(roundIndex, matchId, (m) => ({
      ...m,
      entrantA: { ...m.entrantA, score: side === "A" ? score : m.entrantA.score, winner: undefined },
      entrantB: { ...m.entrantB, score: side === "B" ? score : m.entrantB.score, winner: undefined },
    }));

  const advanceWinner = (roundIndex: number, match: BracketMatch) => {
    const side = winningSide(match);
    if (!side) return;
    const winner = side === "A" ? match.entrantA : match.entrantB;
    const nextRoundIndex = rounds.findIndex((round) =>
      round.matches.some((m) => m.id === match.nextMatchId)
    );

    onChange(
      rounds.map((round, index) => {
        if (index === roundIndex) {
          return {
            ...round,
            matches: round.matches.map((m) =>
              m.id === match.id
                ? {
                    ...m,
                    status: "completed",
                    entrantA: { ...m.entrantA, winner: side === "A" },
                    entrantB: { ...m.entrantB, winner: side === "B" },
                  }
                : m
            ),
          };
        }
        if (index === nextRoundIndex) {
          return {
            ...round,
            matches: round.matches.map((m) => {
              if (m.id !== match.nextMatchId) return m;
              const carried = { label: winner.label, seed: winner.seed, country: winner.country, score: null };
              return match.order % 2 === 0 ? { ...m, entrantA: carried } : { ...m, entrantB: carried };
            }),
          };
        }
        return round;
      })
    );
  };

  const nextRoundTitle = (match: BracketMatch) =>
    rounds.find((round) => round.matches.some((m) => m.id === match.nextMatchId))?.title ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-card border border-line bg-surface p-4">
        <div>
          <h3 className="text-sm font-semibold text-chalk">Single-elimination bracket</h3>
          <p className="mt-1 font-mono text-xs tabular-nums text-pewter">
            {rounds.length} rounds · {matchCount} matches · {completedCount} completed ·{" "}
            {participants.length} participants
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-pewter">
            Size
            <select
              value={size}
              onChange={(event) => setSize(Number(event.target.value) as BracketSize)}
              className={`${selectClass} border-line text-chalk`}
            >
              {BRACKET_SIZES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {confirmOverwrite ? (
            <div
              role="group"
              aria-label="Overwrite existing bracket?"
              className="flex flex-wrap items-center gap-2"
            >
              <span className="text-sm font-semibold text-chalk">
                Overwrite existing bracket?
              </span>
              <button type="button" onClick={generate} className={confirmDangerButtonClass}>
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmOverwrite(false)}
                className={confirmCancelButtonClass}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (rounds.length > 0) {
                  setConfirmOverwrite(true);
                  return;
                }
                generate();
              }}
              title="Seeds the roster by seed order, fills empty slots with TBD, and links every match to its next match. Replaces the current bracket."
              className={primaryButtonClass}
            >
              Auto-Generate Single-Elimination Bracket
            </button>
          )}
        </div>
      </div>

      {rounds.length === 0 ? (
        <div className="rounded-card border border-dashed border-line bg-surface p-10 text-center">
          <p className="text-sm text-pewter">
            No bracket yet. Add participants, then auto-generate a 4, 8, or 16 slot
            single-elimination bracket.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface p-3">
          <div className="flex min-w-max items-stretch gap-4">
            {rounds.map((round, roundIndex) => (
              <section
                key={round.id}
                className="flex w-72 shrink-0 flex-col rounded-lg border border-line bg-ground p-3"
                aria-label={round.title}
              >
                <h4 className="mb-3 text-xs font-semibold tracking-wide text-pewter uppercase">
                  {round.title}{" "}
                  <span className="font-mono font-normal tabular-nums">· Bo{round.bestOf}</span>
                </h4>
                <div className="flex flex-1 flex-col gap-3" style={{ justifyContent: roundIndex === 0 ? "flex-start" : "space-around" }}>
                  {round.matches.map((match) => (
                    <MatchCard
                      key={match.id}
                      match={match}
                      nextRoundTitle={nextRoundTitle(match)}
                      onPatch={(patch) => patchMatch(roundIndex, match.id, patch)}
                      onScore={(side, score) => setScore(roundIndex, match.id, side, score)}
                      onAdvance={() => advanceWinner(roundIndex, match)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
