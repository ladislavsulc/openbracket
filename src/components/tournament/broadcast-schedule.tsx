"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ArrowRight, CalendarDays, Download, ExternalLink, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { broadcastSchedule, channelLink, type Broadcast } from "@/lib/broadcast";
import { searchText } from "@/lib/aoe2/calendar";
import { utcClock, utcSchedule } from "@/lib/utc";
import type { TournamentRecord } from "@/lib/types";
import { ScoreCover, usePreferences } from "@/components/aoe2/follow-controls";

const isDate = (s: string) => Number.isFinite(Date.parse(s));
const readable = (stamp: string, on: Date | undefined) => {
  if (!isDate(stamp)) return stamp;
  const date = new Date(stamp);
  return on && date.toISOString().slice(0, 10) === on.toISOString().slice(0, 10)
    ? utcClock(date)
    : utcSchedule(date);
};
function channelName(value: string) {
  const link = channelLink(value);
  if (!link) return value;
  const url = new URL(link);
  if (/^(?:www\.)?twitch\.tv$/.test(url.hostname)) return "twitch.tv" + url.pathname.replace(/\/$/, "");
  return url.hostname.replace(/^www\./, "");
}

export function SchedulePanel({
  tournament: t,
  preview,
}: {
  tournament: TournamentRecord;
  preview?: boolean;
}) {
  const [stamp, now] = useState(0);
  const [zone, selectZone] = useState(false);
  const [q, search] = useState("");
  const [channel, select] = useState("");
  const [upcoming, filter] = useState(false);
  const { data } = usePreferences();
  const cover = t.game === "aoe2" && !preview;
  const hidden = cover && (!data || data.hideScores);
  const dates = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" }),
    [],
  );
  const clock = useMemo(
    () => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    [],
  );
  const slots = useMemo(() => broadcastSchedule(t), [t]);
  const channels = useMemo(
    () => [...new Set(slots.flatMap((s) => (s.streamChannel ? [s.streamChannel] : [])))].sort(),
    [slots],
  );
  const states = useMemo(
    () => new Map(t.bracket.flatMap((r) => r.matches).map((m) => [m.id, m.status])),
    [t.bracket],
  );
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) now(Date.now());
    };
    tick();
    const timer = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const groups = new Map<string, Broadcast[]>();
  const words = q.split(/\s+/).map(searchText).filter(Boolean);
  for (const slot of slots) {
    if (channel && slot.streamChannel !== channel) continue;
    const state = slot.matchId && states.get(slot.matchId);
    if (
      upcoming &&
      state !== "live" &&
      (state === "completed" || Date.parse(slot.endsAt || slot.startsAt) < stamp)
    )
      continue;
    const terms = searchText(
      [
        hidden && slot.matchId ? "" : slot.title,
        slot.stage,
        slot.streamChannel,
        slot.bestOf,
        slot.matchId,
      ].join(" "),
    );
    if (!words.every((w) => terms.includes(w))) continue;
    const key = zone && isDate(slot.startsAt) ? dates.format(new Date(slot.startsAt)) : slot.dayLabel;
    const day = groups.get(key) ?? [];
    day.push(slot);
    groups.set(key, day);
  }
  return (
    <div className="discovery">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="section-title">Broadcast schedule</h3>
        {!preview && (
          <a className="control" href={"/api/v1/tournaments/" + t.slug + "/ical"} download={t.slug + ".ics"}>
            <Download size={16} aria-hidden />
            Add to calendar (.ics)
          </a>
        )}
      </div>
      {!slots.length ? (
        <div className="py-8 text-center text-pewter">
          <CalendarDays className="mx-auto mb-2" size={22} aria-hidden />
          No broadcast schedule has been published yet.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex max-w-full flex-wrap gap-1" role="group" aria-label="Schedule time zone">
              <button
                type="button"
                className="control"
                aria-pressed={!zone}
                onClick={() => selectZone(false)}
              >
                UTC
              </button>
              <button
                type="button"
                className="control [overflow-wrap:anywhere]"
                aria-pressed={zone}
                disabled={!stamp}
                onClick={() => selectZone(true)}
              >
                {stamp ? dates.resolvedOptions().timeZone.replaceAll("_", " ") : "My time"}
              </button>
            </div>
            {slots.length > 5 && (
              <>
                <label className="control min-w-0 flex-auto basis-52">
                  <Search size={16} aria-hidden />
                  <input
                    type="search"
                    className="min-w-0 flex-1 text-base outline-none placeholder:text-pewter sm:text-sm"
                    aria-label="Search schedule"
                    placeholder={hidden ? "Stage or stream" : "Player, stage or stream"}
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                {channels.length > 1 && (
                  <NativeSelect aria-label="Stream" value={channel} onChange={(e) => select(e.target.value)}>
                    <NativeSelectOption value="">All streams</NativeSelectOption>
                    {channels.map((c) => (
                      <NativeSelectOption key={c} value={c}>
                        {channelName(c)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )}
                <button
                  type="button"
                  className="control"
                  disabled={!stamp}
                  aria-pressed={upcoming}
                  onClick={() => filter((v) => !v)}
                >
                  Now & upcoming
                </button>
              </>
            )}
          </div>
          {hidden && data && (
            <p className="mt-3 text-sm text-pewter">
              The calendar file includes match names even when you hide scores.
            </p>
          )}
          {!groups.size && (
            <p className="mt-5 text-sm text-pewter" role="status">
              No broadcasts match.{" "}
              <button
                type="button"
                className="more-link"
                onClick={() => {
                  search("");
                  select("");
                  filter(false);
                }}
              >
                Clear filters
              </button>
            </p>
          )}
          {[...groups].map(([day, items]) => (
            <section key={day} aria-label={day} className="mt-6">
              <h4 className="small-title border-b border-line pb-3">{day}</h4>
              <ol>
                {items.map((slot) => {
                  const start = isDate(slot.startsAt) ? new Date(slot.startsAt) : null;
                  const end = slot.endsAt && isDate(slot.endsAt) ? new Date(slot.endsAt) : null;
                  const live = slot.matchId && states.get(slot.matchId) === "live";
                  const stream = channelLink(slot.streamChannel);
                  const title = (
                    <span className="block font-semibold [overflow-wrap:anywhere]">{slot.title}</span>
                  );
                  return (
                    <li
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line py-4"
                      key={slot.id}
                    >
                      <div className="min-w-0 text-[13px] tabular-nums max-md:w-full md:w-56">
                        {zone && start && (
                          <p className="text-sm font-semibold text-chalk">
                            {clock.format(start)}
                            {end &&
                              " – " +
                                (dates.format(end) === dates.format(start) ? "" : dates.format(end) + " ") +
                                clock.format(end)}
                          </p>
                        )}
                        <time
                          dateTime={slot.startsAt}
                          className={zone ? "text-pewter" : "font-medium text-chalk"}
                        >
                          {readable(slot.startsAt, undefined)}
                          {slot.endsAt && " – " + readable(slot.endsAt, start ?? undefined)} UTC
                        </time>
                        {!zone && stamp > 0 && start && (
                          <p className="text-pewter">
                            {dates.format(start)} · {clock.format(start)} local
                          </p>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 basis-52 text-[15px]">
                        {slot.matchId && cover ? (
                          <ScoreCover label={"match " + slot.matchId}>{title}</ScoreCover>
                        ) : (
                          title
                        )}
                        <p className="mt-1 text-[13px] text-pewter [overflow-wrap:anywhere]">
                          {live && <strong className="mr-2 text-red-300">Live</strong>}
                          {[slot.stage, slot.bestOf, slot.matchId].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-3">
                        {stream && (
                          <a
                            href={stream}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="more-link min-h-8 [overflow-wrap:anywhere]"
                          >
                            {channelName(stream)}
                            <ExternalLink size={14} className="shrink-0" aria-hidden />
                          </a>
                        )}
                        {slot.streamChannel && !stream && (
                          <span className="text-sm text-pewter [overflow-wrap:anywhere]">
                            {slot.streamChannel}
                          </span>
                        )}
                        {slot.matchId && !preview && (
                          <a
                            href={"#results/" + slot.matchId}
                            className="control"
                            aria-label={"View match " + slot.matchId}
                          >
                            View match
                            <ArrowRight size={14} aria-hidden />
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
