"use client";

import { ChevronRight, Trophy } from "lucide-react";
import { number, range, searchText } from "@/lib/aoe2/calendar";
import { Choice, Count, Filters, SearchBox, useFilters } from "./directory";
import { ScoreCover, ScoreToggle } from "./follow-controls";

type Row = {
  title: string;
  start: string;
  end: string;
  prize: number;
  size?: number;
  format: string;
  href: string;
  field?: number;
  teams: number;
  winner: string;
  runner: string;
  search: string;
};

export function TeamEventIndex({ rows }: { rows: Row[] }) {
  const { values, change, filtered, reset } = useFilters({ q: "", year: "", size: "" });
  const years = Array.from(new Set(rows.map((r) => r.end.slice(0, 4))));
  const terms = values.q.split(/\s+/).map(searchText).filter(Boolean);
  const hits = rows.filter(
    (row) =>
      (!values.year || row.end.startsWith(values.year)) &&
      (!values.size || values.size === String(row.size ?? "mixed")) &&
      terms.every((word) => row.search.includes(word)),
  );
  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search team events"
          placeholder="Teams or players"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.year, values.size].filter(Boolean).length}>
          <Choice
            label="Team size"
            value={values.size}
            onChange={(size) => change({ size })}
            options={[
              ["", "All formats"],
              ["2", "2v2"],
              ["3", "3v3"],
              ["4", "4v4"],
              ["mixed", "Mixed & other"],
            ]}
          />
          <Choice
            label="Year"
            value={values.year}
            onChange={(year) => change({ year })}
            options={[["", "All years"], ...years]}
          />
        </Filters>
      </div>
      <Count count={hits.length} unit="event" reset={filtered ? reset : undefined}>
        <ScoreToggle />
      </Count>
      {hits.map((row) => (
        <div
          key={row.href}
          className="row-link relative flex flex-wrap items-center gap-x-4 gap-y-3 py-5 md:gap-x-6"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5">
            <div className="hidden size-14 shrink-0 items-center justify-center rounded-full border border-amber/25 bg-amber/5 text-sm font-bold text-amber min-[430px]:flex">
              {row.size ? row.format : row.format.includes("v") ? "Mix" : "Team"}
            </div>
            <div className="min-w-0">
              <a className="row-title text-[17px] leading-6 after:absolute after:inset-0" href={row.href}>
                {row.title}
              </a>
              <div className="mt-1 flex flex-wrap gap-x-2 text-[13px] leading-5 text-pewter">
                <span>{range(row.start, row.end)}</span>
                <span>
                  {row.format} · {row.teams === row.field ? row.teams + " teams" : "Top " + row.teams}
                </span>
              </div>
            </div>
          </div>
          <div className="hidden w-24 text-sm font-semibold tabular-nums lg:block">${number(row.prize)}</div>
          <div className="pointer-events-none relative order-last [&_button]:pointer-events-auto w-full sm:order-none sm:w-[195px]">
            <ScoreCover label={row.title + " winner"}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] font-semibold sm:block">
                <div className="flex items-center gap-2">
                  <Trophy size={15} className="shrink-0 text-amber" aria-hidden />
                  <span>
                    <span className="sr-only">Winner </span>
                    {row.winner}
                  </span>
                </div>
                <div className="text-[13px] font-normal text-pewter sm:mt-1 sm:pl-[23px]">
                  2nd · {row.runner}
                </div>
              </div>
            </ScoreCover>
          </div>
          <ChevronRight className="shrink-0 text-pewter" size={17} aria-hidden />
        </div>
      ))}
    </>
  );
}
