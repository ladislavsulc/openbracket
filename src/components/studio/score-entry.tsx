"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ListOrdered, Minus, Plus, Radio, RefreshCw, RotateCcw, Trophy } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { same } from "@/lib/studio/changes";
import { scoreProblem } from "@/lib/studio/bracket";
import { formatSeries, victory } from "@/lib/series-details";
import {
  isFinal,
  scoredMatch,
  scoreApi,
  type Fixture,
  type ScoreSession,
  type Result,
  scopeFor,
  playable,
} from "@/lib/studio/scoring";
import type { TournamentInput, TournamentRecord } from "@/lib/types";
import { Modal } from "./fields";
import { type ScoreAuth, connect, ScoreFailure, scoreMessage } from "./score-connection";

const GameLog = dynamic(() => import("./game-log").then((m) => m.GameLog), {
  loading: () => (
    <p className="st-hint" role="status">
      Opening the game log…
    </p>
  ),
});

// Practice sessions receive only in-memory inputs and a local result handler.
// They cannot carry an edit key or a published tournament revision.
type Props = {
  fixture: Fixture;
  onClose: () => void;
} & (
  | {
      t: TournamentRecord;
      auth: ScoreAuth;
      onChanged: (data: ScoreSession, result?: Result) => void;
      onPractice?: never;
    }
  | {
      t: TournamentInput;
      onPractice: (result: Result) => string | undefined;
      auth?: never;
      onChanged?: never;
    }
);

export function ScoreEntry(props: Props) {
  const {
    t,
    fixture: { match: m, round },
    onClose,
    onChanged,
    onPractice,
  } = props;
  const initial = { matchId: m.id, a: m.entrantA.score ?? 0, b: m.entrantB.score ?? 0, games: m.games };
  const [scores, edit] = useState(initial);
  const [stale, conflict] = useState<ScoreSession>();
  const [log, openLog] = useState(false);
  const [confirm, finish] = useState(false);
  const [error, warn] = useState("");
  const [busy, work] = useState(false);
  const sending = useRef(false);
  const { a, b, games } = scores;
  const final = isFinal(m, a, b);
  const result: Result = { ...scores, status: final ? "completed" : "live" };
  const next = scoredMatch(m, result);
  const problem = scoreProblem(next);
  const dirty = !same(scores, initial);
  const unchanged = !dirty && m.status === "live" && m.entrantA.score != null && m.entrantB.score != null;
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);
  const close = () => {
    if (!busy && (!dirty || window.confirm("Discard the unpublished score?"))) onClose();
  };
  const save = async () => {
    if (sending.current || problem || unchanged || stale) return;
    if (final && !confirm) {
      finish(true);
      return;
    }
    if (props.onPractice) {
      const error = props.onPractice(result);
      if (error) warn(error);
      return;
    }
    const { auth } = props;
    sending.current = true;
    work(true);
    warn("");
    const url = scoreApi(t.slug);
    try {
      const current = await connect<ScoreSession>(url, auth, "POST", { ...result, stamp: props.t.updatedAt });
      props.onChanged(current, result);
    } catch (reason) {
      if (reason instanceof ScoreFailure && reason.status === 412) {
        try {
          const latest = await connect<ScoreSession>(url, auth);
          conflict(latest);
          finish(false);
        } catch (e) {
          warn(scoreMessage(e));
        }
      } else warn(scoreMessage(reason));
    } finally {
      sending.current = false;
      work(false);
    }
  };
  const current = stale?.tournament.bracket.flatMap((r) => r.matches).find((match) => match.id === m.id);
  const safe =
    stale &&
    current &&
    playable(current) &&
    scopeFor(stale.tournament, current) === scopeFor(t, m) &&
    current.status === m.status &&
    current.entrantA.score === m.entrantA.score &&
    current.entrantB.score === m.entrantB.score &&
    same(m.games, current.games);
  return (
    <Modal title={(onPractice ? "Practice · " : "") + round + " · " + m.id} onClose={close}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-pewter">
        <span>
          {formatSeries(m)} · {m.playAll ? "Play all games" : "First to " + victory(m)}
        </span>
        <span>
          {m.status === "live"
            ? (onPractice ? "Practice score " : "Published ") +
              (m.entrantA.score ?? 0) +
              "–" +
              (m.entrantB.score ?? 0)
            : confirm
              ? "Check final score"
              : dirty
                ? "In progress"
                : "Ready to start"}
        </span>
      </div>
      <div className="divide-y divide-line border-y border-line">
        {(["a", "b"] as const).map((key) => {
          const side = key === "a" ? m.entrantA : m.entrantB;
          const count = scores[key];
          const locked = !!games?.length || busy || !!stale;
          const step = (delta: number) => {
            finish(false);
            warn("");
            edit({ ...scores, [key]: count + delta });
          };
          return (
            <div key={key} className="flex flex-wrap items-center justify-between gap-3 py-5">
              <div className="flex min-w-0 flex-1 basis-24 items-center gap-2">
                {side.country && <CountryFlag code={side.country} />}
                <strong className="font-display min-w-0 text-lg leading-tight [overflow-wrap:anywhere]">
                  {side.label}
                </strong>
              </div>
              <div className="desk-buttons">
                <button
                  type="button"
                  disabled={locked || count === 0}
                  onClick={() => step(-1)}
                  aria-label={"Subtract game from " + side.label}
                >
                  <Minus size={19} />
                </button>
                <output className="font-display" aria-label={side.label + " score"}>
                  {count}
                </output>
                <button
                  type="button"
                  disabled={locked || final || count >= victory(m) || a + b >= m.bestOf}
                  onClick={() => step(1)}
                  aria-label={"Add game to " + side.label}
                >
                  <Plus size={19} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {t.game === "aoe2" && !stale && (
        <div>
          <button className="st-button" type="button" disabled={busy} onClick={() => openLog(true)}>
            <ListOrdered size={16} /> {games?.length ? "Edit game log (" + games.length + ")" : "Add game log"}
          </button>
          <p className="st-hint mt-2">
            {games?.length
              ? "Change the game log to adjust the score."
              : "Optional. Log maps, civilizations, times and replays."}
          </p>
        </div>
      )}
      {log && (
        <GameLog
          match={next}
          tournament={t}
          onClose={() => openLog(false)}
          preserveLog={!!m.games?.length}
          update={(patch) => {
            finish(false);
            warn("");
            edit({
              ...scores,
              a: patch.entrantA?.score ?? a,
              b: patch.entrantB?.score ?? b,
              games: patch.games,
            });
          }}
        />
      )}
      {stale && onChanged ? (
        <div className="st-warning" role="alert">
          <h3 className="font-semibold">
            {safe ? "Another match or event detail changed" : "The published result changed"}
          </h3>
          <p className="my-2 text-sm">
            Your score is still {a}–{b}.{" "}
            {current
              ? "The latest draw has " +
                current.entrantA.label +
                " " +
                (current.entrantA.score ?? "–") +
                " : " +
                (current.entrantB.score ?? "–") +
                " " +
                current.entrantB.label +
                "."
              : "The match was removed."}{" "}
            Nothing was overwritten.
          </p>
          <div className="flex flex-wrap gap-2">
            {safe && (
              <button
                className="st-button"
                onClick={() => {
                  onChanged(stale);
                  conflict(undefined);
                }}
              >
                Keep my score for review
              </button>
            )}
            <button
              className="st-button"
              onClick={() => {
                onChanged(stale);
                onClose();
              }}
            >
              <RefreshCw size={15} /> Load latest draw
            </button>
          </div>
        </div>
      ) : (
        <>
          {confirm && (
            <div className="st-notice" role="status">
              <Trophy className="shrink-0 text-amber" size={18} aria-hidden />
              <p className="text-sm leading-6">
                <strong>
                  {a === b ? "Draw" : (a > b ? m.entrantA.label : m.entrantB.label) + " wins"} · {a}–{b}
                </strong>
                <br />
                {onPractice
                  ? m.nextMatchId
                    ? "The winner will advance in this practice draw only."
                    : "This decides the practice tournament. Nothing will go public."
                  : "This publishes the result and updates linked rounds. Later corrections require an organizer in Studio."}
              </p>
            </div>
          )}
          {problem && (
            <p className="st-error" role="alert">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              className="st-link min-h-10"
              disabled={!dirty || busy}
              onClick={() => {
                edit(initial);
                finish(false);
                warn("");
              }}
            >
              <RotateCcw size={15} />
              Reset
            </button>
            <button
              className="st-button st-primary grow sm:grow-0"
              disabled={busy || !!problem || unchanged}
              onClick={save}
            >
              {busy ? (
                "Publishing…"
              ) : final ? (
                confirm ? (
                  <>
                    <Check size={17} />
                    {onPractice ? "Confirm practice score" : "Confirm final score"}
                  </>
                ) : (
                  <>
                    Review result <ArrowRight size={17} />
                  </>
                )
              ) : (
                <>
                  <Radio size={16} />
                  {m.status === "pending" && !a && !b
                    ? "Start match"
                    : onPractice
                      ? "Update practice score"
                      : "Publish live score"}
                </>
              )}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
