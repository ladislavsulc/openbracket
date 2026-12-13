"use client";

import { useId, useState } from "react";
import { day } from "@/lib/aoe2/calendar";
import { percent, signed, type Standing } from "@/lib/aoe2/series";

export function RatingTrend({ data, checked }: { data: Standing; checked: string }) {
  const values = data.eloByWeek;
  const last = values.length - 1;
  const [active, select] = useState(last);
  const fill = useId();
  const low = Math.min(...values),
    high = Math.max(...values);
  const floor = low - Math.max((high - low) * 0.1, 2);
  const ceiling = high + (low - floor);
  const x = (n: number) => 6 + (n * 388) / Math.max(1, last);
  const y = (v: number) => 100 - (92 * (v - floor)) / (ceiling - floor);
  const path = values.map((value, i) => (i ? "L" : "M") + x(i).toFixed(2) + "," + y(value).toFixed(2)).join("");
  const week =
    active === last ? "Latest week" : last - active + (last - active === 1 ? " week ago" : " weeks ago");
  const shift = data.previousRank && data.previousRank - data.rank;
  return (
    <section>
      <h2 className="small-title">Tournament Elo</h2>
      <p className="table-label mt-1">
        {values.length} weekly ratings through {day(checked)}
      </p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <strong className="font-mono text-xl text-amber tabular-nums">{values[active]}</strong>
        <span className="text-pewter">{week}</span>
      </div>
      <div className="relative my-1 rounded focus-within:outline-2 focus-within:outline-amber">
        <svg
          viewBox="0 0 400 108"
          className="w-full"
          role="img"
          aria-label={
            "Tournament Elo ranged from " +
            low +
            " to " +
            high +
            " over " +
            values.length +
            " weeks. Latest rating " +
            values[last] +
            "."
          }
        >
          <defs>
            <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--amber)" stopOpacity=".25" />
              <stop offset="100%" stopColor="var(--amber)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[10, 54, 100].map((yy) => (
            <line key={yy} x1="0" x2="400" y1={yy} y2={yy} stroke="var(--line)" strokeDasharray="3 4" />
          ))}
          <path d={path + "L394,108L6,108Z"} fill={"url(#" + fill + ")"} />
          <path d={path} fill="none" stroke="var(--amber)" strokeWidth="2.5" strokeLinejoin="round" />
          <line x1={x(active)} x2={x(active)} y1="0" y2="108" stroke="#f3f1ea" strokeOpacity=".4" />
          <circle
            cx={x(active)}
            cy={y(values[active])}
            r="4.5"
            stroke="var(--amber)"
            fill="var(--ground)"
            strokeWidth="2.5"
          />
        </svg>
        <input
          aria-label="Inspect weekly Elo"
          type="range"
          min={0}
          max={last}
          step="1"
          value={active}
          aria-valuetext={week + ", " + values[active] + " Elo"}
          onChange={(event) => select(Number(event.target.value))}
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse" || event.buttons) return;
            const box = event.currentTarget.getBoundingClientRect();
            select(Math.min(last, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * last))));
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" && event.currentTarget !== document.activeElement) select(last);
          }}
          className="absolute inset-0 h-full w-full cursor-crosshair opacity-0"
        />
      </div>
      <div className="table-label flex items-center justify-between">
        <span>Low {low}</span>
        <span>High {high}</span>
      </div>
      <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
        {[
          ["30-day Elo change", signed(data.change)],
          [
            "7-day rank change",
            shift == null
              ? "–"
              : shift > 0
                ? "Up " + shift
                : shift < 0
                  ? "Down " + Math.abs(shift)
                  : "Unchanged",
          ],
          ["Source series won", data.wins + " of " + data.series],
          ["Source win rate", percent(data.wins, data.series)],
        ].map(([label, value]) => (
          <div className="flex items-center justify-between gap-3 py-2.5" key={label}>
            <dt className="text-pewter">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-5 text-pewter">
        These totals come from the full Tournament Elo ranking. The match archive can cover fewer events.
      </p>
    </section>
  );
}
