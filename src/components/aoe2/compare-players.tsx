"use client";

import { useMemo } from "react";
import { useResults } from "./use-results";
import { meetingsFor, percent } from "@/lib/aoe2/series";
import { CommunityResults } from "./organizer-results";
import { SeriesList } from "./series-list";
import { seriesType, seriesTypes } from "@/lib/aoe2/timeline";
import { seasonOptions, seriesPeriod } from "@/lib/aoe2/eras";
import { matchYear } from "@/lib/aoe2/career";
import { EraNote } from "./era-note";
import { Choice, useCatalog, useFilters } from "./directory";
import { PlayerPicker } from "./player-picker";
import { useLocalIndex } from "./local-links";
import { History } from "./history";
import { PlayerName, Source } from "./elements";
import type { Competitor } from "@/lib/aoe2/catalog";
import { day } from "@/lib/aoe2/calendar";
import { teamPath } from "@/lib/aoe2/identity";

export function PlayerComparison({ initial }: { initial: Competitor[] }) {
  const { data, warning } = useCatalog();
  const local = useLocalIndex();
  const { results, unavailable } = useResults();
  const { values, change } = useFilters({ a: "", b: "", year: "", kind: "", community: "" });
  const players = data?.players ?? initial;
  const a = players.find((p) => p.id === Number(values.a)) ?? initial[0];
  const b =
    players.find((p) => p.id === Number(values.b) && p.id !== a.id) ?? initial.find((p) => p.id !== a.id)!;
  const left = useMemo(() => new Set([b.id]), [b.id]);
  const right = useMemo(() => new Set([a.id]), [a.id]);
  const common = (data?.events ?? []).filter((e) => e.roster.includes(a.id) && e.roster.includes(b.id));
  const all = useMemo(
    () => meetingsFor(a, b, data?.events ?? [], results, local.data),
    [a, b, data, results, local.data],
  );
  const community = values.community === "1";
  const meetings = useMemo(
    () => (community ? all : all.filter((m) => m.origin !== "community")),
    [all, community],
  );
  const years = useMemo(
    () => [...new Set(meetings.flatMap((m) => matchYear(m) ?? []))].sort().reverse(),
    [meetings],
  );
  const filtered = useMemo(
    () => meetings.filter((m) => seriesPeriod(values.year, m) && seriesType(values.kind, m)),
    [values.year, values.kind, meetings],
  );
  const selected = [a, b];
  const weekly = selected.map((p) => results?.weekly.find((w) => w.id === p.id));

  return (
    <>
      {warning}
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-6">
        {selected.map((p, index) => (
          <section key={index} className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <PlayerName player={p} />
              {p.team && (
                <a
                  className="text-sm text-pewter hover:text-amber"
                  href={p.newTeam ? "/games/aoe2/players?team=" + encodeURIComponent(p.team) : teamPath(p.team)}
                >
                  {p.team}
                </a>
              )}
            </div>
            <PlayerPicker
              label={index ? "Second player" : "First player"}
              placeholder={"Replace " + p.name}
              players={players}
              exclude={index ? right : left}
              clearAfterSelect
              onSelect={(next) =>
                change(
                  index ? { a: String(a.id), b: String(next.id) } : { a: String(next.id), b: String(b.id) },
                )
              }
            />
          </section>
        ))}
      </div>
      <table className="mt-5 w-full table-fixed text-center text-sm tabular-nums sm:text-base">
        <thead>
          <tr className="border-b border-line">
            <th className="py-3 font-semibold [overflow-wrap:anywhere]" scope="col">
              {a.name}
            </th>
            <th className="table-label" scope="col">
              Tournament record
            </th>
            <th className="py-3 font-semibold [overflow-wrap:anywhere]" scope="col">
              {b.name}
            </th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Rank", ...selected.map((p) => (p.rank ? "#" + p.rank : "Unranked"))],
            ["Elo", a.elo, b.elo],
            ["Peak Elo", a.peak, b.peak],
            [
              "Linked events",
              ...selected.map((p) => data?.events.filter((e) => e.roster.includes(p.id)).length),
            ],
            ...(weekly.some(Boolean)
              ? [
                  ["Series won", ...weekly.map((w) => (w ? w.wins + " of " + w.series : null))],
                  ["Win rate", ...weekly.map((w) => (w ? percent(w.wins, w.series) : null))],
                ]
              : []),
            ["Last series", ...selected.map((p) => (p.lastPlayed ? day(p.lastPlayed) : null))],
          ].map(([label, first, second]) => (
            <tr key={label} className="border-b border-line">
              <td className="py-3 font-medium">{first ?? "–"}</td>
              <th scope="row" className="table-label">
                {label}
              </th>
              <td className="py-3 font-medium">{second ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3">
        <Source date={data?.playersChecked?.slice(0, 10) ?? data?.asOf} />
      </div>
      <section className="my-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Head to head</h2>
          {!!meetings.length && (
            <div className="flex min-w-0 flex-wrap gap-2">
              <Choice
                label="Meeting period"
                value={values.year}
                onChange={(year) => change({ year })}
                options={seasonOptions(years)}
              />
              <Choice
                label="Meeting type"
                value={values.kind}
                onChange={(kind) => change({ kind })}
                options={seriesTypes}
              />
            </div>
          )}
        </div>
        <CommunityResults
          series={all}
          selected={community}
          change={(on) => change({ community: on ? "1" : "", year: "" })}
        />
        <EraNote value={values.year} by="series" />
        <p className="mt-2 text-sm leading-6 text-pewter" role="status">
          {unavailable || (!data && warning)
            ? "Archive scores are unavailable. Showing any organizer results we could load."
            : !results || !data
              ? "Checking results…"
              : filtered.length
                ? filtered.length +
                  " scored series from the tournament archive and linked organizer pages. Some rounds may be missing."
                : meetings.length
                  ? "No meetings in this selection. Change the period or series type."
                  : all.length
                    ? "No archive or verified organizer results for this pairing."
                    : "No scored meetings found. Sharing a tournament roster doesn’t mean the players met."}
          {local.error && " Organizer results are temporarily unavailable."}
        </p>
        {(values.year || values.kind) && (
          <button className="more-link mt-2" onClick={() => change({ year: "", kind: "" })}>
            Clear meeting filters
          </button>
        )}
        <SeriesList
          key={[a.id, b.id, values.year, values.kind].join("-")}
          matches={filtered}
          context="compare"
        />
        {results?.weeklyChecked && (
          <div className="mt-4">
            <Source href="https://aoe-elo.com/" date={results.weeklyChecked.slice(0, 10)}>
              Series totals and win rates
            </Source>
          </div>
        )}
      </section>
      {data && <History events={common} title="Shared tournament rosters" />}
    </>
  );
}
