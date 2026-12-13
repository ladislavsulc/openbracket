"use client";

import { ArrowRight, CalendarDays, CircleDot, Trophy } from "lucide-react";
import { useMemo } from "react";
import { useCurrentPage } from "@/components/runtime/current-page";
import { gameCalendar } from "@/lib/aoe2/listings";
import { HUB, period, type CalendarEntry } from "@/lib/aoe2/calendar";
import { useCatalog } from "./directory";
import type { Competitor } from "@/lib/aoe2/catalog";
import { EventRow } from "./event-row";
import { RankingTable, SectionHead, Source, CoverageLink } from "./elements";

function CalendarGroup({
  entries,
  kind,
  today,
}: {
  entries: CalendarEntry[];
  kind: "current" | "upcoming" | "past";
  today: string;
}) {
  if (!entries.length) return null;
  const [title, icon] =
    kind === "current"
      ? ["In progress", <CircleDot key="current" size={18} className="text-emerald" aria-hidden />]
      : kind === "upcoming"
        ? ["Upcoming", <CalendarDays key="upcoming" size={18} className="text-ice" aria-hidden />]
        : ["Recently finished", <Trophy key="past" size={18} className="text-amber" aria-hidden />];
  return (
    <section className="mt-6">
      <h2 className="small-title border-b border-line pb-2.5">
        {icon}
        {title}
      </h2>
      {entries.map((row) => (
        <EventRow row={row} key={row.href} today={today} />
      ))}
    </section>
  );
}

type Initial = { calendar: CalendarEntry[]; leaders: Competitor[]; ratingsDay: string; eventDay: string };
export function OverviewTables({
  initial,
  local: published,
  today: rendered,
  children,
}: {
  initial: Initial;
  local: CalendarEntry[];
  today: string;
  children: React.ReactNode;
}) {
  const page = useCurrentPage("aoe2");
  const local = page?.props.local ?? published;
  const today = page?.today ?? rendered;
  const { data, warning } = useCatalog();
  const view = useMemo(
    () =>
      data
        ? {
            calendar: gameCalendar(data.events, local),
            leaders: data.players
              .filter((p) => p.rank !== null)
              .sort((a, b) => a.rank! - b.rank!)
              .slice(0, 8),
            ratingsDay: data.playersChecked?.slice(0, 10) ?? data.asOf,
            eventDay: data.eventsChecked?.slice(0, 10) ?? data.asOf,
          }
        : initial,
    [data, local, initial],
  );
  const current = view.calendar
    .filter((row) => period(row, today) === "current")
    .sort((a, b) => Number(b.status === "live") - Number(a.status === "live") || a.end.localeCompare(b.end));
  const upcoming = view.calendar
    .filter((row) => period(row, today) === "upcoming")
    .sort((a, b) => a.start.localeCompare(b.start));
  const past = view.calendar.filter((row) => period(row, today) === "past");
  return (
    <div className="split mt-7 sm:mt-8">
      <div>
        <SectionHead title="Tournament calendar">
          <div className="flex items-center gap-5">
            <a href={HUB + "/schedule"} className="quiet-link">
              Match schedule
            </a>
            <a href={HUB + "/tournaments"} className="more-link">
              All events <ArrowRight size={15} aria-hidden />
            </a>
          </div>
        </SectionHead>
        {warning}
        <CalendarGroup today={today} kind="current" entries={current.slice(0, 2)} />
        {current.length > 2 && (
          <details className="mt-1">
            <summary className="w-fit py-2 text-sm text-pewter hover:text-amber">
              {current.length - 2} more in progress
            </summary>
            {current.slice(2).map((row) => (
              <EventRow row={row} key={row.href} today={today} />
            ))}
          </details>
        )}
        <CalendarGroup today={today} kind="upcoming" entries={upcoming.slice(0, 4)} />
        <CalendarGroup today={today} kind="past" entries={past.slice(0, 4)} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <CoverageLink />
          <a className="more-link" href="/studio">
            Add a tournament <ArrowRight size={15} aria-hidden />
          </a>
        </div>
        <Source date={view.eventDay}>Archive dates</Source>
      </div>
      <aside className="aside">
        <section>
          <SectionHead title="Tournament rankings" href={HUB + "/players"} link="All players" />
          <Source date={view.ratingsDay} />
          <RankingTable players={view.leaders} compact />
        </section>
        {children}
      </aside>
    </div>
  );
}
