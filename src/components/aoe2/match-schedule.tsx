"use client";

import { useMemo } from "react";
import { ArrowUpRight, CalendarDays, CalendarPlus, Clock3, Download, RefreshCw, Star } from "lucide-react";
import { day, HUB, searchText } from "@/lib/aoe2/calendar";
import {
  fixtureFollowed,
  fixtureLive,
  scheduleCalendar,
  timeInZone,
  type ScheduleItem,
} from "@/lib/aoe2/fixtures";
import { download } from "@/lib/download";
import { Choice, Count, Filters, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";
import { ScoreCover, usePreferences } from "./follow-controls";
import { useSchedule, useScheduleFollows } from "./use-schedule";

const saveTimes = (items: ScheduleItem[], hideNames: boolean) =>
  download("aoe2-schedule.ics", scheduleCalendar(items, hideNames), "text/calendar;charset=utf-8");
const idFor = (item: ScheduleItem) => item.tournament.slug || item.tournament.listing || "";
type Scheduled = { item: ScheduleItem; live: boolean; day: string; time?: string; until?: string };

function FixtureRow({ entry, privateNames }: { entry: Scheduled; privateNames: boolean }) {
  const { item, live, time, until } = entry;
  const { tournament: event } = item;
  const channel = item.channel || event.stream;
  const summary = item.title === event.name;
  return (
    <li className="fixture-row">
      <div className="fixture-clock">
        {time && <time dateTime={item.startsAt}>{time}</time>}
        {live ? (
          <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#ff8585]">
            <span aria-hidden className="size-1.5 rounded-full bg-crimson" />
            Live
          </div>
        ) : (
          until && (
            <time dateTime={item.endsAt} className="block text-xs font-normal text-pewter">
              to {until}
            </time>
          )
        )}
      </div>
      <div className="min-w-0">
        {summary ? (
          <a href={item.href} className="row-title break-words">
            {event.name}
          </a>
        ) : (
          <ScoreCover label="match">
            <a href={item.href} className="row-title break-words">
              {item.title}
            </a>
          </ScoreCover>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 text-pewter">
          {!summary && (
            <a className="hover:text-amber hover:underline" href={event.href}>
              {event.name}
            </a>
          )}
          {item.stage && !privateNames && <span>· {item.stage}</span>}
          {item.format && (
            <span>
              {summary ? "" : "· "}
              {item.format}
            </span>
          )}
          {item.status === "completed" && <span>· Finished</span>}
        </div>
      </div>
      <div className="fixture-actions">
        {channel && (
          <a
            href={channel}
            target="_blank"
            rel="noreferrer nofollow"
            className={live ? "control primary" : "more-link"}
            aria-label={(live ? "Watch " : "Open channel for ") + event.name}
          >
            {live ? "Watch" : "Channel"}
            <ArrowUpRight size={15} aria-hidden />
          </a>
        )}
        {item.startsAt && (
          <button
            type="button"
            className="control"
            onClick={() => saveTimes([item], privateNames)}
            aria-label={"Add " + (privateNames ? event.name : item.title) + " at " + time + " to calendar"}
          >
            <CalendarPlus aria-hidden size={16} /> <span>Calendar</span>
          </button>
        )}
      </div>
    </li>
  );
}

export function MatchSchedule() {
  const { rows, now, busy, checked, error, reload } = useSchedule();
  const { data: preferences } = usePreferences();
  const { values, change, filtered, reset } = useFilters({
    q: "",
    when: "",
    zone: "",
    event: "",
    source: "",
    page: "1",
  });
  const followed = values.source === "following";
  const keys = useMemo(() => new Set(preferences?.follows), [preferences?.follows]);
  const { ids, error: followError } = useScheduleFollows(keys, followed);
  const localZone = now ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : "UTC";
  const zone = values.zone === "utc" ? "UTC" : localZone;
  const clock = useMemo(() => timeInZone(zone), [zone]);
  const today = clock(now).day;
  const hide = preferences?.hideScores ?? true;
  const { items, events, dates } = useMemo(() => {
    const events = new Map<string, string>();
    const dates = new Set<string>();
    const items: Scheduled[] = [];
    for (const item of rows) {
      const live = fixtureLive(item, now);
      if (!item.startsAt && !live) continue;
      const start = item.startsAt ? clock(item.startsAt) : { day: today, time: undefined };
      const end = item.endsAt ? clock(item.endsAt) : undefined;
      const until = end ? end.time + (end.day !== start.day ? " +1" : "") : undefined;
      events.set(idFor(item), item.tournament.name);
      dates.add(start.day);
      items.push({ item, live, ...start, until });
    }
    return { items, events: [...events].sort((a, b) => a[1].localeCompare(b[1])), dates: [...dates].sort() };
  }, [rows, clock, now, today]);
  const specific = values.when && !["all", "today"].includes(values.when);
  const query = searchText(values.q);
  const selected = items.filter(({ item, day, live }) => {
    if (values.event && idFor(item) !== values.event) return false;
    if (followed && !fixtureFollowed(item, keys, ids)) return false;
    const inWindow =
      live || !!(item.endsAt && Date.parse(item.startsAt!) <= now && Date.parse(item.endsAt) > now);
    if (!values.when && day < today && !inWindow) return false;
    if (values.when === "today" && day !== today && !inWindow) return false;
    if (specific && day !== values.when) return false;
    if (!query) return true;
    return [
      item.title,
      item.tournament.name,
      item.stage,
      item.format,
      item.channel || item.tournament.stream,
    ].some((text) => text && searchText(text).includes(query));
  });
  const upcoming = selected.filter((entry) => !entry.live);
  const sorted = [...selected.filter((entry) => entry.live), ...upcoming];
  const timed = sorted.filter((entry) => entry.item.startsAt).map((entry) => entry.item);
  const { current, pages, shown } = pageSlice(sorted, values.page, 30);
  const groups = new Map<string, Scheduled[]>();
  for (const entry of shown) {
    const key = entry.live ? "live" : entry.day;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  const check = checked ? clock(checked) : null;
  const ready = !!now && (!!checked || error);

  return (
    <div id="directory" tabIndex={-1} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-y border-line py-2 sm:py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Clock3 size={17} className="text-pewter" aria-hidden />
          <span className="text-sm font-medium">{now ? zone.replaceAll("_", " ") : "Time zone"}</span>
          <div className="fixture-zones">
            <button type="button" onClick={() => change({ zone: "" })} aria-pressed={values.zone !== "utc"}>
              Local
            </button>
            <button
              type="button"
              onClick={() => change({ zone: "utc" })}
              aria-pressed={values.zone === "utc"}
            >
              UTC
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-pewter sm:inline" role="status">
            {busy ? "Checking times…" : check ? "Checked " + check.time : ""}
          </span>
          <button
            className="quiet-link min-h-10 min-w-9 justify-center"
            title={checked ? "Last checked " + check?.time : "Refresh"}
            onClick={reload}
            disabled={busy}
            type="button"
            aria-label="Refresh schedule"
          >
            <RefreshCw size={16} aria-hidden className={busy ? "motion-safe:animate-spin" : ""} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>
      <div className="fixture-bar mt-4 flex flex-wrap gap-2.5">
        <SearchBox
          value={values.q}
          onChange={(q) => change({ q })}
          label="Search schedule"
          placeholder="Find a match"
        />
        <Filters count={[values.event, values.when, values.source].filter(Boolean).length}>
          <Choice
            label="Schedule dates"
            options={[
              ["", "From today"],
              ["today", "Today"],
              ["all", "All dates"],
              ...dates.map((d): [string, string] => [d, day(d)]),
              ...(specific && !dates.includes(values.when)
                ? [[values.when, values.when] as [string, string]]
                : []),
            ]}
            value={values.when}
            onChange={(when) => change({ when })}
          />
          <button
            type="button"
            className="control"
            aria-pressed={followed}
            onClick={() => change({ source: followed ? "" : "following" })}
          >
            <Star size={16} aria-hidden fill={followed ? "currentColor" : "none"} />
            Following
          </button>
          <div className="fixture-event">
            <Choice
              label="Scheduled tournament"
              options={[
                ["", "All tournaments"],
                ...events,
                ...(values.event && !events.some((e) => e[0] === values.event)
                  ? [[values.event, "Unavailable tournament"] as [string, string]]
                  : []),
              ]}
              value={values.event}
              onChange={(event) => change({ event })}
            />
          </div>
        </Filters>
      </div>
      {error && (
        <p className="mt-4 text-sm text-pewter" role="alert">
          {checked
            ? "Couldn’t update the schedule. Showing the last times received."
            : "Organizer schedules are unavailable. Only timed announcements are shown."}
        </p>
      )}
      {followError && (
        <p className="mt-4 text-sm text-pewter" role="alert">
          Couldn’t check team and country memberships. Player and event follows still work.
        </p>
      )}
      {!ready ? (
        <p className="my-12 text-pewter" role="status">
          Loading match times…
        </p>
      ) : (
        <>
          <Count count={sorted.length} unit="start" reset={filtered ? reset : undefined}>
            {!!timed.length && (
              <button type="button" className="more-link" onClick={() => saveTimes(timed, hide)}>
                <Download size={15} aria-hidden />
                Save {timed.length === 1 ? "start" : timed.length + " starts"} to calendar
              </button>
            )}
          </Count>
          {hide && (
            <p className="mt-1 mb-4 text-sm text-pewter">
              Pairings are hidden. Calendar downloads omit the pairings.
            </p>
          )}
          {!shown.length && (
            <div className="border-y border-line py-10">
              <h2 className="small-title">
                {followed && !keys.size ? "Your following list is empty" : "No scheduled starts in this view"}
              </h2>
              <p className="mt-2 text-sm text-pewter">
                {followed
                  ? "Follow a tournament or player to see their scheduled matches here."
                  : "Try a different day or look for events without a published start time."}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-5">
                {values.when !== "all" && (
                  <button type="button" className="more-link" onClick={() => change({ when: "all" })}>
                    Show all dates
                  </button>
                )}
                <a className="more-link" href={followed ? HUB + "/following" : HUB + "/tournaments"}>
                  {followed ? "Manage following" : "Browse events"}
                </a>
              </div>
            </div>
          )}
          {[...groups].map(([key, entries]) => (
            <section key={key} className="mt-6" aria-label={key === "live" ? "Live matches" : day(key)}>
              <h2 className="small-title border-b border-line pb-3">
                <CalendarDays size={18} aria-hidden className="text-amber" />
                {key === "live" ? "Live now" : (key === today ? "Today · " : "") + day(key)}
              </h2>
              <ul>
                {entries.map((entry) => (
                  <FixtureRow
                    entry={entry}
                    key={entry.item.event + "|" + entry.item.id}
                    privateNames={hide}
                  />
                ))}
              </ul>
            </section>
          ))}
          <Pager current={current} pages={pages} onChange={(page) => selectPage(page, change)} />
        </>
      )}
    </div>
  );
}
