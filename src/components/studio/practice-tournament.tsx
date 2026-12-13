"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronRight,
  Eye,
  LockKeyhole,
  RotateCcw,
  Trophy,
  Undo2,
} from "lucide-react";
import { knockout, pending, sides } from "@/lib/studio/bracket";
import {
  advanceResult,
  fixtureList,
  matchLabel,
  playable,
  type Fixture,
  type Result,
} from "@/lib/studio/scoring";
import { quickSetupLink } from "@/lib/studio/policy";
import { victory } from "@/lib/series-details";
import type { TournamentInput } from "@/lib/types";
import { useInteractive } from "@/components/aoe2/directory";
import "./studio.css";
import "./score-desk.css";
import "./practice.css";

const waiting = () => (
  <p role="status" className="st-notice mt-3">
    Opening…
  </p>
);
const ScoreEntry = dynamic(() => import("./score-entry").then((m) => m.ScoreEntry), { loading: waiting });
const Preview = dynamic(() => import("./preview").then((m) => m.Preview), { loading: waiting });

function Match({ fixture, position, open }: { fixture: Fixture; position: number; open?: () => void }) {
  const m = fixture.match;
  const live = m.status === "live";
  const finished = m.status === "completed";
  const content = (
    <>
      <div className="practice-match-label">
        <span>{position === 2 ? "Grand final" : "Semifinal " + (position + 1)}</span>
        <span className={live ? "text-emerald" : "text-pewter"}>
          {live ? "Live" : finished ? "Final score" : "Best of " + m.bestOf}
        </span>
      </div>
      {sides.map((side, i) => {
        const p = m[side];
        const unknown = pending(p.label);
        return (
          <div key={side} className="practice-slot" data-won={!!p.winner}>
            <span className="font-mono text-xs text-pewter">{unknown ? "–" : p.seed}</span>
            <span className={unknown ? "text-sm text-pewter" : "font-semibold"}>
              {unknown ? "Winner of semifinal " + (i + 1) : p.label}
            </span>
            {p.winner && <Check size={16} aria-label="Winner" />}
            <span className="font-mono tabular-nums">{p.score ?? "–"}</span>
          </div>
        );
      })}
      {open && (
        <span className="mt-1 flex items-center justify-end gap-1 text-[13px] font-medium text-amber">
          {live ? "Update score" : "Score match"} <ChevronRight size={14} aria-hidden />
        </span>
      )}
    </>
  );
  return open ? (
    <button
      className="practice-match"
      aria-label={(live ? "Update score for " : "Score match ") + matchLabel(m)}
      onClick={open}
    >
      {content}
    </button>
  ) : (
    <div className="practice-match">{content}</div>
  );
}

// This rehearsal deliberately has no storage or API client. Reloading starts
// a new example. A quick setup link opens the user's own separate form.
export function PracticeTournament({ sample }: { sample: TournamentInput }) {
  const ready = useInteractive();
  const [roster, reorder] = useState(sample.participants);
  const [history, setHistory] = useState<TournamentInput["bracket"][]>([]);
  const [selected, choose] = useState<string>();
  const [preview, showPreview] = useState(false);
  const [message, announce] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const started = history.length > 0;
  const bracket = history.at(-1) ?? knockout(roster);
  const final = bracket[1].matches[0];
  const winner = [final.entrantA, final.entrantB].find((p) => p.winner);
  const tournament: TournamentInput = {
    ...sample,
    summary:
      "Four players compete on seven maps. Each semifinal is best of three. The two winners meet in a best-of-five final.",
    participants: roster,
    bracket,
    status: winner ? "completed" : started ? "live" : "upcoming",
  };
  const fixtures = fixtureList(tournament);
  const active = fixtures.find((f) => f.match.id === selected);
  const next =
    fixtures.find((f) => f.match.status === "live" && playable(f.match)) ??
    fixtures.find((f) => playable(f.match));
  const count = fixtures.filter((f) => f.match.status === "completed").length;
  const step = !started ? 0 : winner ? 3 : count < 2 ? 1 : 2;

  function guide() {
    requestAnimationFrame(() => {
      const node = heading.current;
      node?.focus({ preventScroll: true });
      if (
        node &&
        (node.getBoundingClientRect().top < 72 || node.getBoundingClientRect().bottom > window.innerHeight)
      )
        node.scrollIntoView({ block: "start" });
    });
  }
  function move(from: number, to: number, control: HTMLButtonElement) {
    const copy = roster.slice();
    const [player] = copy.splice(from, 1);
    copy.splice(to, 0, player);
    reorder(copy.map((p, i) => ({ ...p, seed: String(i + 1) })));
    // Preserve keyboard focus when a keyed row moves. At the boundary the
    // selected direction becomes disabled, so use the remaining control.
    requestAnimationFrame(() => {
      const target = control.disabled
        ? control.closest("li")?.querySelector<HTMLButtonElement>("button:enabled")
        : control;
      target?.focus({ preventScroll: true });
    });
    announce(player.name + " is now seed " + (to + 1) + " and faces " + copy[3 - to].name + ".");
  }
  function apply(result: Result) {
    if (!active) return "Choose a match first.";
    const changed = advanceResult(tournament, active.match, result);
    if (!changed.bracket) return changed.error;
    const updated = changed.bracket.flatMap((r) => r.matches).find((m) => m.id === result.matchId)!;
    const name = updated.entrantA.winner ? updated.entrantA.label : updated.entrantB.label;
    announce(
      result.status === "live"
        ? "Practice score updated to " + result.a + "–" + result.b + "."
        : name + (updated.nextMatchId ? " advances to the final." : " wins the Valley Cup."),
    );
    setHistory([...history, changed.bracket]);
    choose(undefined);
    guide();
    return undefined;
  }
  function reset() {
    choose(undefined);
    setHistory([]);
    reorder(sample.participants);
    announce("Practice reset. You can change the seeds again.");
    guide();
  }
  const action = next && next.match;
  const label = !started
    ? "Seed the players"
    : winner
      ? winner.label + " wins the Valley Cup"
      : count < 2
        ? "Score the semifinals"
        : "Decide the final";
  const description = !started
    ? "The top seed plays fourth. Second plays third. Move a player to change the draw, or keep these pairings."
    : winner
      ? "The bracket is complete. Preview the page, undo a score or start your own tournament with a fresh roster."
      : action && action.status === "live"
        ? "The match is live in this example. Add games until one player wins " +
          victory(action) +
          ", then confirm the result."
        : count < 2
          ? "Use + to add games. First to two wins. Review and confirm the score to advance the winner."
          : "Both winners advanced automatically. First to three wins the final. You can also log individual maps and civilizations.";

  return (
    <div className="site-width st-shell practice-page">
      <a className="inline-flex items-center gap-2 text-sm text-pewter hover:text-amber" href="/organizers">
        <ArrowLeft size={15} aria-hidden /> Organizer workspace
      </a>
      <header className="practice-banner">
        <h1 className="font-display font-bold">Practice tournament</h1>
        <p className="mt-2 text-sm leading-6 text-pewter">
          <LockKeyhole className="mr-1 inline" size={15} aria-hidden />
          Nothing is published. Reload to start over.
        </p>
      </header>
      <div className="practice-workspace">
        <div>
          <ol className="practice-progress" aria-label="Practice steps">
            {["Seeds", "Semifinals", "Final"].map((item, i) => (
              <li key={item} aria-current={step === i ? "step" : undefined} data-done={step > i}>
                {step > i ? <Check size={14} aria-label="Done" /> : i + 1} {item}
              </li>
            ))}
          </ol>
          <h2 className="practice-heading" tabIndex={-1} ref={heading}>
            {label}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-pewter">{description}</p>
          <p
            aria-live="polite"
            className={
              started && !winner && history.length > 1 ? "mt-2 text-sm leading-5 text-emerald" : "sr-only"
            }
          >
            {message}
          </p>
          <div className="mt-4">
            {!started && (
              <ol className="practice-seeds" aria-label="Seed order">
                {roster.map((p, i) => (
                  <li key={p.id}>
                    <span className="font-mono text-sm text-pewter">{i + 1}</span>
                    <span className="min-w-0 flex-1 font-semibold">{p.name}</span>
                    <span className="practice-opponent">vs {roster[3 - i].name}</span>
                    <button
                      disabled={!ready || !i}
                      aria-label={"Move " + p.name + " up"}
                      onClick={(e) => move(i, i - 1, e.currentTarget)}
                      className="st-icon"
                    >
                      <ArrowUp size={17} aria-hidden />
                    </button>
                    <button
                      disabled={!ready || i === 3}
                      aria-label={"Move " + p.name + " down"}
                      onClick={(e) => move(i, i + 1, e.currentTarget)}
                      className="st-icon"
                    >
                      <ArrowDown size={17} aria-hidden />
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {started && action && (
              <div className="practice-next">
                <div className="mb-1.5 text-sm text-pewter">
                  {action.status === "live" ? "Live practice score" : "Up next"} · Best of {action.bestOf}
                </div>
                <div className="font-display flex flex-wrap items-baseline gap-2 text-xl font-semibold">
                  {action.entrantA.label}
                  <span className="text-sm text-pewter">
                    {action.status === "live"
                      ? (action.entrantA.score ?? 0) + "–" + (action.entrantB.score ?? 0)
                      : "vs"}
                  </span>
                  {action.entrantB.label}
                </div>
              </div>
            )}
            {winner && (
              <div className="practice-next flex items-center gap-3">
                <Trophy className="text-amber" size={28} aria-hidden />
                <strong>
                  {final.entrantA.label} {final.entrantA.score}–{final.entrantB.score} {final.entrantB.label}
                </strong>
              </div>
            )}
          </div>
          <div className="mt-4 grid gap-2.5">
            {!started ? (
              <button
                className="st-button st-primary"
                disabled={!ready}
                onClick={() => {
                  setHistory([bracket]);
                  announce("Draw ready. Both semifinals are open.");
                  guide();
                }}
              >
                Start semifinals <ArrowRight size={17} aria-hidden />
              </button>
            ) : action ? (
              <button className="st-button st-primary" onClick={() => choose(action.id)}>
                {action.status === "live"
                  ? "Update score"
                  : count < 2
                    ? "Score semifinal " + (fixtures.indexOf(next) + 1)
                    : "Score the final"}{" "}
                <ArrowRight size={17} aria-hidden />
              </button>
            ) : (
              <a className="st-button st-primary" href={quickSetupLink}>
                Create my tournament <ArrowRight size={17} aria-hidden />
              </a>
            )}
            <button className="st-button" disabled={!ready} onClick={() => showPreview(true)}>
              <Eye size={17} aria-hidden /> Preview tournament page
            </button>
            {started && (
              <button
                className="st-link min-h-10"
                onClick={() => {
                  setHistory(history.slice(0, -1));
                  announce(
                    history.length === 1
                      ? "Change the seeds, then start the semifinals again."
                      : "Last score undone. The draw has been updated.",
                  );
                  guide();
                }}
              >
                <Undo2 size={16} aria-hidden />
                {history.length === 1 ? "Change seeds" : "Undo last score"}
              </button>
            )}
          </div>
        </div>
        <section aria-label="Valley Cup bracket" className="practice-draw">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight">Valley Cup</h2>
              <p className="text-[13px] text-pewter">AoE2 DE · 1v1 · {count} of 3 played</p>
            </div>
            <button className="st-link min-h-10" disabled={!ready} onClick={reset}>
              <RotateCcw size={15} aria-hidden /> Start over
            </button>
          </div>
          <div className="practice-tree">
            {fixtures.map((fixture, i) => (
              <Match
                key={fixture.match.id}
                fixture={fixture}
                position={i}
                open={started && playable(fixture.match) ? () => choose(fixture.match.id) : undefined}
              />
            ))}
          </div>
          <p className="mt-4 text-sm leading-6 text-pewter">
            {winner
              ? "Final scores update the bracket and the winner on the tournament page."
              : !started
                ? "The draw updates as you move players. The two semifinal winners meet in the grand final."
                : "Use the score desk for live matches. Organizers can correct published results in Studio."}
          </p>
        </section>
      </div>
      <footer className="mt-7 flex flex-wrap justify-between gap-3 border-t border-line pt-4 text-sm">
        <a href="/studio/events/scores" className="st-link min-h-10">
          Open score desk <ChevronRight size={16} aria-hidden />
        </a>
        {!winner && (
          <a className="st-link min-h-10" href={quickSetupLink}>
            Create my tournament <ArrowRight size={16} aria-hidden />
          </a>
        )}
      </footer>
      {active && (
        <ScoreEntry t={tournament} fixture={active} onClose={() => choose(undefined)} onPractice={apply} />
      )}
      {preview && (
        <Preview draft={tournament} backLabel="Back to practice" onClose={() => showPreview(false)} />
      )}
    </div>
  );
}
