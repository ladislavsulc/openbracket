"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useState } from "react";
import { GameLog } from "./game-log";
import { victory } from "@/lib/series-details";
import { ListPlus, Check, Minus, Plus, Radio, RotateCcw, Trash2 } from "lucide-react";
import { byes, pending, sides, scoreProblem, slot, type Side } from "@/lib/studio/bracket";
import type { BracketMatch, TournamentInput } from "@/lib/types";
import { Disclosure, Text, TimeField, Toggle, NumberField } from "./fields";
import { CountryFlag } from "@/components/ui/country-flag";

export function BestOf({
  value,
  label = "Best of",
  onChange,
  fixed = false,
  disabled = false,
}: {
  fixed?: boolean;
  disabled?: boolean;
  value: number;
  label?: string;
  onChange: (v: number) => void;
}) {
  const values = fixed ? Array.from({ length: 15 }, (_, i) => i + 1) : [1, 3, 5, 7, 9, 11, 13, 15];
  if (!values.includes(value)) values.push(value);
  return (
    <NativeSelect
      disabled={disabled}
      size="sm"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {values.map((n) => (
        <NativeSelectOption key={n} value={n}>
          {fixed ? "All " : "Bo"}
          {n}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

export function Scorecard({
  match: m,
  tournament,
  update,
  remove,
}: {
  match: BracketMatch;
  tournament: TournamentInput;
  update: (patch: Partial<BracketMatch>) => void;
  remove?: () => void;
}) {
  const [log, setLog] = useState(false);
  const [decision, setDecision] = useState<"admin" | "forfeit">();
  const players = tournament.participants;
  const target = victory(m);
  const controlled = !!m.games?.length || !!m.ruling;
  const finish = scoreProblem({ ...m, status: "completed" });
  const problem = scoreProblem(m);
  const playable =
    !byes(m) && !sides.some((s) => pending(m[s].label) || m.entrantA.label === m.entrantB.label);
  const hasScore = sides.some((s) => m[s].score != null);
  const scores = (side: Side, value: number | null) => {
    const other = side === "entrantA" ? "entrantB" : "entrantA";
    if (
      value !== null &&
      (!Number.isInteger(value) ||
        value < 0 ||
        value > target ||
        (!!m.playAll && value + (m[other].score ?? 0) > m.bestOf))
    )
      return;
    update({
      [side]: { ...m[side], score: value },
      ...(value !== null && m[other].score == null && !m[side].winner
        ? { [other]: { ...m[other], score: 0 } }
        : {}),
      status: m.status === "completed" ? "pending" : m.status,
    });
  };
  return (
    <section className="st-match" aria-label={"Match " + m.id}>
      <div className="st-match-top">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-pewter">
          {m.id}
          {m.group && " · " + m.group}
        </span>
        <span className="st-match-state" data-state={m.status}>
          {byes(m) ? "Bye" : m.status}
        </span>
        <BestOf
          disabled={controlled}
          fixed={m.playAll}
          value={m.bestOf}
          label={"Best of " + m.id}
          onChange={(bestOf) => update({ bestOf })}
        />
        {remove && (
          <button className="st-icon" aria-label={"Remove match " + m.id} onClick={remove}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {sides.map((side, i) => {
        const entrant = m[side];
        const score = entrant.score;
        const label = (entrant.label || "Side " + (i + 1)) + " in " + m.id;
        const other = m[sides[1 - i]];
        return (
          <div key={side} className="st-score" data-winner={!!entrant.winner}>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {entrant.seed && (
                <span className="max-w-12 truncate font-mono text-xs text-pewter">{entrant.seed}</span>
              )}
              {entrant.country && <CountryFlag code={entrant.country} decorative={false} />}
              <span
                className={"min-w-0 truncate " + (pending(entrant.label) ? "text-pewter" : "font-semibold")}
                title={entrant.label}
              >
                {entrant.label || "TBD"}
              </span>
              {entrant.winner && <Check size={15} className="shrink-0 text-emerald" aria-label="Winner" />}
            </div>
            {!byes(m) && (
              <div className="st-counter">
                <button
                  aria-label={"Subtract game from " + label}
                  disabled={!playable || !score || controlled}
                  onClick={() => scores(side, (score ?? 0) - 1)}
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={target}
                  placeholder="–"
                  value={score ?? ""}
                  disabled={!playable || controlled}
                  aria-label={"Score for " + label}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => scores(side, e.target.value === "" ? null : Number(e.target.value))}
                />
                <button
                  aria-label={"Add game to " + label}
                  disabled={
                    !playable ||
                    controlled ||
                    (m.playAll
                      ? (score ?? 0) + (other.score ?? 0) >= m.bestOf
                      : (score ?? 0) >= target || (other.score === target && (score ?? 0) >= target - 1))
                  }
                  onClick={() => scores(side, (score ?? 0) + 1)}
                >
                  <Plus size={14} />
                </button>
              </div>
            )}
          </div>
        );
      })}
      {problem && !(m.status === "live" && !finish) && <p className="st-error">{problem}</p>}
      {playable && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {m.status !== "completed" ? (
            <>
              <button
                className="st-link"
                disabled={!finish && m.status !== "live"}
                onClick={() => update({ status: m.status === "live" ? "pending" : "live" })}
              >
                <Radio size={15} aria-hidden />
                {m.status === "live" ? "End live status" : "Go live"}
              </button>
              {finish && (
                <span className="st-hint">
                  {m.playAll ? "Play all " : "First to "}
                  {target}
                </span>
              )}
              <button
                disabled={!!finish}
                className="st-button st-small"
                onClick={() => update({ status: "completed" })}
                aria-label={"Finish match " + m.id}
              >
                <Check size={14} aria-hidden />
                Finish match
              </button>
            </>
          ) : (
            <p className="text-sm font-medium text-emerald">
              {m.entrantA.winner
                ? m.entrantA.label + " won"
                : m.entrantB.winner
                  ? m.entrantB.label + " won"
                  : "Draw"}
              {m.ruling && (m.ruling.type === "admin" ? " · Admin decision" : " · Forfeit")}
            </p>
          )}
          {tournament.game === "aoe2" && (
            <button className="st-link" onClick={() => setLog(true)} aria-label={"Game log for " + m.id}>
              <ListPlus size={16} />
              {m.games?.length ? "Edit game log (" + m.games.length + ")" : "Add game details"}
            </button>
          )}
        </div>
      )}
      {log && <GameLog match={m} tournament={tournament} onClose={() => setLog(false)} update={update} />}
      <Disclosure
        label={
          m.scheduledAt && Number.isFinite(Date.parse(m.scheduledAt))
            ? new Date(m.scheduledAt).toISOString().slice(0, 16).replace("T", " ") + " UTC · Details"
            : "Entrants, time & notes"
        }
      >
        <div className="st-two">
          {sides.map((side, i) => {
            const label = "Side " + (i === 0 ? "A" : "B");
            const entrant = m[side];
            if (entrant.from)
              return (
                <div key={side} className="st-hint">
                  {label} · {entrant.from.result} of {entrant.from.id}
                </div>
              );
            return (
              <div key={side} className="st-field">
                <label htmlFor={"line-" + m.id + i}>{label}</label>
                <input
                  id={"line-" + m.id + i}
                  className="st-input"
                  list="studio-bracket-roster"
                  value={entrant.label}
                  maxLength={200}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const p = players.find((p) => p.name === e.target.value);
                    update({ [side]: p ? slot(p) : { label: e.target.value, score: null } });
                  }}
                />
              </div>
            );
          })}
        </div>
        <Text
          type="date"
          label="Played on (UTC)"
          value={m.playedOn}
          onChange={(v) => update({ playedOn: v || undefined })}
          hint="Use the actual match date when only the day is known or the broadcast airs later."
        />
        <TimeField
          label="Match time (UTC)"
          local={false}
          value={m.scheduledAt}
          onChange={(v) =>
            update({ scheduledAt: v || undefined, ...(!v && { broadcastMinutes: undefined }) })
          }
        />
        {m.scheduledAt && !byes(m) && (
          <>
            <Toggle
              label="Show on schedule and calendar"
              checked={m.broadcastMinutes != null}
              onChange={(show) => update({ broadcastMinutes: show ? 90 : undefined })}
            />
            {m.broadcastMinutes != null && (
              <NumberField
                label="Broadcast minutes"
                min={5}
                max={1440}
                value={m.broadcastMinutes}
                onChange={(broadcastMinutes) => {
                  if (Number.isInteger(broadcastMinutes) && broadcastMinutes >= 5 && broadcastMinutes <= 1440)
                    update({ broadcastMinutes });
                }}
                hint="5 to 1,440 minutes"
              />
            )}
          </>
        )}
        <Text
          label="Stream URL"
          value={m.streamUrl}
          maxLength={2000}
          onChange={(v) => update({ streamUrl: v || undefined })}
        />
        <Text
          label="Match note"
          value={m.note}
          maxLength={500}
          onChange={(v) => update({ note: v || undefined })}
        />
        {playable &&
          (m.ruling ? (
            <button
              className="st-link self-start"
              onClick={() => update({ status: "pending", ruling: undefined })}
            >
              Remove ruling
            </button>
          ) : (
            <div className="grid gap-2">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="st-link"
                  onClick={() => setDecision(decision === "forfeit" ? undefined : "forfeit")}
                >
                  Record forfeit
                </button>
                <button
                  type="button"
                  className="st-link"
                  onClick={() => setDecision(decision === "admin" ? undefined : "admin")}
                >
                  Admin decision
                </button>
              </div>
              {decision && (
                <div className="rounded-lg border border-line p-3">
                  <p className="st-hint mb-2">
                    {decision === "forfeit" ? "Award a forfeit win" : "Award an admin win"}. Only played games
                    count in the score.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(["A", "B"] as const).map((side, i) => (
                      <button
                        key={side}
                        type="button"
                        className="st-button"
                        onClick={() => {
                          if (sides.some((s) => m[s].score == null) && hasScore) return;
                          update({ ruling: { type: decision, winner: side }, status: "completed" });
                          setDecision(undefined);
                        }}
                        disabled={sides.some((s) => m[s].score == null) && hasScore}
                      >
                        {m[sides[i]].label} wins
                      </button>
                    ))}
                    <button className="st-link" onClick={() => setDecision(undefined)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        {(hasScore || m.status !== "pending") && !byes(m) && (
          <button
            className="st-link self-start"
            onClick={() => {
              if (m.games?.length && !window.confirm("Reset this score and remove the game log?")) return;
              update({
                games: undefined,
                ruling: undefined,
                playedOn: undefined,
                status: "pending",
                entrantA: { ...m.entrantA, score: null },
                entrantB: { ...m.entrantB, score: null },
              });
            }}
          >
            <RotateCcw size={14} aria-hidden />
            Reset scores
          </button>
        )}
      </Disclosure>
    </section>
  );
}
