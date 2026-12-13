"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronRight, X } from "lucide-react";
import { competitionDraw, inSeries, performance } from "@/lib/aoe2/draw";
import type { ActiveSource } from "@/lib/aoe2/live-scores";
import { searchText } from "@/lib/aoe2/calendar";
import { signed, type Match } from "@/lib/aoe2/series";
import { useCurrentMatches } from "./use-score-updates";
import { Choice, SearchBox, useFilters, useInteractive } from "./directory";
import { ScoreCover, ScoreToggle } from "./follow-controls";
import { PlayerFace } from "./elements";
import { SeriesList } from "./series-list";
import { UpdatedScores } from "./updated-scores";

const ArchiveDraw = dynamic(() => import("./archive-draw").then((m) => m.ArchiveDraw), {
  loading: () => (
    <p className="py-5 text-sm text-pewter" role="status">
      Opening bracket…
    </p>
  ),
});

function Records({
  matches,
  select,
  title,
}: {
  matches: Match[];
  select: (id: number) => void;
  title: string;
}) {
  const [sort, setSort] = useState("");
  const [query, search] = useState("");
  const [limit, more] = useState(20);
  const rows = useMemo(() => performance(matches), [matches]);
  const filtered = rows.filter((row) => searchText(row.name).includes(searchText(query)));
  if (sort === "games") filtered.sort((a, b) => b.gameWins - a.gameWins);
  if (sort === "delta") filtered.sort((a, b) => (b.delta ?? -Infinity) - (a.delta ?? -Infinity));
  if (sort === "az") filtered.sort((a, b) => a.name.localeCompare(b.name, "en"));
  const unresolved = matches.filter((m) => !m.winner).length;
  return (
    <section aria-label={title} className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="section-title mr-auto">{title}</h2>
        <Choice
          label="Sort records"
          options={[
            ["", "Series wins"],
            ["games", "Game wins"],
            ["delta", "Elo gained"],
            ["az", "Player name"],
          ]}
          value={sort}
          onChange={setSort}
        />
        {rows.length > 16 && (
          <div className="w-full">
            <SearchBox label="Filter records" value={query} onChange={search} />
          </div>
        )}
      </div>
      <p className="mt-2 text-[13px] leading-5 text-pewter">
        Recorded series and games only. Official tiebreakers and starting advantages may change the standings.
        {unresolved > 0 && " " + unresolved + " series without a recorded winner."}
      </p>
      <table className="mt-4 w-full table-fixed text-left text-[13px] tabular-nums sm:text-sm">
        <caption className="sr-only">{title} · Win and loss records</caption>
        <thead>
          <tr className="table-label border-b border-line">
            <th scope="col" className="pb-2 font-medium">
              Player
            </th>
            <th scope="col" className="w-[20%] pb-2 text-right font-medium">
              Series
            </th>
            <th scope="col" className="w-[21%] pb-2 text-right font-medium">
              Games
            </th>
            <th scope="col" className="w-[18%] pb-2 text-right font-medium">
              Δ Elo
            </th>
            <th scope="col" className="hidden w-6 sm:table-cell">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, limit).map((r) => (
            <tr key={r.id} className="relative border-b border-line hover:bg-surface">
              <th scope="row">
                <button
                  type="button"
                  className="flex min-h-12 items-center gap-2 py-2 pr-1 text-left font-semibold after:absolute after:inset-0 hover:text-amber"
                  onClick={() => select(r.id)}
                >
                  <span className="hidden sm:inline-flex">
                    <PlayerFace player={r} size={26} />
                  </span>
                  <bdi className="[overflow-wrap:anywhere]">{r.name}</bdi>
                  <span className="sr-only"> · View player’s series</span>
                </button>
              </th>
              <td className="text-right">
                {r.wins}–{r.losses}
              </td>
              <td className="text-right text-pewter">
                {r.gameWins}–{r.gameLosses}
              </td>
              <td className={"text-right " + ((r.delta ?? 0) > 0 ? "text-emerald" : "text-pewter")}>
                {r.delta == null ? "—" : signed(r.delta)}
              </td>
              <td className="hidden text-right text-pewter sm:table-cell">
                <ChevronRight className="ml-auto" size={15} aria-hidden />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!filtered.length && (
        <p className="mt-4 text-sm text-pewter" role="status">
          No players match that name.
        </p>
      )}
      {filtered.length > limit && (
        <button className="control mt-3" type="button" onClick={() => more(limit + 25)}>
          Show more players
        </button>
      )}
      <p className="mt-3 text-xs leading-5 text-pewter">
        Select a player to see their series. Δ Elo adds the rating changes available in this table.
      </p>
    </section>
  );
}

export function CurrentScores({ initial, sources }: { initial: Match[]; sources: ActiveSource[] }) {
  const { matches, checked } = useCurrentMatches(initial, sources);
  const { values, change } = useFilters({ view: "", group: "", player: "" });
  const ready = useInteractive();
  const draw = useMemo(() => competitionDraw(matches), [matches]);
  const options = useMemo(
    () =>
      [...new Map(draw.visible.flatMap((m) => [m.left, m.right]).map((p) => [p.id, p.name]))]
        .sort(([, a], [, b]) => a.localeCompare(b, "en"))
        .map(([id, name]) => [String(id), name] as [string, string]),
    [draw],
  );
  if (!matches.length) return null;
  const tabs = [["", "Series"]];
  if (draw.lanes.length) tabs.push(["bracket", "Bracket"]);
  if (draw.pools.length) tabs.push(["groups", "Groups"]);
  if (matches.length > 1) tabs.push(["records", "Player records"]);
  const view = tabs.some((t) => t[0] === values.view) ? values.view : "";
  const group =
    view === "groups" || !view
      ? (draw.pools.find((p) => p.name === values.group) ?? (view === "groups" ? draw.pools[0] : undefined))
      : undefined;
  const entries = group?.matches ?? matches;
  const focus =
    view === "bracket" && !options.some(([k]) => k === values.player) ? 0 : Number(values.player) || 0;
  const selected = entries.flatMap((m) => [m.left, m.right]).find((s) => s.id === focus);
  const all = selected ? entries.filter((m) => inSeries(m, focus)) : entries;
  const open = (player: number) => {
    change({ view: "", group: group?.name ?? "", player: player ? String(player) : "" }, true);
    document.getElementById("event-results")?.scrollIntoView({ block: "start" });
  };
  return (
    <div id="event-results" className="scroll-mt-24">
      <UpdatedScores stamp={checked} />
      {tabs.length > 1 && (
        <div
          role="group"
          aria-label="View tournament results"
          className="result-tabs mb-3 flex flex-wrap items-center gap-x-1 gap-y-1 sm:mb-4 border-b border-line"
        >
          {tabs.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={value === view}
              disabled={!ready}
              className={
                "min-h-11 border-b-2 px-2 text-[13px] font-medium hover:text-chalk sm:px-3 sm:text-sm " +
                (value === view ? "border-amber text-chalk" : "border-transparent text-pewter")
              }
              onClick={() => change({ view: value, group: "", player: "" }, true)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {view && (
        <div
          className={
            "flex flex-wrap items-center gap-2 " + (view === "records" ? "justify-end" : "justify-between")
          }
        >
          {view === "bracket" && (
            <Choice
              label="Trace a player"
              value={focus ? values.player : ""}
              onChange={(player) => change({ player })}
              options={[["", "Trace a player"], ...options]}
            />
          )}
          {view === "groups" && (
            <Choice
              label="Group"
              value={group!.name}
              onChange={(name) => change({ group: name })}
              options={draw.pools.map((p) => p.name)}
            />
          )}
          <ScoreToggle />
        </div>
      )}
      {view === "bracket" ? (
        <ScoreCover label="bracket">
          <p className="mt-3 text-[13px] leading-5 text-pewter">
            {draw.visible.length} of {matches.length} series in named rounds.{" "}
            <span className="hidden sm:inline">Lines follow winners to the next round. </span>Select a match for
            details.
          </p>
          <ArchiveDraw
            lanes={draw.lanes}
            last={draw.last}
            focus={focus}
            choose={(id) => change({ player: id ? String(id) : "" })}
          />
          {selected && (
            <button className="more-link mt-5" type="button" onClick={() => open(focus)}>
              All series for {selected.name} →
            </button>
          )}
        </ScoreCover>
      ) : view === "records" ? (
        <ScoreCover label="player records">
          <Records matches={matches} title="Player records" select={open} />
        </ScoreCover>
      ) : view === "groups" && group ? (
        <ScoreCover label="group results" key={group.name}>
          <Records key={group.name} matches={group.matches} title={group.name} select={open} />
          <div className="mt-7">
            <SeriesList context="tournament" matches={group.matches} title="Group series" hideToggle />
          </div>
        </ScoreCover>
      ) : (
        <>
          {(selected || group) && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {selected && (
                <button type="button" className="control" onClick={() => change({ player: "" })}>
                  {selected.name}
                  <X size={15} aria-hidden />
                  <span className="sr-only">Remove player filter</span>
                </button>
              )}
              {group && (
                <button type="button" className="control" onClick={() => change({ group: "" })}>
                  {group.name}
                  <X size={15} aria-hidden />
                  <span className="sr-only">Remove group filter</span>
                </button>
              )}
            </div>
          )}
          <SeriesList context="tournament" key={values.player + "/" + values.group} matches={all} />
        </>
      )}
    </div>
  );
}
