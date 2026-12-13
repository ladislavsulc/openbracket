"use client";

import { ArrowLeftRight, ChevronLeft, ChevronRight, Route, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { HUB, day } from "@/lib/aoe2/calendar";
import { type DrawLane, type DrawRound, inSeries } from "@/lib/aoe2/draw";
import { archiveProfile } from "@/lib/aoe2/identity";
import { signed, type Match } from "@/lib/aoe2/series";
import { PlayerFace } from "./elements";
import { Choice } from "./directory";

type Actions = { focus: number; select: (m: Match) => void };
function MatchTile({ match: m, focus, select }: { match: Match } & Actions) {
  const notable = !!focus && inSeries(m, focus);
  return (
    <button
      type="button"
      className={
        "w-full overflow-hidden rounded-lg border text-left text-sm tabular-nums transition-colors hover:border-amber " +
        (notable ? "border-amber bg-[#241f18]" : "border-[#364052] bg-surface")
      }
      aria-haspopup="dialog"
      onClick={() => select(m)}
    >
      {[m.left, m.right].map((p) => (
        <span
          key={p.id}
          className={
            "flex min-h-10 items-center gap-2 border-b border-line px-2.5 py-1.5 last:border-0 " +
            (m.winner === p.id ? "font-semibold text-chalk" : "text-pewter")
          }
        >
          <PlayerFace player={p} size={23} />
          <bdi className={"min-w-0 flex-1 truncate " + (p.id === focus ? "text-amber" : "")}>{p.name}</bdi>
          {m.winner === p.id && (
            <>
              <span className="sr-only">won</span>
              <span className="size-1.5 shrink-0 rounded-full bg-amber" aria-hidden />
            </>
          )}
          <span className="px-0.5 font-mono">{m.unscored ? "–" : p.score}</span>
        </span>
      ))}
      {m.decision && (
        <span className="block bg-ground/60 px-2 py-1 text-[11px] text-pewter">
          {m.decision === "forfeit" ? "Forfeit" : "Decision"}
        </span>
      )}
      <span className="sr-only">Open series details</span>
    </button>
  );
}

function Details({
  match: m,
  focus,
  choose,
  close,
}: {
  match: Match;
  focus: number;
  choose: (p: number) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="archive-series"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(94vw,30rem)] rounded-xl border border-line bg-ground text-chalk shadow-xl backdrop:bg-black/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="p-4 sm:p-5">
        <div className="mb-1 flex items-start justify-between gap-2">
          <h2 className="section-title" id="archive-series">
            {m.stage}
          </h2>
          <button
            type="button"
            className="control shrink-0 !p-2.5"
            aria-label="Close series details"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        <p className="mb-3 text-sm text-pewter">
          {[
            m.date ? day(m.date) : "",
            m.bestOf ? "Best of " + m.bestOf : "",
            m.decision === "forfeit" ? "Forfeit" : m.decision ? "Decision" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {[m.left, m.right].map((p) => (
          <div key={p.id} className="flex items-center gap-3 border-t border-line py-4">
            <PlayerFace player={p} size={34} />
            <div className="min-w-0 flex-1">
              <a
                className="row-title font-semibold [overflow-wrap:anywhere] hover:text-amber"
                href={archiveProfile(p.id)}
              >
                {p.name} ↗
              </a>
              {p.rating != null && (
                <p className="mt-1 text-[13px] text-pewter">
                  {p.rating} Elo{p.change != null && " (" + signed(p.change) + ")"}
                </p>
              )}
            </div>
            {m.winner === p.id && <span className="text-xs font-medium text-amber">Winner</span>}
            <span className="font-mono text-lg">{m.unscored ? "–" : p.score}</span>
          </div>
        ))}
        <p className="mt-1 mb-4 text-xs leading-5 text-pewter">
          The scores cover rated games. Elo shows the pre-series value and the change for this meeting.
        </p>
        <div className="flex flex-wrap gap-2">
          <a className="control primary" href={HUB + "/players/compare?a=" + m.left.id + "&b=" + m.right.id}>
            <ArrowLeftRight size={16} aria-hidden />
            Head to head
          </a>
          {[m.left, m.right].map((p) => (
            <button
              key={p.id}
              className="control [overflow-wrap:anywhere]"
              type="button"
              onClick={() => {
                choose(focus === p.id ? 0 : p.id);
                close();
              }}
            >
              <Route size={16} className="shrink-0" aria-hidden />
              {p.id === focus ? "Clear highlight" : "Trace " + p.name}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}

function Connections({ round, to, focus }: { round: DrawRound; to: DrawRound; focus: number }) {
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute top-0 left-full h-full w-6 overflow-visible"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      fill="none"
    >
      {round.next.map((target, i) => {
        if (target === null) return null;
        const from = ((i + 0.5) * 100) / round.matches.length,
          end = ((target + 0.5) * 100) / to.matches.length;
        const active = focus && round.matches[i].winner === focus;
        return (
          <path
            key={i}
            d={`M0 ${from} H50 V${end} H100`}
            vectorEffect="non-scaling-stroke"
            stroke={active ? "#e5a93b" : "#536278"}
            strokeWidth={active ? 2 : 1.5}
          />
        );
      })}
    </svg>
  );
}

function Lane({ lane, focus, select }: { lane: DrawLane } & Actions) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(3);
  const [preferred, move] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = box.current!;
    const measure = () => setWidth(Math.max(1, Math.min(4, Math.floor((element.clientWidth + 24) / 218))));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const count = lane.rounds.length;
  const last = Math.max(0, count - width);
  const selected = focus ? lane.rounds.findLastIndex((r) => r.matches.some((m) => inSeries(m, focus))) : -1;
  const start = Math.min(last, preferred ?? (selected < 0 ? last : selected));
  const visible = lane.rounds.slice(start, start + width);
  const size = Math.max(...visible.map((r) => r.matches.length));
  const controls = count > width;
  const showTitles = width > 1 || !controls;
  function compactTitle(round: DrawRound) {
    const bestOf = round.matches[0]?.bestOf;
    return bestOf && round.matches.every((m) => m.bestOf === bestOf)
      ? round.label + " · Bo" + bestOf
      : round.label;
  }
  const spacing = visible.some((r) => r.matches.some((m) => m.decision)) ? 7.5 : 6.25;
  return (
    <section ref={box} aria-label={lane.label} className="min-w-0">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-2 sm:mb-3">
        <h3 className="small-title">{lane.label}</h3>
        {controls && (
          <div className="flex max-w-full items-center gap-1">
            <button
              type="button"
              className="control shrink-0 !p-2"
              aria-label={lane.label + " previous round"}
              disabled={start === 0}
              onClick={() => move(start - 1)}
            >
              <ChevronLeft size={17} aria-hidden />
            </button>
            <Choice
              label={lane.label + " rounds"}
              value={String(start)}
              options={lane.rounds
                .slice(0, last + 1)
                .map((round, i) => [
                  String(i),
                  width === 1 ? compactTitle(round) : round.label + " → " + lane.rounds[i + width - 1].label,
                ])}
              onChange={(v) => move(+v)}
            />
            <button
              type="button"
              className="control shrink-0 !p-2"
              aria-label={lane.label + " next round"}
              disabled={start === last}
              onClick={() => move(start + 1)}
            >
              <ChevronRight size={17} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div
        className="grid gap-6"
        style={{ gridTemplateColumns: "repeat(" + visible.length + ", minmax(0,1fr))" }}
      >
        {visible.map((round, i) => {
          const lengths = new Set(round.matches.map((m) => m.bestOf));
          const bo = lengths.size === 1 ? round.matches[0].bestOf : null;
          return (
            <div key={round.label} className="flex min-w-0 flex-col">
              <h4
                className={
                  showTitles
                    ? "table-label mb-1 flex min-h-7 flex-wrap items-baseline justify-between gap-x-1 border-b border-line pb-1"
                    : "sr-only"
                }
              >
                <span>{round.label}</span>
                {bo && <span>Bo{bo}</span>}
              </h4>
              <div
                className="relative grid flex-1"
                style={{
                  minHeight: size * spacing + "rem",
                  gridTemplateRows: "repeat(" + round.matches.length + ", minmax(0,1fr))",
                }}
              >
                {round.matches.map((m) => (
                  <div key={m.left.id + "-" + m.right.id} className="flex min-w-0 items-center py-1">
                    <MatchTile match={m} focus={focus} select={select} />
                  </div>
                ))}
                {visible[i + 1] && <Connections round={round} to={visible[i + 1]} focus={focus} />}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ArchiveDraw({
  lanes,
  last,
  focus,
  choose,
}: {
  lanes: DrawLane[];
  last: Match[];
  focus: number;
  choose: (id: number) => void;
}) {
  const [selected, select] = useState<Match>();
  return (
    <div className="mt-3 space-y-5 sm:mt-5 sm:space-y-8">
      {selected && <Details match={selected} focus={focus} choose={choose} close={() => select(undefined)} />}
      {lanes.map((lane) => (
        <Lane lane={lane} key={lane.label + "-" + focus} focus={focus} select={select} />
      ))}
      {!!last.length && (
        <div className="flex flex-wrap gap-5">
          {last.map((m, i) => (
            <div key={i} className="min-w-0 flex-1 basis-64">
              <h3 className="small-title mb-3">
                {m.stage}
                {m.bestOf ? " · Bo" + m.bestOf : ""}
              </h3>
              <MatchTile match={m} focus={focus} select={select} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
