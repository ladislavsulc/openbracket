"use client";

import { ArrowLeftRight, ChevronRight, RefreshCcw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { day, HUB, number, searchText } from "@/lib/aoe2/calendar";
import { civPath, slugifyName } from "@/lib/aoe2/identity";
import {
  aggregateTeams,
  needsTeams,
  teamStats,
  getTeamGrid,
  statsPath,
  teamStatsPath,
  aggregateStats,
  getStatsGrid,
  needsStatsGrid,
  rate,
  stats,
  statsDates,
  type StatsFilter,
} from "@/lib/aoe2/stats";
import { Choice, SearchBox, useFilters } from "./directory";

function Activity({ teams }: { teams: boolean }) {
  const samples = teams ? teamStats.samples : stats.samples;
  const [selected, set] = useState(samples.length - 1);
  const peak = Math.max(...samples.map((r) => r.games));
  const sample = samples[selected];
  const label = day(sample.date) + " · " + number(sample.games) + " games";
  return (
    <section>
      <h2 className="small-title">Daily ranked games</h2>
      <p className="mt-1.5 text-sm text-pewter">All maps and ratings · {stats.periodDays} days</p>
      <div className="relative mt-3">
        <p className="text-sm font-medium text-chalk tabular-nums">{label}</p>
        <div
          className="relative mt-3 focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-amber"
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return;
            const rect = e.currentTarget.getBoundingClientRect();
            set(
              Math.min(
                stats.periodDays - 1,
                Math.max(0, Math.floor((stats.periodDays * (e.clientX - rect.left)) / rect.width)),
              ),
            );
          }}
        >
          <div className="flex h-[86px] items-end gap-[3px] border-b border-line" aria-hidden>
            {samples.map((s, i) => (
              <span
                key={s.date}
                style={{ height: (s.games * 100) / peak + "%" }}
                className={"flex-1 rounded-t-sm " + (i === selected ? "bg-amber" : "bg-[#426583]")}
              />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={stats.periodDays - 1}
            aria-label="Inspect daily ranked games"
            aria-valuetext={label}
            value={selected}
            onChange={(e) => set(Number(e.target.value))}
            className="absolute inset-0 h-full w-full cursor-col-resize opacity-0"
          />
          <span className="sr-only">Use the arrow keys to inspect each day.</span>
        </div>
        <p className="mt-2 flex justify-between text-xs text-pewter">
          <span>{day(stats.start, true)}</span>
          <span>{day(stats.end, true)}</span>
        </p>
      </div>
    </section>
  );
}

function useCells<T>(load: boolean, fetchRows: () => Promise<T[]>) {
  const [cells, set] = useState<T[]>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!load || cells) return;
    let active = true;
    fetchRows()
      .then((rows) => {
        if (active) set(rows);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [load, cells, attempt, fetchRows]);
  return {
    cells,
    failed: load && failed,
    retry: () => {
      fail(false);
      retry((n) => n + 1);
    },
  };
}

function Table({
  data,
  values,
  select,
  teams,
}: {
  teams: boolean;
  data: NonNullable<ReturnType<typeof aggregateStats>>;
  values: StatsFilter & { q: string; sort: string };
  select: (name: string) => void;
}) {
  const focus = values.civ;
  const relation = teams ? "Teammate" : "Opponent";
  const needle = searchText(values.q);
  const rows = data.scores.filter((r) => searchText(r.name).includes(needle));
  if (values.sort === "win")
    rows.sort(
      (a, b) =>
        Number(b.games >= 100) - Number(a.games >= 100) ||
        (a.games >= 100 && b.games >= 100 ? b.ratio - a.ratio : 0) ||
        b.games - a.games,
    );
  else if (values.sort !== "name") rows.sort((a, b) => b.picks - a.picks);
  return (
    <>
      <table className="w-full table-fixed text-left text-sm tabular-nums">
        <caption className="sr-only">
          {focus
            ? focus + (teams ? " with each teammate" : " against each opponent")
            : "Civilization performance"}{" "}
          · {statsDates(values.window === "7")}
        </caption>
        <thead className="sticky top-[60px] z-[1] bg-ground text-xs text-pewter">
          <tr className="border-b border-line">
            <th className="w-[36%] py-3.5 font-medium sm:w-[23%]" scope="col">
              {focus ? relation : "Civilization"}
            </th>
            <th
              className="w-[22%] text-right font-medium sm:w-[13%]"
              scope="col"
              title={teams ? "Team appearances" : "Games excluding mirrors"}
            >
              {teams ? "Teams" : "Games"}
            </th>
            <th className="hidden text-right font-medium md:table-cell" scope="col">
              W – L
            </th>
            <th className="w-[23%] text-right font-medium sm:w-[22%]" scope="col">
              Win rate
            </th>
            <th className="text-right font-medium sm:w-[11%]" scope="col">
              {focus ? "Share" : "Usage"}
            </th>
            <th className="hidden w-12 sm:table-cell" scope="col">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const comparison = HUB + "/civilizations/compare?" + new URLSearchParams({ a: focus, b: r.name });
            const label = focus
              ? "Compare " + focus + " and " + r.name
              : (teams ? "Teammates for " : "Matchups for ") + r.name;
            return (
              <tr className="border-b border-line hover:bg-white/[.025]" key={r.name}>
                <th scope="row" className="font-semibold">
                  {focus ? (
                    <a
                      href={comparison}
                      className="flex min-h-[50px] items-center py-2 pr-1 text-[13px] break-words hover:text-amber sm:text-[15px]"
                    >
                      {r.name}
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="flex min-h-[50px] w-full items-center py-2 pr-1 text-left text-[13px] break-words hover:text-amber sm:text-[15px]"
                      title={label}
                      onClick={() => select(r.name)}
                    >
                      {r.name}
                    </button>
                  )}
                </th>
                <td className="text-right text-[13px] text-pewter sm:text-sm">
                  {number(r.games)}
                  {r.games < 100 && (
                    <span className="text-amber" title="Small sample">
                      *
                    </span>
                  )}
                </td>
                <td className="hidden text-right text-[13px] whitespace-nowrap text-pewter md:table-cell">
                  {number(r.wins)} – {number(r.losses)}
                </td>
                <td>
                  <div className="flex items-center justify-end gap-3">
                    <span
                      className="relative ml-4 hidden h-2 flex-1 overflow-hidden rounded-sm bg-line sm:block"
                      aria-hidden
                    >
                      <span className="absolute inset-y-0 left-1/2 z-[1] w-px bg-chalk/80" />
                      {r.games >= 10 && (
                        <span
                          className={
                            "absolute inset-y-0 left-0 " + (r.ratio >= 0.5 ? "bg-emerald" : "bg-[#689acb]")
                          }
                          style={{ width: r.ratio * 100 + "%" }}
                        />
                      )}
                    </span>
                    <span className="w-14 text-right text-[13px] font-semibold sm:text-sm">
                      {r.games >= 10 ? rate(r.wins, r.games) : "—"}
                    </span>
                  </div>
                </td>
                <td className="text-right text-[13px] text-pewter sm:text-sm">{rate(r.picks, data.slots)}</td>
                <td className="hidden text-right sm:table-cell">
                  {focus ? (
                    <a
                      href={comparison}
                      className="inline-grid size-10 place-items-center text-amber hover:text-chalk"
                      aria-label={label}
                      title={label}
                    >
                      <ArrowLeftRight size={16} aria-hidden />
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="inline-grid size-10 place-items-center text-amber hover:text-chalk"
                      aria-label={label}
                      title={label}
                      onClick={() => select(r.name)}
                    >
                      <ChevronRight size={18} aria-hidden />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && (
        <p className="py-6 text-sm text-pewter" role="status">
          No games match these filters. Try more maps or a longer period.
        </p>
      )}
    </>
  );
}

export function RankedStats({ teams = false }: { teams?: boolean }) {
  const mapNames = teams ? teamStats.mapNames : stats.mapNames;
  const relation = teams ? "Teammate" : "Opponent";
  const { values, filtered, change, reset } = useFilters({
    window: "28",
    band: "",
    map: "",
    civ: "",
    q: "",
    sort: "",
    size: "",
  });
  const window = values.window === "7" ? "7" : "28";
  const civ = stats.civs.includes(values.civ) ? values.civ : "";
  const map = mapNames.includes(values.map) ? values.map : "";
  const band = stats.rankGroups.includes(values.band) ? values.band : "";
  const size = teams && ["2", "3", "4"].includes(values.size) ? values.size : "";
  const teamGrid = useCells(teams && needsTeams(values), getTeamGrid);
  const solo = useCells(!teams && needsStatsGrid(values), getStatsGrid);
  const { failed, retry } = teams ? teamGrid : solo;
  const data = useMemo(
    () =>
      teams
        ? aggregateTeams(teamGrid.cells, { civ, map, band, window, size })
        : aggregateStats(solo.cells, { civ, map, band, window }),
    [teams, teamGrid.cells, solo.cells, civ, map, band, window, size],
  );
  const unit = teams && civ ? "team" : "game";
  const allMaps = data?.maps.reduce((n, r) => n + r.games, 0) ?? 0;
  const select = (name: string) => {
    change({ civ: name, q: "" }, true);
    const section = document.getElementById("matchups");
    if (section && section.getBoundingClientRect().top < 80) section.scrollIntoView({ block: "start" });
  };
  return (
    <>
      <nav
        aria-label="Ranked game mode"
        className="mb-4 flex flex-wrap items-center gap-1 border-b border-line text-sm font-medium"
      >
        {[
          [statsPath, "1v1"],
          [teamStatsPath, "Team games"],
        ].map(([href, name], i) => {
          const current = teams === !!i;
          const params = new URLSearchParams();
          for (const [k, v] of Object.entries({ civ, band, map, window: window === "7" ? "7" : "" })) {
            if (v && (k !== "map" || (i ? teamStats : stats).mapNames.includes(v))) params.set(k, v);
          }
          return (
            <a
              key={href}
              href={href + (params.size ? "?" + params : "")}
              aria-current={current ? "page" : undefined}
              className={
                "inline-flex min-h-11 items-center border-b-2 px-4 " +
                (current ? "border-amber text-chalk" : "border-transparent text-pewter hover:text-white")
              }
            >
              {name}
            </a>
          );
        })}
      </nav>
      <div className="flex flex-wrap gap-2.5 border-b border-line pb-5">
        {teams && (
          <Choice
            label="Team size"
            value={size}
            options={[
              ["", "All sizes"],
              ["2", "2v2"],
              ["3", "3v3"],
              ["4", "4v4"],
            ]}
            onChange={(size) => change({ size })}
          />
        )}
        <Choice
          label="Period"
          value={window}
          options={[
            ["28", "28 days"],
            ["7", "7 days"],
          ]}
          onChange={(v) => change({ window: v })}
        />
        <Choice
          label="Map"
          value={map}
          options={[["", "All maps"], ...mapNames]}
          onChange={(map) => change({ map })}
        />
        <Choice
          label="Average rating"
          value={band}
          options={[["", "All ratings"], ...stats.rankGroups]}
          onChange={(band) => change({ band })}
        />
        <Choice
          label="Civilization"
          value={civ}
          options={[["", "All civilizations"], ...stats.civs]}
          onChange={select}
        />
        {filtered && (
          <button className="more-link min-h-11 px-2" onClick={reset}>
            <X size={15} aria-hidden />
            Clear filters
          </button>
        )}
      </div>
      {failed && (
        <div role="alert" className="mt-5 text-sm text-pewter">
          Couldn’t load the detailed breakdown. The published totals are still available.{" "}
          <button className="more-link" type="button" onClick={retry}>
            <RefreshCcw size={15} /> Retry
          </button>
        </div>
      )}
      {!data && !failed && (
        <p className="min-h-72 py-6 text-pewter" role="status">
          Loading matchups…
        </p>
      )}
      {data && (
        <div className="split mt-7">
          <section id="matchups" className="scroll-mt-24">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="section-title">
                {civ ? civ + (teams ? " teammates" : " matchups") : "Civilizations"}
              </h2>
              {civ && (
                <a className="more-link" href={civPath(civ)}>
                  {civ} guide <ChevronRight size={15} aria-hidden />
                </a>
              )}
            </div>
            <p role="status" className="mt-2 text-sm text-pewter">
              <strong className="font-medium text-chalk">
                {number(data.total)} {unit + (data.total === 1 ? "" : "s")}
              </strong>
              {civ && data.total >= 10 && " · " + rate(data.wins, data.total) + " won by " + civ}
              {" · "}
              {statsDates(window === "7")}
              {map && " · " + map}
              {band && " · " + band}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <SearchBox
                label={civ ? relation : "Civilization name"}
                placeholder={civ ? relation : "Search"}
                value={values.q}
                onChange={(q) => change({ q })}
              />
              <Choice
                label="Sort statistics"
                options={[
                  ["", "Most played"],
                  ["win", "Highest win rate"],
                  ["name", "A to Z"],
                ]}
                value={values.sort}
                onChange={(sort) => change({ sort })}
              />
            </div>
            <p className="mt-3 text-[13px] leading-5 text-pewter">
              {teams
                ? civ
                  ? "Each row counts teams fielding both civilizations. Share is the percentage of " +
                    civ +
                    " teams that also fielded this teammate."
                  : "Choose a civilization to see its teammates. Usage is the percentage of teams fielding that civilization."
                : civ
                  ? "Results are from the " + civ + " side. Choose an opponent to compare their tech trees."
                  : "Choose a civilization to see its matchups. Win rates exclude mirrors."}{" "}
              {data.scores.some((r) => r.games < 100) && (
                <span>* Under 100 {teams ? "teams" : "games"}. Rates below 10 are hidden.</span>
              )}
            </p>
            <Table teams={teams} data={data} values={{ ...values, civ, window }} select={select} />
          </section>
          <aside className="aside">
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Maps</h2>
                {map && (
                  <button className="more-link min-h-9" onClick={() => change({ map: "" })}>
                    <X size={15} />
                    All maps
                  </button>
                )}
              </div>
              <p className="mt-2 mb-3 text-sm text-pewter">
                {number(allMaps)} {unit + (allMaps === 1 ? "" : "s")} across {data.maps.length}{" "}
                {data.maps.length === 1 ? "map" : "maps"}
              </p>
              {data.maps.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  aria-pressed={map === r.name}
                  onClick={() => change({ map: map === r.name ? "" : r.name })}
                  className="row-link flex min-h-14 w-full items-center gap-3 text-left text-sm hover:text-amber aria-pressed:text-amber"
                >
                  <MapThumbnail slug={slugifyName(r.name)} name={r.name} game="aoe2" variant="thumb" />
                  <span className="min-w-0 flex-1 font-medium">{r.name}</span>
                  <span className="text-pewter tabular-nums">{number(r.games)}</span>
                  <span className="w-14 text-right font-semibold tabular-nums">{rate(r.games, allMaps)}</span>
                </button>
              ))}
              <a className="more-link mt-4" href={map ? "/maps/" + slugifyName(map) : HUB + "/maps"}>
                {map ? map + " guide" : "Map guide"} <ChevronRight size={16} />
              </a>
            </section>
            <Activity teams={teams} />
          </aside>
        </div>
      )}
    </>
  );
}
