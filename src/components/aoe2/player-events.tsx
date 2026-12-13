"use client";

import { ChevronRight, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { range, searchText } from "@/lib/aoe2/calendar";
import type { PlayerAppearance } from "@/lib/aoe2/editions.server";
import { archiveEvent } from "@/lib/aoe2/identity";
import { seriesTotals, type Match } from "@/lib/aoe2/series";
import { Choice, SearchBox, useFilters } from "./directory";
import { ScoreToggle, usePreferences } from "./follow-controls";

export type { PlayerAppearance };
const scopes = {
  main: "Main event",
  other: "Qualifier or side event",
  team: "Team event · 1v1s",
  event: "Individual event",
};
const placeLabel = ["", "1st", "2nd", "3rd", "4th"];

export function PlayerEvents({
  events,
  id,
  matches,
}: {
  events: PlayerAppearance[];
  id: number;
  matches: Match[];
}) {
  const { values, change, reset } = useFilters({ event: "", scope: "", finish: "" });
  const [limit, more] = useState(12);
  const { data } = usePreferences();
  const hidden = data?.hideScores;
  const finish = hidden ? "" : values.finish;
  const search = searchText(values.event);
  const filtered = !!(search || values.scope || finish);
  const records = useMemo(() => {
    const groups = new Map<number, Match[]>();
    for (const match of matches) {
      if (!match.eventId || match.origin || match.unscored) continue;
      const group = groups.get(match.eventId) ?? [];
      group.push(match);
      groups.set(match.eventId, group);
    }
    return new Map([...groups].map(([event, rows]) => [event, seriesTotals(rows, id)]));
  }, [matches, id]);
  const rows = events.filter(
    (e) =>
      (!values.scope || e.scope === values.scope) &&
      (!finish || (finish === "placed" ? !!e.place : String(e.place || "") === finish)) &&
      (!search || searchText(e.name + " " + e.start + " " + e.end).includes(search)),
  );

  if (!events.length)
    return <p className="text-sm text-pewter">No linked tournament rosters in this edition of the archive.</p>;
  return (
    <section aria-labelledby="player-history">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title" id="player-history">
          Tournament history{" "}
          <span className="ml-1 font-sans text-sm font-medium tracking-normal text-pewter">{rows.length}</span>
        </h2>
        <ScoreToggle />
      </div>
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Filter by event or year"
          placeholder="Event or year"
          value={values.event}
          onChange={(event) => {
            change({ event });
            more(12);
          }}
        />
        <Choice
          label="Event role"
          value={values.scope}
          onChange={(scope) => {
            change({ scope });
            more(12);
          }}
          options={[
            ["", "All events"],
            ["main", "Main events"],
            ["other", "Qualifiers & side events"],
            ["event", "Other individual events"],
            ["team", "Team events"],
          ]}
        />
        {!hidden && (
          <Choice
            label="Recorded placement"
            value={finish}
            onChange={(value) => {
              change({ finish: value });
              more(12);
            }}
            options={[
              ["", "All finishes"],
              ["placed", "Known finishes"],
              ["1", "First place"],
              ["2", "Second place"],
            ]}
          />
        )}
        {filtered && (
          <button
            className="more-link min-h-9"
            type="button"
            onClick={() => {
              reset();
              more(12);
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <p className="mt-3 text-[13px] leading-5 text-pewter">
        {hidden
          ? "Scores and finishes are hidden."
          : "Series and games show wins–losses in the 1v1 archive. A dash means the placement or score is unknown. Decisions can count without games."}
      </p>
      <ul className="mt-3 border-t border-line">
        {rows.slice(0, limit).map((row) => {
          const record = records.get(row.id);
          const href = archiveEvent(row.id) + (record ? "?player=" + id + "#event-results" : "");
          return (
            <li key={row.id} className="row-link">
              <a className="group flex items-center justify-between gap-2 py-4 text-sm sm:gap-4" href={href}>
                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="row-title [overflow-wrap:anywhere] group-hover:text-amber">{row.name}</div>
                    <div className="mt-1 text-[13px] leading-5 text-pewter">
                      {range(row.start, row.end)} · {scopes[row.scope]}
                    </div>
                  </div>
                  {!hidden && (
                    <div
                      className={
                        "grid w-full max-w-[264px] grid-cols-[1.2fr_1fr_1fr] gap-x-2 tabular-nums" +
                        (!data ? " ob-score-pending" : "")
                      }
                    >
                      <span>
                        <span className="table-label mb-1 block">{row.fromFinal ? "By final" : "Place"}</span>
                        <span
                          className={"inline-flex items-center gap-1 " + (row.place === 1 ? "text-amber" : "")}
                        >
                          {row.place === 1 && <Trophy aria-hidden size={14} />}
                          {row.place ? (placeLabel[row.place] ?? row.place) : row.underReview ? "Review" : "—"}
                        </span>
                      </span>
                      <span>
                        <span className="table-label mb-1 block">Series</span>
                        {record && record.wins + record.losses ? record.wins + "–" + record.losses : "—"}
                      </span>
                      <span>
                        <span className="table-label mb-1 block">Games</span>
                        {record && record.gamesWon + record.gamesLost
                          ? record.gamesWon + "–" + record.gamesLost
                          : "—"}
                      </span>
                    </div>
                  )}
                </div>
                <ChevronRight className="shrink-0 text-pewter group-hover:text-amber" size={16} aria-hidden />
              </a>
            </li>
          );
        })}
      </ul>
      {!rows.length && (
        <p className="py-4 text-sm text-pewter" role="status">
          No events match these filters.
        </p>
      )}
      {rows.length > limit && (
        <button className="control mt-4" type="button" onClick={() => more(limit + 25)}>
          Show {Math.min(25, rows.length - limit)} more
        </button>
      )}
    </section>
  );
}
