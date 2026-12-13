"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight, Trophy } from "lucide-react";
import { HUB, number, searchText } from "@/lib/aoe2/calendar";
import { bySeason, matchYear, rivals, type MainFinish } from "@/lib/aoe2/career";
import { archiveEvent } from "@/lib/aoe2/identity";
import { isEra, seasonOptions, seriesPeriod } from "@/lib/aoe2/eras";
import { EraNote } from "./era-note";
import { percent, seriesTotals, type Match } from "@/lib/aoe2/series";
import { seriesPath } from "@/lib/aoe2/tournament-series";
import { Choice, SearchBox, useFilters, useInteractive } from "./directory";
import { PlayerFace, SectionHead } from "./elements";
import { ScoreCover, ScoreToggle } from "./follow-controls";
import { PlayerEvents, type PlayerAppearance } from "./player-events";
import type { ActiveSource } from "@/lib/aoe2/live-scores";
import { useCurrentMatches } from "./use-score-updates";
import { UpdatedScores } from "./updated-scores";
import { CommunityResults, usePlayerResults } from "./organizer-results";
import { SeriesList } from "./series-list";

const RatingHistory = dynamic(() => import("./rating-history").then((m) => m.RatingHistory));

function Split({ won, lost }: { won: number; lost: number }) {
  const total = won + lost;
  return (
    <div className="flex items-center gap-2">
      <span
        className="relative hidden h-1.5 flex-1 overflow-hidden rounded-sm bg-line min-[450px]:block"
        aria-hidden
      >
        <span
          className="absolute inset-y-0 left-0 bg-amber"
          style={{ width: total ? (100 * won) / total + "%" : "0" }}
        />
      </span>
      <span className="w-14 shrink-0 text-right font-mono text-[13px] tabular-nums">{percent(won, total)}</span>
    </div>
  );
}

function Record({
  matches,
  id,
  finishes,
  choose,
}: {
  matches: Match[];
  id: number;
  finishes: MainFinish[];
  choose: (year: string) => void;
}) {
  const years = bySeason(matches, id);
  const overall = seriesTotals(matches, id);
  const [all, more] = useState(false);
  return (
    <div className="mt-5 space-y-8">
      <RatingHistory id={id} matches={matches} />
      <section>
        <h2 className="section-title">Results by year</h2>
        <p className="mt-2 text-sm leading-6 text-pewter">
          Select a year to see the series. This archive counts decisions and excludes undecided series from win
          rates.
        </p>
        <table className="mt-3 w-full table-fixed text-left text-sm tabular-nums">
          <caption className="sr-only">Recorded series and game scores, wins first</caption>
          <thead className="table-label">
            <tr>
              <th className="w-[19%] py-3">Year</th>
              <th className="w-[24%]">Series</th>
              <th className="w-[26%]">Games</th>
              <th className="text-right">Win %</th>
            </tr>
          </thead>
          <tbody>
            {[{ ...overall, year: "" }, ...years].map((row) => (
              <tr key={row.year} className="border-t border-line">
                <th className="py-1">
                  <button
                    className="inline-flex min-h-10 items-center text-amber hover:underline"
                    onClick={() => choose(row.year)}
                  >
                    {row.year || "All"}
                    <ChevronRight className="hidden sm:block" size={14} aria-hidden />
                  </button>
                </th>
                <td>
                  {row.wins}–{row.losses}
                </td>
                <td>
                  {row.gamesWon}–{row.gamesLost}
                </td>
                <td>
                  <Split won={row.wins} lost={row.losses} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-[13px] leading-5 text-pewter">
          Wins–losses in the selected 1v1 records. {number(overall.decisions)} by decision ·{" "}
          {number(overall.unresolved)} without a winner. Missing game scores do not add games.
        </p>
      </section>
      {!!finishes.length && (
        <section>
          <SectionHead title="Main event finishes" />
          <p className="mt-2 text-sm text-pewter">
            {finishes.filter((f) => f.won).length} first places · {finishes.filter((f) => !f.won).length} second
            places
          </p>
          <ul className="mt-3">
            {finishes.slice(0, all ? undefined : 8).map((f) => (
              <li key={f.id} className="row-link flex items-center gap-3 py-3 text-sm sm:gap-5">
                <div
                  className={
                    "inline-flex w-14 shrink-0 items-center gap-1 " + (f.won ? "text-amber" : "text-pewter")
                  }
                >
                  <Trophy aria-hidden size={15} />
                  {f.won ? "1st" : "2nd"}
                </div>
                <div className="min-w-0 flex-1">
                  <a className="row-title" href={archiveEvent(f.id)}>
                    {f.name}
                  </a>
                  <p className="mt-1 text-xs text-pewter">
                    {f.year} · {f.fromFinal ? "Recorded final" : "Published placement"}
                  </p>
                </div>
                <a
                  className="more-link"
                  href={seriesPath(f.series)}
                  aria-label={"Tournament series for " + f.name}
                >
                  Series <ArrowRight size={14} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          {finishes.length > 8 && (
            <button className="control mt-3" onClick={() => more(!all)}>
              {all ? "Show fewer" : "Show all " + finishes.length + " finishes"}
            </button>
          )}
          <p className="mt-3 text-[13px] leading-5 text-pewter">
            Includes first and second place in the main events of our indexed{" "}
            <a href={HUB + "/tournaments/series"} className="text-amber underline underline-offset-2">
              tournament series
            </a>
            . Other events, qualifiers and disputed placements are excluded.
          </p>
        </section>
      )}
    </div>
  );
}

function Rivals({ matches, id, community }: { matches: Match[]; id: number; community: boolean }) {
  const [query, setQuery] = useState("");
  const [limit, more] = useState(12);
  const opponents = useMemo(() => rivals(matches, id), [matches, id]);
  const names = opponents.filter((row) => searchText(row.name).includes(searchText(query)));
  return (
    <section className="mt-5">
      <SectionHead title="Head to head">
        <SearchBox
          label="Filter opponents"
          value={query}
          onChange={(q) => {
            setQuery(q);
            more(12);
          }}
        />
      </SectionHead>
      <p className="mt-2 text-sm leading-6 text-pewter">
        Most frequent opponents first. Open a comparison to see every season.
      </p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_70px_23%_18px] items-center gap-2 text-left sm:grid-cols-[minmax(0,1fr)_90px_84px_28%_22px] sm:gap-4">
        <span className="table-label">Opponent</span>
        <span className="table-label">Series</span>
        <span className="table-label hidden sm:block">Games</span>
        <span className="table-label text-right">Win %</span>
      </div>
      {names.slice(0, limit).map((row) => (
        <a
          key={row.id}
          href={HUB + "/players/compare?a=" + id + "&b=" + row.id + (community ? "&community=1" : "")}
          className="row-link grid grid-cols-[minmax(0,1fr)_70px_23%_18px] items-center gap-2 py-3 text-sm tabular-nums hover:text-amber sm:grid-cols-[minmax(0,1fr)_90px_84px_28%_22px] sm:gap-4"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="hidden min-[380px]:inline-flex">
              <PlayerFace player={row} size={29} />
            </span>
            <span className="row-title">
              <span className="sr-only">Compare against </span>
              {row.name}
            </span>
          </span>
          <span>
            <span className="sr-only">Series </span>
            {row.wins}–{row.losses}
          </span>
          <span className="hidden sm:block">
            <span className="sr-only">Games </span>
            {row.gamesWon}–{row.gamesLost}
          </span>
          <Split won={row.wins} lost={row.losses} />
          <ChevronRight className="shrink-0 text-pewter" size={16} aria-hidden />
        </a>
      ))}
      {!names.length && (
        <p className="mt-5 text-sm text-pewter" role="status">
          No opponents match that name.
        </p>
      )}
      {names.length > limit && (
        <button className="control mt-3" onClick={() => more(limit + 25)}>
          Show more opponents
        </button>
      )}
    </section>
  );
}

export function PlayerCareer({
  id,
  name,
  initial,
  sources,
  events,
  finishes,
}: {
  id: number;
  name: string;
  initial: Match[];
  sources: ActiveSource[];
  events: PlayerAppearance[];
  finishes: MainFinish[];
}) {
  const { matches: base, checked } = useCurrentMatches(initial, sources, id);
  const { values, change } = useFilters({ view: "", year: "", community: "" });
  const { matches: all, incomplete } = usePlayerResults(id, name, base);
  const community = values.community === "1";
  const matches = useMemo(
    () => (community ? all : all.filter((m) => m.origin !== "community")),
    [all, community],
  );
  const ready = useInteractive();
  const years = useMemo(
    () => [...new Set(matches.flatMap((m) => matchYear(m) ?? []))].sort().reverse(),
    [matches],
  );
  const view = ["events", "career", "rivals"].includes(values.view) ? values.view : "";
  const year = isEra(values.year) || years.includes(values.year) ? values.year : "";
  const rows = useMemo(() => (year ? matches.filter((m) => seriesPeriod(year, m)) : matches), [year, matches]);
  const eventList = <PlayerEvents events={events} id={id} matches={base} />;
  if (!all.length && !incomplete) return eventList;
  return (
    <div className="min-w-0">
      <div className="player-views mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-5 sm:gap-3">
        <div
          role="group"
          aria-label="Player record"
          className="inline-flex max-w-full items-center gap-0.5 rounded-lg border border-line bg-surface p-1"
        >
          {[
            ["", "Results"],
            ["events", "Events"],
            ["career", "Career"],
            ["rivals", "Rivals"],
          ].map(([key, title]) => (
            <button
              key={key}
              type="button"
              disabled={!ready}
              aria-pressed={key === view}
              className={
                "min-h-9 rounded-md px-2 text-[13px] font-medium min-[420px]:px-3 sm:px-4 sm:text-sm " +
                (key === view ? "bg-amber/15 text-amber" : "text-pewter hover:bg-elevated hover:text-white")
              }
              onClick={() => change({ view: key }, true)}
            >
              {title}
            </button>
          ))}
        </div>
        {(view === "" || view === "rivals") && (years.length > 1 || isEra(year)) && (
          <Choice
            label="Season"
            value={year}
            onChange={(year) => change({ year })}
            options={seasonOptions(years)}
          />
        )}
        {view !== "" && view !== "events" && <ScoreToggle />}
      </div>
      {view !== "events" && (
        <CommunityResults
          series={all}
          selected={community}
          change={(on) => change({ community: on ? "1" : "", year: "" })}
        />
      )}
      {incomplete && (
        <p className="text-sm text-pewter" role="status">
          Some organizer results could not load. Reload to try again.
        </p>
      )}
      {(view === "" || view === "rivals") && <EraNote value={year} by="series" />}
      {(view === "" || view === "rivals") && !rows.length && (
        <p className="my-4 text-sm text-pewter">No series in this period.</p>
      )}
      {view === "" && <UpdatedScores stamp={checked} />}
      {view === "" && <SeriesList key={year} matches={rows} context="player" />}
      {view === "events" && eventList}
      {view === "career" && (
        <ScoreCover label="career results">
          <Record
            id={id}
            matches={matches}
            finishes={finishes}
            choose={(year) => change({ view: "", year }, true)}
          />
        </ScoreCover>
      )}
      {view === "rivals" && (
        <ScoreCover label="head to head">
          <Rivals key={year} id={id} matches={rows} community={community} />
        </ScoreCover>
      )}
    </div>
  );
}
