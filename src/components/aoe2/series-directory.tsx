"use client";

import { ChevronRight } from "lucide-react";
import { number, searchText } from "@/lib/aoe2/calendar";
import type { seriesSummary } from "@/lib/aoe2/editions.server";
import { seriesPath } from "@/lib/aoe2/tournament-series";
import { seriesKey } from "@/lib/aoe2/follow";
import { Choice, Count, SearchBox, useFilters } from "./directory";
import { Follow } from "./follow-controls";

type Row = ReturnType<typeof seriesSummary>;

export function SeriesDirectory({ rows }: { rows: Row[] }) {
  const { values, change, filtered, reset } = useFilters({ q: "", order: "", format: "" });
  const query = searchText(values.q);
  const list = rows.filter(
    (s) =>
      (!values.format || (values.format === "team" ? s.lineups > 0 : s.solo)) &&
      [s.name, ...(s.aliases ?? [])].some((label) => searchText(label).includes(query)),
  );
  if (values.order === "name") list.sort((a, b) => a.name.localeCompare(b.name, "en"));
  if (values.order === "editions") list.sort((a, b) => b.main - a.main);
  if (values.order === "recent") list.sort((a, b) => b.latest.localeCompare(a.latest));
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <div className="min-w-0 flex-[1_1_260px]">
          <SearchBox
            label="Search tournament series"
            placeholder="Series or initials, e.g. TTL"
            value={values.q}
            onChange={(q) => change({ q })}
          />
        </div>
        <Choice
          label="Competition type"
          value={values.format}
          onChange={(format) => change({ format })}
          options={[
            ["", "All formats"],
            ["1v1", "1v1 main events"],
            ["team", "Team competitions"],
          ]}
        />
        <Choice
          label="Sort series"
          value={values.order}
          onChange={(order) => change({ order })}
          options={[
            ["", "Featured first"],
            ["recent", "Most recent main event"],
            ["editions", "Most main events"],
            ["name", "Name A–Z"],
          ]}
        />
      </div>
      <Count count={list.length} unit="series" reset={filtered ? reset : undefined} />
      <div className="grid gap-x-10 md:grid-cols-2">
        {list.map((row) => (
          <div key={row.slug} className="row-link relative flex min-w-0 items-center gap-3 py-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1 text-[13px] text-pewter tabular-nums">
                {row.first === row.last ? row.last : row.first + "–" + row.last}
                {row.notices > 0 && <span className="ml-3 text-ice">Announcement</span>}
              </div>
              <a
                className="row-title text-[17px] font-semibold after:absolute after:inset-0"
                href={seriesPath(row.slug)}
              >
                {row.name}
              </a>
              <p className="mt-1 text-[13px] leading-5 text-pewter">
                {row.main} main {row.main === 1 ? "event" : "events"}
                {row.other ? " · " + row.other + " related" : ""}
                {row.lineups ? " · " + number(row.lineups) + " team lineups" : ""}
                {row.series ? " · " + number(row.series) + " series recorded" : ""}
              </p>
            </div>
            <Follow keys={[seriesKey(row.slug)]} name={row.name} compact />
            <ChevronRight className="shrink-0 text-meta" size={16} aria-hidden />
          </div>
        ))}
      </div>
      {!list.length && (
        <div className="my-12 text-center text-pewter">
          Try the full name or{" "}
          <a className="more-link" href={"/games/aoe2/tournaments?q=" + encodeURIComponent(values.q)}>
            search individual tournaments →
          </a>
        </div>
      )}
    </>
  );
}
