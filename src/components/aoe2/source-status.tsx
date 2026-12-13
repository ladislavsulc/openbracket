"use client";

import { CircleCheck, Clock3 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { day, EO, HUB, number } from "@/lib/aoe2/calendar";
import { listings, officialChecked } from "@/lib/aoe2/listings";
import { ageDays, competitionCoverage, deCoverage, listingReview } from "@/lib/aoe2/coverage";
import { useCatalog } from "./directory";
import { useLocalIndex } from "./local-links";
import { Source } from "./elements";
import { DeCoverage } from "./de-coverage";
import { HostedComparison } from "./hosted-comparison";

type Snapshot = Omit<ReturnType<typeof competitionCoverage>, "review" | "empty">;

export function SourceStatus({
  asOf,
  players,
  events,
  snapshot,
  teams,
  weekly,
  trends,
  de,
}: {
  de: ReturnType<typeof deCoverage>;
  asOf: string;
  players: number;
  events: number;
  snapshot: Snapshot;
  teams: number;
  weekly?: string;
  trends: number;
}) {
  // Evidence links can open far below this section. Leave the release totals in place
  // until they are visible so background updates do not shift an open form.
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = section.current;
    if (!target || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      setVisible(true);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  const { data: catalog, warning } = useCatalog("both", visible);
  const { data: local, error } = useLocalIndex(visible);
  const [today, setDay] = useState(asOf);
  useEffect(() => {
    setDay(new Date().toISOString().slice(0, 10));
  }, []);
  const latestDe = useMemo(
    () => (catalog ? deCoverage(catalog.events, catalog.players, today) : de),
    [catalog, today, de],
  );
  const current = useMemo(() => catalog && competitionCoverage(catalog.events, today), [catalog, today]);
  const coverage = current ?? snapshot;
  const count = catalog?.events.length ?? events;
  const notices = listingReview(listings, today);
  const rows = [
    {
      label: "Tournament players",
      href: "/players",
      count: catalog?.players.length ?? players,
      date: catalog?.playersChecked?.slice(0, 10) ?? asOf,
      due: 1,
    },
    {
      label: "1v1 events",
      href: "/tournaments?coverage=archive",
      count,
      date: catalog?.eventsChecked?.slice(0, 10) ?? asOf,
      due: 1,
    },
    {
      label: "Official listings",
      href: "/tournaments?coverage=official",
      count: listings.filter((e) => e.kind === "official").length,
      date: officialChecked,
      due: 1,
    },
    { label: "Team pages", href: "/teams", count: teams, date: asOf, due: 7 },
    {
      label: "Series results",
      href: "/tournaments?coverage=scores",
      count: coverage.total,
      date: coverage.latest,
      due: 1,
    },
    { label: "Player trends", href: "/players?status=ranked", count: trends, date: weekly, due: 7 },
  ];
  const pending = local?.events.filter(
    (e) => e.end < today && (e.status === "live" || e.status === "upcoming"),
  );

  return (
    <section ref={section}>
      <h2 className="section-title">Competition coverage</h2>
      <div className="mt-4">
        <div className="table-label flex items-center justify-between border-b border-line pb-2">
          <span>Source data</span>
          <span>Last check</span>
        </div>
        {rows.map((row) => {
          const recent = ageDays(today, row.date) <= row.due;
          return (
            <a
              className="row-link flex items-center justify-between gap-2 py-3.5"
              key={row.label}
              href={HUB + row.href}
            >
              <span className="row-title text-sm">{row.label}</span>
              <strong className="ml-auto font-mono text-base font-medium text-chalk sm:text-lg">
                {number(row.count)}
              </strong>
              <span className="table-label flex w-28 shrink-0 items-center justify-end gap-1.5 sm:w-36">
                {recent ? (
                  <CircleCheck size={15} aria-label="Recent" className="text-emerald" />
                ) : (
                  <Clock3 size={15} aria-label="Check overdue" className="text-amber" />
                )}
                {row.date ? day(row.date) : "Unchecked"}
              </span>
            </a>
          );
        })}
      </div>
      {warning}
      <DeCoverage data={latestDe} />
      <a className="more-link min-h-9" href={HUB + "/coverage/players"}>
        Check player records and missing results →
      </a>
      <p className="mt-4 text-sm leading-6 text-pewter">
        We checked rosters for {number(coverage.checked)} of {number(count)} events and linked{" "}
        {number(coverage.rosterPlayers)} players. Of {number(coverage.tables)} score tables checked,{" "}
        <a className="text-chalk underline underline-offset-4" href={HUB + "/tournaments?coverage=scores"}>
          {number(coverage.scored)} have results
        </a>
        . The source marks{" "}
        <a className="text-chalk underline underline-offset-4" href={HUB + "/tournaments?coverage=partial"}>
          {number(coverage.partial)} events
        </a>{" "}
        as selective or incomplete. Each event shows its check date. Of {number(coverage.pairings)} pairings,{" "}
        {number(coverage.pairings - coverage.total)} have no score, winner or ruling and appear on the event
        sheet only.
      </p>
      <div className="mt-3">
        <Source href={EO + "/about"}>AoE Tournament Elo · Scope and rating rules</Source>
      </div>
      {local && (
        <p className="mt-3 text-sm leading-6 text-pewter">
          OpenBracket also hosts{" "}
          <a className="text-chalk underline underline-offset-4" href={HUB + "/tournaments?coverage=local"}>
            {number(local.events.length)} organizer pages
          </a>{" "}
          for AoE2. Linked events appear once in the calendar.
        </p>
      )}
      {error && (
        <p className="mt-3 text-sm text-pewter" role="status">
          Organizer pages are temporarily unavailable.
        </p>
      )}
      {(current || pending?.length || notices.length > 0) && (
        <div className="mt-6">
          <h3 className="small-title">Editor checklist</h3>
          {pending?.map((row) => (
            <a
              className="row-link flex items-center justify-between gap-3 py-3 text-sm"
              key={row.href}
              href={"/studio/" + row.slug}
            >
              <span className="row-title">{row.name}</span>
              <span className="shrink-0 text-amber">End date passed →</span>
            </a>
          ))}
          {!!notices.length && (
            <details className="border-b border-line pt-3 pb-2">
              <summary className="cursor-pointer py-2 text-sm font-medium hover:text-amber">
                Check {notices.length} {notices.length === 1 ? "announcement" : "announcements"}
              </summary>
              {notices.map(({ item, reason }) => (
                <a
                  className="row-link flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  key={item.slug}
                  href={item.source}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span className="row-title min-w-0 flex-1">{item.name}</span>
                  <span className="text-pewter">{reason} ↗</span>
                </a>
              ))}
            </details>
          )}
          {current &&
            (current.review.length > 0 ? (
              <>
                {current.review.slice(0, 4).map(({ event, reason }) => (
                  <a
                    className="row-link flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    key={event.id}
                    href={EO + event.path}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <span className="row-title min-w-0 flex-1">{event.name}</span>
                    <span className="text-pewter">{reason} ↗</span>
                  </a>
                ))}
                <a className="more-link mt-3" href={HUB + "/tournaments?coverage=review"}>
                  Review {number(current.review.length)} {current.review.length === 1 ? "event" : "events"} →
                </a>
              </>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-sm text-pewter">
                <CircleCheck size={16} className="text-emerald" aria-hidden />
                No roster or result checks are overdue.
              </p>
            ))}
        </div>
      )}
      {local && catalog && <HostedComparison data={local} events={catalog.events} />}
    </section>
  );
}
