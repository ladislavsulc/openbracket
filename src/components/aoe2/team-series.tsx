"use client";

import { ArrowRight, Eye, RotateCcw } from "lucide-react";
import { useState } from "react";
import { usePreferences } from "./follow-controls";

type Game = { map: string; duration: string; side: 0 | 1; href?: string };

export function GameByGame({ sides, games }: { sides: string[]; games: Game[] }) {
  const { data } = usePreferences();
  return (
    <div className={data ? "" : "ob-score-pending"}>
      <Replay key={String(!!data?.hideScores)} sides={sides} games={games} hidden={!!data?.hideScores} />
    </div>
  );
}

function Replay({ sides, games, hidden }: { sides: string[]; games: Game[]; hidden: boolean }) {
  const [shown, setShown] = useState(hidden ? 0 : games.length);
  const a = games.slice(0, shown).filter((g) => g.side === 0).length;
  const b = shown - a;
  const complete = shown === games.length;
  const tally = [0, 0];
  return (
    <div>
      <div className="rounded-lg border border-line bg-white/[0.025] px-3 py-5 sm:px-6">
        <div
          aria-live="polite"
          aria-atomic
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 text-center sm:gap-6"
        >
          <div className="text-sm font-semibold sm:text-lg">{sides[0]}</div>
          <div className="flex flex-col gap-1">
            <span className="table-label">{complete ? "Final" : shown ? "Game " + shown : "Start"}</span>
            <strong className="font-display text-2xl tabular-nums sm:text-4xl">
              {a} – {b}
            </strong>
          </div>
          <div className="text-sm font-semibold sm:text-lg">{sides[1]}</div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {!complete && (
            <button className="control primary" type="button" onClick={() => setShown(shown + 1)}>
              Reveal game {shown + 1} <ArrowRight size={16} aria-hidden />
            </button>
          )}
          {!complete && (
            <button className="control" type="button" onClick={() => setShown(games.length)}>
              <Eye size={16} aria-hidden />
              Reveal series
            </button>
          )}
          {shown > 0 && (
            <button className="control" type="button" onClick={() => setShown(0)}>
              <RotateCcw size={15} aria-hidden />
              Start over
            </button>
          )}
        </div>
      </div>
      {shown > 0 && (
        <ol className="mt-3">
          {games.slice(0, shown).map((g, index) => {
            tally[g.side]++;
            return (
              <li
                key={index}
                className="row-link grid grid-cols-[1.25rem_1fr_auto] items-center gap-x-2 py-3 text-sm sm:grid-cols-[2rem_1fr_1fr_auto] sm:gap-x-5"
              >
                <span className="self-start pt-1.5 text-pewter sm:pt-1">
                  <span className="sr-only">Game </span>
                  {index + 1}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 leading-7">
                  {g.href ? (
                    <a className="row-title" href={g.href}>
                      {g.map}
                    </a>
                  ) : (
                    <strong>{g.map}</strong>
                  )}
                  <span className="text-[13px] text-pewter">{g.duration}</span>
                </span>
                <strong className="col-start-2 text-[13px] text-pewter sm:col-start-3">
                  <span className="sr-only">Won by </span>
                  {sides[g.side]}
                </strong>
                <strong className="col-start-3 row-start-1 row-end-3 text-amber tabular-nums sm:col-start-4 sm:row-end-2">
                  {tally[0]} – {tally[1]}
                </strong>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
