"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, GitFork, Plus, RotateCcw, Trash2 } from "lucide-react";
import { groupPlaces, recommendedGroups, swissDays, swissPlaces } from "@/lib/studio/format-guide";
import { BroadcastTools } from "./broadcast-planner";
import { SourceScores } from "./source-scores";
import { Standings } from "@/components/bracket/standings";
import {
  buildDraw,
  byes,
  defaults,
  editMatch,
  playoffs,
  slot,
  standings,
  swissRound,
} from "@/lib/studio/bracket";
import { TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import type { BracketMatch, BracketRound } from "@/lib/types";
import { Heading, Modal, Text, Toggle, Disclosure, type EditorProps } from "./fields";
import { BestOf, Scorecard } from "./scorecard";

const ResultSheet = dynamic(() => import("./result-sheet"), {
  loading: () => <p role="status">Opening score sheet…</p>,
});

export function BracketEditor({ data: d, change }: EditorProps) {
  const rounds = d.bracket;
  const [sheet, setSheet] = useState(false);
  const [applied, setApplied] = useState<{ bracket: BracketRound[]; count: number }>();
  const [selected, select] = useState(() =>
    Math.max(
      0,
      rounds.findIndex((r) => r.matches.some((m) => m.status === "live")),
    ),
  );
  const [config, setConfig] = useState(() => ({
    ...defaults,
    groups: recommendedGroups(d.participants.length || d.participantCount),
  }));
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"generate" | "playoffs" | null>(null);
  const [places, setPlaces] = useState(d.format === "swiss-playoffs" ? 4 : 2);
  const [filter, setFilter] = useState("");
  const [problem, setProblem] = useState("");
  const [limit, setLimit] = useState(24);
  const [liveOnly, setLiveOnly] = useState(false);
  const i = Math.max(0, Math.min(selected, rounds.length - 1));
  const current = rounds[i];
  const matches = rounds.flatMap((r) => r.matches);
  const league = d.format === "round-robin" || d.format === "groups-playoffs";
  const knockouts = d.format === "single-elimination" || d.format === "double-elimination";
  const slots = Math.max(0, d.participantCount - d.participants.length);
  const options = {
    ...config,
    playAll: mode !== "playoffs" && league && config.playAll,
    openSlots: knockouts && (open || !d.participants.length) ? slots : 0,
  };
  const groupStage = rounds.length > 0 && rounds.every((r) => r.stage === "group" || r.stage === "swiss");
  const allDone = matches.every((m) => m.status === "completed");
  const count = matches.filter((m) => !byes(m)).length;
  const finished = matches.filter((m) => !byes(m) && m.status === "completed").length;
  function show(index: number) {
    select(index);
    setLimit(24);
    setProblem("");
    setFilter("");
    setLiveOnly(false);
  }
  function generate() {
    try {
      const result =
        mode === "playoffs"
          ? [...rounds, ...playoffs(rounds, options, places)]
          : buildDraw(d.participants, d.format, options);
      change({ bracket: result });
      show(mode === "playoffs" ? rounds.length : 0);
      setMode(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  function modify(m: BracketMatch, patch: Partial<BracketMatch>) {
    let next = editMatch(rounds, m.id, patch);
    const roundIndex = rounds.findIndex((r) => r.id === m.roundId);
    const existing = rounds[roundIndex];
    const nextMatch = next[roundIndex].matches.find((n) => n.id === m.id)!;
    if (
      m.games?.length &&
      !nextMatch.games?.length &&
      (m.entrantA.label !== nextMatch.entrantA.label || m.entrantB.label !== nextMatch.entrantB.label) &&
      !window.confirm("Changing an entrant clears this match’s scores and game log. Continue?")
    )
      return;
    const updatedResult =
      nextMatch.ruling?.winner !== m.ruling?.winner ||
      nextMatch.status !== m.status ||
      nextMatch.entrantA.score !== m.entrantA.score ||
      nextMatch.entrantB.score !== m.entrantB.score ||
      nextMatch.entrantA.label !== m.entrantA.label ||
      nextMatch.entrantB.label !== m.entrantB.label;
    if (updatedResult && existing.stage === "swiss" && roundIndex < rounds.length - 1)
      next = next.slice(0, roundIndex + 1);
    else if (updatedResult && existing.stage === "group") next = next.filter((r) => r.stage !== "playoffs");
    const affected = rounds
      .slice(roundIndex + 1)
      .flatMap((r, j) =>
        r.matches.filter(
          (match, k) =>
            match.status !== "pending" &&
            next[roundIndex + 1 + j]?.matches[k]?.status !== match.status &&
            !byes(match),
        ),
      );
    if (
      (affected.length || next.length < rounds.length) &&
      !window.confirm(
        "This change resets dependent results or pairings in later rounds. Continue? You can undo it before publishing.",
      )
    )
      return;
    const text =
      patch.note !== undefined ||
      patch.streamUrl !== undefined ||
      (patch.entrantA && m.entrantA.label !== patch.entrantA.label) ||
      (patch.entrantB && m.entrantB.label !== patch.entrantB.label);
    change({ bracket: next }, text ? m.id + Object.keys(patch)[0] : undefined);
  }
  const createMatch = (id: string, order: number, bestOf: number): BracketMatch => ({
    id: "M-" + crypto.randomUUID().slice(0, 8),
    order,
    roundId: id,
    bestOf,
    entrantA: slot(),
    entrantB: slot(),
    status: "pending",
  });
  function addRound() {
    const id = "rd-" + crypto.randomUUID().slice(0, 8);
    change({
      bracket: [
        ...rounds,
        {
          id,
          title: "Round " + (rounds.length + 1),
          bestOf: config.bestOf,
          matches: [createMatch(id, 0, config.bestOf)],
        },
      ],
    });
    show(rounds.length);
  }
  function updateRound(patch: Partial<BracketRound>, group?: string) {
    change({ bracket: rounds.map((r, j) => (i === j ? { ...r, ...patch } : r)) }, group);
  }
  const creating = !rounds.length || mode === "generate";
  const configuration = (
    <div className="st-stack">
      {creating && league && (
        <Toggle
          label="Play a fixed number of games in every group or league series"
          checked={!!config.playAll}
          onChange={(playAll) => setConfig({ ...config, playAll, bestOf: playAll ? 2 : 3 })}
        />
      )}
      <div className="st-two">
        <label className="st-inline-label">
          Series{" "}
          <BestOf
            fixed={creating && !!options.playAll}
            label="Series length"
            value={config.bestOf}
            onChange={(bestOf) => setConfig({ ...config, bestOf })}
          />
        </label>
        {d.format !== "round-robin" && (
          <label className="st-inline-label">
            Final{" "}
            <BestOf
              label="Final length"
              value={config.finalBestOf}
              onChange={(finalBestOf) => setConfig({ ...config, finalBestOf })}
            />
          </label>
        )}
        {creating && d.format === "groups-playoffs" && (
          <label className="st-inline-label">
            Groups
            <NativeSelect
              size="sm"
              value={config.groups}
              onChange={(e) => setConfig({ ...config, groups: Number(e.target.value) })}
            >
              {[2, 4, 8, 16].map((k) => (
                <NativeSelectOption key={k}>{k}</NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        )}
        {mode === "playoffs" && (
          <label className="st-inline-label">
            Advance per table
            <NativeSelect size="sm" value={places} onChange={(e) => setPlaces(Number(e.target.value))}>
              {[1, 2, 4, 8, 16, 32, 64].map((k) => (
                <NativeSelectOption key={k}>{k}</NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        )}
      </div>
      {creating && knockouts && slots > 0 && (
        <Toggle
          label={"Reserve " + slots + " open places as TBD"}
          checked={open || !d.participants.length}
          disabled={!d.participants.length}
          onChange={setOpen}
        />
      )}
      {mode === "playoffs" && (
        <p className="st-hint">Check the standings and tiebreaks before drawing the knockout stage.</p>
      )}
      {creating && (
        <p className="st-hint">
          {d.participants.length} listed · {d.participants.filter((p) => !p.confirmed).length} pending
          confirmation. All listed entrants are included.
          {knockouts && " Empty places outside the selected field become byes."}
          {d.format === "double-elimination" && " The grand final is a single series, without a reset."}
          {options.playAll && " Draws earn each side half a point."}
          {d.format === "groups-playoffs" &&
            " Groups use snake seeding. Add playoffs after the last group match."}
          {d.format === "swiss-playoffs" && " Add a new round after each set of results."}
          {d.format === "swiss-playoffs" &&
            d.participants.length >= 4 &&
            ` Try ${swissDays(d.participants.length)} rounds, then a top ${swissPlaces(d.participants.length)} playoff.`}
        </p>
      )}
      {problem && (
        <p role="alert" className="st-error">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button className="st-button st-primary" onClick={generate}>
          <GitFork size={16} aria-hidden />
          {mode === "playoffs" ? "Add playoffs" : rounds.length ? "Replace draw" : "Generate draw"}
        </button>
        {!rounds.length && (
          <button className="st-button" onClick={addRound}>
            <Plus size={15} aria-hidden />
            Build manually
          </button>
        )}
      </div>
    </div>
  );
  const filtered = !!filter || liveOnly;
  const shown = (filtered ? matches : (current?.matches ?? [])).filter(
    (m) =>
      (!liveOnly || m.status === "live") &&
      (!filter ||
        [m.entrantA.label, m.entrantB.label, m.group, m.id]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase())),
  );
  const incoming = new Set(
    matches.flatMap((m) => [m.nextMatchId, m.entrantA.from?.id, m.entrantB.from?.id].filter(Boolean)),
  );
  return (
    <div id="st-bracket" className="st-stack">
      <datalist id="studio-bracket-roster">
        <NativeSelectOption value="TBD" />
        <NativeSelectOption value="BYE" />
        {d.participants.map((p) => (
          <NativeSelectOption value={p.name} key={p.id} />
        ))}
      </datalist>
      <Heading title="Bracket & scores">
        {rounds.length
          ? "Finish a match to advance its winner. Changes stay private until you publish."
          : "Create a seeded draw or add individual rounds. You can also publish without a draw."}
      </Heading>
      <SourceScores data={d} change={change} />
      {!current ? (
        <div className="st-block st-stack">
          <h3>{TOURNAMENT_FORMAT_LABEL[d.format]}</h3>
          {configuration}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-pewter">
              <strong className="text-chalk">
                {finished} / {count}
              </strong>{" "}
              matches complete · {rounds.length} rounds
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button type="button" className="st-link" onClick={() => setSheet(true)}>
                <FileSpreadsheet size={16} aria-hidden />
                Score sheet
              </button>
              <button
                className="st-link"
                onClick={() => {
                  setProblem("");
                  setMode("generate");
                }}
              >
                <RotateCcw size={15} aria-hidden />
                Rebuild draw
              </button>
            </div>
          </div>
          {sheet && (
            <ResultSheet
              data={d}
              close={() => setSheet(false)}
              apply={(bracket, count) => {
                change({ bracket });
                setApplied({ bracket, count });
                setSheet(false);
                show(
                  Math.max(
                    0,
                    bracket.findIndex((r) => r.matches.some((m) => m.status !== "completed")),
                  ),
                );
              }}
            />
          )}
          {applied?.bracket === rounds && (
            <p className="st-hint" role="status">
              Applied {applied.count} {applied.count === 1 ? "result" : "results"} to your draft. Review the
              draw or undo the batch before publishing.
            </p>
          )}
          <BroadcastTools data={d} change={change} bracket />
          {(rounds[0].stage === "league" || rounds[0].stage === "swiss" || rounds[0].stage === "group") && (
            <Disclosure label="Standings & tiebreaks">
              <Standings rounds={rounds} />
            </Disclosure>
          )}
          {groupStage && (
            <div className="flex flex-wrap items-center gap-3">
              {rounds[0].stage === "swiss" && (
                <button
                  className="st-button"
                  disabled={!allDone}
                  onClick={() => {
                    try {
                      change({ bracket: [...rounds, swissRound(d.participants, rounds, config.bestOf)] });
                      show(rounds.length);
                    } catch (e) {
                      setProblem((e as Error).message);
                    }
                  }}
                >
                  Pair next Swiss round
                </button>
              )}
              <button
                className="st-button"
                disabled={!allDone}
                onClick={() => {
                  const groups = standings(rounds);
                  const smallest = Math.min(...groups.map((group) => group.rows.length));
                  setProblem("");
                  setMode("playoffs");
                  setPlaces(groups.length > 1 ? groupPlaces(smallest) : swissPlaces(smallest));
                  if (config.bestOf % 2 === 0) setConfig({ ...config, bestOf: defaults.bestOf });
                }}
              >
                Draw playoffs
              </button>
              {!allDone && <p className="st-hint">Finish this stage to continue.</p>}
            </div>
          )}
          {problem && !mode && <p className="st-error">{problem}</p>}
          <div className="flex items-center gap-2">
            <input
              type="search"
              aria-label="Find a match"
              placeholder="Player or match"
              title="Find a player or match in any round"
              className="st-input min-w-0 flex-1"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setLimit(24);
              }}
            />
            <button aria-pressed={liveOnly} className="st-button" onClick={() => setLiveOnly(!liveOnly)}>
              Live only
            </button>
          </div>
          {!filtered && (
            <>
              <div className="flex items-center gap-1">
                <button
                  className="st-icon"
                  aria-label="Previous round"
                  disabled={!i}
                  onClick={() => show(i - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <NativeSelect
                  className="flex-1"
                  aria-label="Current round"
                  value={i}
                  onChange={(e) => show(Number(e.target.value))}
                >
                  {rounds.map((r, j) => (
                    <NativeSelectOption key={r.id} value={j}>
                      {j + 1}. {r.title} · {r.matches.filter((m) => m.status === "completed").length}/
                      {r.matches.length}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <button
                  className="st-icon"
                  aria-label="Next round"
                  disabled={i === rounds.length - 1}
                  onClick={() => show(i + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
              <Disclosure label="Round settings" key={current.id}>
                <div className="st-two">
                  <Text
                    label="Round name"
                    maxLength={120}
                    value={current.title}
                    onChange={(title) => updateRound({ title }, current.id + "title")}
                  />
                  <Text
                    label="Date label"
                    maxLength={120}
                    value={current.dateLabel}
                    onChange={(dateLabel) => updateRound({ dateLabel }, current.id + "date")}
                  />
                </div>
                <label className="st-inline-label">
                  Length for unplayed matches{" "}
                  <BestOf
                    fixed={current.matches.some((m) => m.playAll)}
                    value={current.bestOf}
                    onChange={(bestOf) =>
                      updateRound({
                        bestOf,
                        matches: current.matches.map((m) =>
                          m.status === "pending" && m.entrantA.score == null && m.entrantB.score == null
                            ? { ...m, bestOf }
                            : m,
                        ),
                      })
                    }
                  />
                </label>
                {!current.stage && !current.matches.some((m) => incoming.has(m.id) || m.nextMatchId) && (
                  <button
                    className="st-link"
                    onClick={() => {
                      if (window.confirm("Remove this round and all its results?")) {
                        change({ bracket: rounds.filter((_, k) => i !== k) });
                        show(Math.max(0, i - 1));
                      }
                    }}
                  >
                    <Trash2 size={14} aria-hidden />
                    Remove round
                  </button>
                )}
              </Disclosure>
            </>
          )}
          <div className="st-stack">
            {shown.slice(0, limit).map((m) => (
              <Scorecard
                key={m.id}
                match={m}
                tournament={d}
                update={(patch) => modify(m, patch)}
                remove={
                  !filtered &&
                  !current.stage &&
                  !incoming.has(m.id) &&
                  !m.nextMatchId &&
                  !m.entrantA.from &&
                  !m.entrantB.from
                    ? () => {
                        if (m.status === "pending" || window.confirm("Remove this match and its result?"))
                          updateRound({ matches: current.matches.filter((other) => other.id !== m.id) });
                      }
                    : undefined
                }
              />
            ))}
            {!shown.length && (
              <p className="st-hint">
                {filtered
                  ? "No matches found. Try another name or clear the filter."
                  : "Add a match to this round."}
              </p>
            )}
            {shown.length > limit && (
              <button className="st-link" onClick={() => setLimit(limit + 24)}>
                Show more matches
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!filtered && !current.stage && (
              <button
                className="st-button"
                disabled={current.matches.length >= 256}
                onClick={() =>
                  updateRound({
                    matches: [
                      ...current.matches,
                      createMatch(
                        current.id,
                        Math.max(-1, ...current.matches.map((m) => m.order)) + 1,
                        current.bestOf,
                      ),
                    ],
                  })
                }
              >
                <Plus size={16} aria-hidden />
                Add match
              </button>
            )}
            <button className="st-link" disabled={rounds.length >= 32} onClick={addRound}>
              <Plus size={16} aria-hidden />
              Add manual round
            </button>
            <button
              className="st-link ml-auto"
              onClick={() => {
                if (
                  window.confirm(
                    "Clear all rounds and results in this draft? You can undo before publishing.",
                  )
                ) {
                  change({ bracket: [] });
                  show(0);
                }
              }}
            >
              Clear draw
            </button>
          </div>
        </>
      )}
      {mode && (
        <Modal
          title={mode === "playoffs" ? "Draw playoffs" : "Rebuild draw"}
          onClose={() => {
            setMode(null);
            setProblem("");
          }}
        >
          {mode === "generate" && (
            <p className="text-sm text-amber">
              This will replace {rounds.length} rounds and {finished} results with a new{" "}
              {TOURNAMENT_FORMAT_LABEL[d.format].toLowerCase()} draw.
            </p>
          )}
          {configuration}
        </Modal>
      )}
    </div>
  );
}
