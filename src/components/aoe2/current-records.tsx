"use client";

import { useEffect, useState } from "react";
import { countryPath } from "@/lib/aoe2/countries";
import { getCountryName } from "@/lib/countries";
import { CountryFlag } from "@/components/ui/country-flag";
import { aliasesOf, countryOf, teamPath } from "@/lib/aoe2/identity";
import { latestEvent, latestPlayer } from "@/lib/aoe2/freshness";
import { day, EO, HUB, range } from "@/lib/aoe2/calendar";
import type { Competition, Competitor } from "@/lib/aoe2/catalog";
import { CalendarDownload } from "./calendar-download";
import { archiveEvent } from "@/lib/aoe2/identity";
import { Source, Stats } from "./elements";

export function ProfileDetails({
  initial,
  linked,
  asOf,
  account,
  latestResult,
}: {
  latestResult?: string | null;
  account?: number;
  initial: Competitor;
  linked: number;
  asOf: string;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof latestPlayer>>>(null);
  useEffect(() => {
    let cancelled = false;
    latestPlayer(initial, asOf)
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initial, asOf]);
  const p = data?.player.id === initial.id ? data.player : initial;
  const country = countryOf(p);
  const aliases = aliasesOf(p);
  return (
    <div>
      <Stats
        compact
        items={[
          ["Tournament rank", p.rank ? "#" + p.rank : "Unranked"],
          ["Tournament Elo", p.elo],
          ["Peak Elo", p.peak],
          ["Linked events", linked],
          latestResult
            ? ["Latest dated result", day(latestResult)]
            : ["Last listed activity", p.lastPlayed ? day(p.lastPlayed) : null],
        ]}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:mt-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-pewter">
          {country && (
            <a href={countryPath(country)} className="flex items-center gap-2 hover:text-amber hover:underline">
              <CountryFlag code={country} /> {getCountryName(country)}
            </a>
          )}
          {p.team && (
            <a
              className="text-amber hover:underline"
              href={p.newTeam ? HUB + "/players?team=" + encodeURIComponent(p.team) : teamPath(p.team)}
            >
              {p.team}
            </a>
          )}
          {account && (
            <a className="inline-flex min-h-7 items-center text-amber hover:underline" href="#ranked">
              Ranked DE ↓
            </a>
          )}
          {!!aliases.length && (
            <span className="[overflow-wrap:anywhere]">
              Also known as {p.aliases?.length ? p.aliases.join(", ") : aliases[0]}
            </span>
          )}
        </div>
        <Source href={EO + p.path} date={data?.checked ?? asOf} />
      </div>
      {latestResult && p.lastPlayed && p.lastPlayed !== latestResult && (
        <p className="mt-2 text-xs leading-5 text-pewter">
          Tournament Elo lists activity on {day(p.lastPlayed)}. The date above uses the latest dated archive
          match with a reported result.
        </p>
      )}
    </div>
  );
}

export function EventDates({
  initial,
  asOf,
}: {
  initial: Pick<
    Competition,
    "id" | "start" | "end" | "name" | "path" | "firstSeries" | "lastSeries" | "listedEnd" | "evidence"
  >;
  asOf: string;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof latestEvent>>>(null);
  useEffect(() => {
    let cancelled = false;
    latestEvent(initial.id, asOf)
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [initial.id, asOf]);
  const fresh = data?.event.id === initial.id ? data.event : undefined;
  const listedEnd = fresh?.end ?? initial.listedEnd ?? initial.end;
  const end = initial.evidence?.end ?? listedEnd;
  const event = fresh && fresh.start <= end ? { ...fresh, end } : initial;
  const outside =
    initial.firstSeries &&
    initial.lastSeries &&
    (initial.firstSeries < event.start || initial.lastSeries > event.end);
  return (
    <div className="mt-1 text-sm text-pewter sm:mt-2 sm:text-base">
      {range(event.start, event.end)}
      {outside && (
        <span className="mt-1 block text-sm">
          Recorded series · {range(initial.firstSeries!, initial.lastSeries!)}
        </span>
      )}
      {initial.evidence && listedEnd !== event.end ? (
        <span className="mt-1 block text-xs">
          End date from {initial.evidence.source}. AoE Tournament Elo lists {day(listedEnd)}.
        </span>
      ) : (
        <span className="mt-1 block text-xs min-[380px]:max-sm:inline">
          <span aria-hidden className="hidden min-[380px]:max-sm:inline">
            {" "}
            ·{" "}
          </span>
          Dates checked {day(data?.checked ?? asOf)}
        </span>
      )}
      {event.end >= asOf && (
        <div className="mt-3">
          <CalendarDownload
            event={{ ...event, href: archiveEvent(initial.id), eloId: initial.id, source: EO + event.path }}
          />
        </div>
      )}
    </div>
  );
}
