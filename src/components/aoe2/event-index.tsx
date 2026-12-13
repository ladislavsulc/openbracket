"use client";

import { dateLeads, dateCheckTerms, dateCheckPath } from "@/lib/aoe2/date-leads";
import { eventPeriod, seasonOptions } from "@/lib/aoe2/eras";
import { EraNote } from "./era-note";
import { guestStandings } from "@/lib/aoe2/guest-events";
import { leagueFinal } from "@/lib/aoe2/team-history";

import { useDeadlines } from "@/components/tournament/entry-link";
import { useDeferredValue, useMemo } from "react";
import { useCurrentPage } from "@/components/runtime/current-page";
import { reviewReason } from "@/lib/aoe2/coverage";
import { playerSearch } from "@/lib/aoe2/client";
import { gameCalendar } from "@/lib/aoe2/listings";
import { period, searchText, type CalendarEntry } from "@/lib/aoe2/calendar";
import {
  Choice,
  Count,
  DirectoryResults,
  Filters,
  Pager,
  pageSlice,
  SearchBox,
  selectPage,
  useCatalog,
  useFilters,
} from "./directory";
import { EventRow } from "./event-row";
import { Source } from "./elements";

export function EventIndex({
  initial,
  local: published,
  count,
  today: rendered,
  asOf,
}: {
  initial: CalendarEntry[];
  local: CalendarEntry[];
  count: number;
  today: string;
  asOf: string;
}) {
  const pageData = useCurrentPage("aoe2");
  const today = pageData?.today ?? rendered;
  const local = pageData?.props.local ?? published;
  const { data, warning } = useCatalog("tournaments");
  const { values, change, reset, filtered } = useFilters({
    q: "",
    year: "",
    status: "",
    coverage: "",
    page: "1",
  });
  const calendar = useMemo(() => (data ? gameCalendar(data.events, local) : initial), [data, local, initial]);
  const now = useDeadlines(local.map((row) => row.registrationDeadline));
  const events = useMemo(() => new Map(data?.events.map((event) => [event.id, event])), [data]);
  const players = useMemo(() => new Map(data?.players.map((p) => [p.id, playerSearch(p)])), [data]);
  const years = useMemo(() => {
    const years = new Set<string>();
    for (const e of calendar) {
      years.add(e.start.slice(0, 4));
      years.add(e.end.slice(0, 4));
    }
    return [...years].sort().reverse();
  }, [calendar]);
  const q = useDeferredValue(values.q);
  const results = useMemo(() => {
    const tokens = q.trim().split(/\s+/).map(searchText).filter(Boolean);
    const rows = calendar.filter((row) => {
      if (!eventPeriod(values.year, row)) return false;
      if (
        values.status === "signup"
          ? !(row.registrationDeadline && Date.parse(row.registrationDeadline) > now)
          : values.status && period(row, today) !== values.status
      )
        return false;
      if (values.coverage === "local" && !row.slug) return false;
      if (values.coverage === "roster" && !row.entrants.length && !row.entrantNames?.length) return false;
      if (values.coverage === "archive" && !row.eloId) return false;
      if (values.coverage === "official" && row.kind !== "official") return false;
      if (values.coverage === "community" && row.kind !== "community") return false;
      if (values.coverage === "team" && row.kind !== "team" && !(row.size && row.size > 1)) return false;
      const source = row.eloId ? events.get(row.eloId) : undefined;
      if (
        values.coverage === "scores" &&
        row.listing !== leagueFinal &&
        !guestStandings.get(row.listing ?? "")?.final &&
        !(source?.outcomes ?? source?.recorded)
      )
        return false;
      if (values.coverage === "review" && !(source && reviewReason(source, today))) return false;
      if (
        values.coverage === "partial" &&
        !(source && ["done_selectively", "incomplete"].includes(source.state))
      )
        return false;
      if (!tokens.length) return true;
      const name = searchText(
        row.name + " " + (row.format || "") + " " + row.start.slice(0, 4) + " " + row.end.slice(0, 4),
      );
      return tokens.every(
        (token) =>
          name.includes(token) ||
          row.entrantNames?.some((label) => searchText(label).includes(token)) ||
          row.entrants.some((id) => players.get(id)?.includes(token)),
      );
    });
    const ordering = { current: 0, upcoming: 1, past: 2, cancelled: 3 };
    return rows.sort((a, b) => {
      const bucket = period(a, today);
      const priority = ordering[bucket] - ordering[period(b, today)];
      return (
        priority ||
        (bucket === "upcoming"
          ? a.start.localeCompare(b.start)
          : bucket === "current"
            ? Number(b.status === "live") - Number(a.status === "live") || a.end.localeCompare(b.end)
            : b.end.localeCompare(a.end))
      );
    });
  }, [calendar, players, events, q, values.year, values.status, values.coverage, today, now]);

  const page = pageSlice(results, values.page);
  const words = q.split(/\s+/).map(searchText).filter(Boolean);
  const leads =
    words.length || values.coverage === "review"
      ? dateLeads.filter((row) => words.every((word) => dateCheckTerms(row).includes(word)))
      : [];
  const labels = { current: "In progress", upcoming: "Upcoming", past: "Past events", cancelled: "Cancelled" };
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search events or players"
          placeholder="Event or player"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.year, values.status, values.coverage].filter(Boolean).length}>
          <Choice
            label="Event status"
            value={values.status}
            onChange={(status) => change({ status })}
            options={[
              ["", "All dates"],
              ["signup", "Registration open"],
              ["current", "In progress"],
              ["upcoming", "Upcoming"],
              ["past", "Past events"],
              ["cancelled", "Cancelled"],
            ]}
          />
          <Choice
            label="Year"
            value={values.year}
            onChange={(year) => change({ year })}
            options={seasonOptions(years)}
          />
          <Choice
            label="Event coverage"
            value={values.coverage}
            onChange={(coverage) => change({ coverage })}
            options={[
              ["", "All sources"],
              ["local", "Organizer pages"],
              ["official", "World’s Edge"],
              ["community", "Community listings"],
              ["team", "Team games"],
              ["archive", "Tournament Elo"],
              ["roster", "Has player list"],
              ["scores", "Has scores"],
              ["partial", "Partial coverage"],
              ["review", "Needs review"],
            ]}
          />
        </Filters>
      </div>
      <EraNote value={values.year} by="events" />
      {warning}
      <DirectoryResults name="tournaments" waiting={!data && !warning} reset={filtered ? reset : undefined}>
        <Count
          count={data || filtered ? results.length : count}
          unit="tournament"
          emptyLabel={
            leads.length
              ? (leads.length === 1 ? "1 event" : leads.length + " events") + " awaiting confirmation"
              : undefined
          }
          reset={filtered ? reset : undefined}
        >
          <Source date={data?.eventsChecked?.slice(0, 10) ?? data?.asOf ?? asOf}>
            OpenBracket + AoE Tournament Elo
          </Source>
        </Count>
        {leads.length > 0 && (
          <aside
            aria-label="Dates to confirm"
            className="my-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-pewter"
          >
            <p>
              {leads.length === 1
                ? "This event needs a confirmed date before you can add it to your calendar."
                : "These events need confirmed dates before you can add them to your calendar."}
            </p>
            {leads.map((row) => (
              <div key={row.slug} className="mt-1">
                <a className="more-link" href={dateCheckPath(row)}>
                  {row.name} · Check sources →
                </a>
              </div>
            ))}
          </aside>
        )}
        {page.shown.map((row, i) => {
          const status = period(row, today);
          const first = i === 0 || period(page.shown[i - 1], today) !== status;
          return (
            <div key={row.href}>
              {first && <h2 className="small-title mt-5 border-b border-line pb-2.5">{labels[status]}</h2>}
              <EventRow row={row} today={today} />
              {values.coverage === "review" && row.eloId && events.has(row.eloId) && (
                <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-pewter">
                  <span>{reviewReason(events.get(row.eloId)!, today)}</span>
                  <a className="more-link" href={row.source} target="_blank" rel="noreferrer">
                    Check source ↗
                  </a>
                  <a className="more-link" href={"/games/aoe2/coverage?event=" + row.eloId + "#suggest"}>
                    Suggest a correction →
                  </a>
                </div>
              )}
            </div>
          );
        })}
        <Pager {...page} onChange={(next) => selectPage(next, change)} />
      </DirectoryResults>
    </div>
  );
}
