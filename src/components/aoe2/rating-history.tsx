"use client";

import { useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "lucide-react";
import { HUB, day, number } from "@/lib/aoe2/calendar";
import { archiveProfile } from "@/lib/aoe2/identity";
import { ratingScale, ratingSeries, type RatingPoint } from "@/lib/aoe2/career";
import { seasonOptions, seriesPeriod } from "@/lib/aoe2/eras";
import { signed, type Match } from "@/lib/aoe2/series";
import { Choice } from "./directory";
import { EraNote } from "./era-note";

function Chart({ points, id }: { points: RatingPoint[]; id: number }) {
  const gradient = useId();
  const hint = useId();
  const last = points.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const index = Math.min(picked ?? last, last);
  const scale = useMemo(() => ratingScale(points), [points]);
  if (!scale) return <p className="mt-4 text-sm text-pewter">No dated rating changes in this period.</p>;
  const active = points[index];
  const mark = scale.points[index];
  const label =
    day(active.day) +
    ", " +
    active.after +
    " Elo, " +
    signed(active.delta) +
    ", " +
    (active.won ? "win" : "loss") +
    " against " +
    active.opponent +
    ", " +
    active.score +
    " to " +
    active.against +
    ", " +
    active.event;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 tabular-nums">
          <strong className="font-heading text-2xl font-semibold">{number(active.after)}</strong>
          <span className="text-sm text-pewter">Elo</span>
          <span
            className={
              "rounded-md px-2 py-1 font-mono text-sm " +
              (active.delta > 0
                ? "bg-emerald/10 text-emerald"
                : active.delta < 0
                  ? "bg-red-400/10 text-red-300"
                  : "bg-elevated text-pewter")
            }
          >
            {signed(active.delta)}
          </span>
        </div>
        <time className="text-sm text-pewter" dateTime={active.day}>
          {day(active.day)}
        </time>
      </div>
      {last > 0 && (
        <>
          <div className="my-4 mr-2 ml-11">
            <div className="relative h-36 rounded-sm focus-within:ring-2 focus-within:ring-amber focus-within:ring-offset-4 focus-within:ring-offset-surface sm:h-44">
              {[scale.top, Math.round((scale.top + scale.bottom) / 2), scale.bottom].map((n, i) => (
                <div key={i} style={{ top: i * 50 + "%" }} className="absolute inset-x-0 border-t border-line">
                  <span className="absolute right-full top-0 mr-2 -translate-y-1/2 font-mono text-[11px] text-pewter">
                    {n}
                  </span>
                </div>
              ))}
              <svg
                aria-hidden
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient className="text-amber" id={gradient} x1="0%" x2="0%" y1="0%" y2="100%">
                    <stop stopColor="currentColor" stopOpacity=".23" offset="0%" />
                    <stop stopColor="currentColor" stopOpacity=".02" offset="100%" />
                  </linearGradient>
                </defs>
                <path
                  d={scale.line + " L100 100 L0 100 Z"}
                  className="text-amber"
                  fill={"url(#" + gradient + ")"}
                />
                <path
                  d={scale.line}
                  className="text-amber"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                  stroke="currentColor"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
              </svg>
              <div
                className="absolute inset-y-0 border-l border-dashed border-amber/80"
                style={{ left: mark.x + "%" }}
                aria-hidden
              />
              <div
                className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface bg-amber ring-4 ring-amber/15"
                style={{ left: mark.x + "%", top: mark.y + "%" }}
                aria-hidden
              />
              <input
                type="range"
                min={0}
                max={last}
                step={1}
                value={index}
                aria-label="Inspect tournament Elo by series"
                aria-valuetext={label}
                aria-describedby={hint}
                className="absolute -left-2 top-0 h-full w-[calc(100%+1rem)] cursor-ew-resize touch-pan-y opacity-0"
                onChange={(e) => setPicked(Number(e.currentTarget.value))}
              />
            </div>
            <div className="mt-2 flex justify-between text-[12px] text-pewter">
              <span>{day(points[0].day)}</span>
              <span>{day(points[last].day)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="control !px-2"
                aria-label="Previous rated series"
                disabled={index === 0}
                onClick={() => setPicked(index - 1)}
              >
                <ChevronLeft size={17} aria-hidden />
              </button>
              <span className="min-w-16 text-center text-xs tabular-nums text-pewter">
                {number(index + 1)} / {number(points.length)}
              </span>
              <button
                type="button"
                className="control !px-2"
                aria-label="Next rated series"
                disabled={index === last}
                onClick={() => setPicked(index + 1)}
              >
                <ChevronRight size={17} aria-hidden />
              </button>
            </div>
            <div className="flex gap-3 text-[13px]">
              <button type="button" className="more-link min-h-9" onClick={() => setPicked(scale.high)}>
                Highest
              </button>
              <button type="button" className="more-link min-h-9" onClick={() => setPicked(null)}>
                Latest
              </button>
            </div>
          </div>
        </>
      )}
      <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono font-medium text-chalk">
            {active.won ? "Won" : "Lost"} {active.score}–{active.against}
          </span>
          <span className="text-pewter">vs</span>
          <a
            className="font-medium text-chalk hover:text-amber hover:underline"
            href={archiveProfile(active.other)}
          >
            {active.opponent}
          </a>
          <a
            className="more-link ml-auto min-h-8"
            href={HUB + "/players/compare?a=" + id + "&b=" + active.other}
          >
            Head to head <ArrowUpRight size={14} aria-hidden />
          </a>
        </div>
        <a
          className="inline-block text-pewter underline underline-offset-4 hover:text-chalk"
          href={active.href}
        >
          {active.event}
          {active.stage && " · " + active.stage}
        </a>
      </div>
      <p id={hint} className="mt-3 text-[13px] leading-5 text-pewter">
        Post-series ratings in match order. Only dated results with a published rating change are shown.
        {last > 0 && " Drag the chart or use the arrow keys to explore."}
      </p>
    </>
  );
}

export function RatingHistory({ matches, id }: { matches: Match[]; id: number }) {
  const [period, choose] = useState("");
  const points = useMemo(() => ratingSeries(matches, id), [matches, id]);
  const years = useMemo(() => Array.from(new Set(points.map((p) => p.day.slice(0, 4)))).reverse(), [points]);
  const filtered = useMemo(
    () => (period ? points.filter((p) => seriesPeriod(period, { date: p.day })) : points),
    [points, period],
  );
  if (points.length < 2) return null;
  return (
    <section className="rounded-xl border border-line bg-surface p-3.5 sm:p-5" aria-label="Rating history">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="small-title">Tournament Elo by series</h2>
        {years.length > 1 && (
          <Choice label="Rating period" options={seasonOptions(years)} value={period} onChange={choose} />
        )}
      </div>
      <EraNote value={period} by="series" />
      <Chart key={period} points={filtered} id={id} />
    </section>
  );
}
