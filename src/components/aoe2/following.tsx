"use client";

import { ArrowRight, CalendarPlus, ChevronRight, Download, Star, Upload, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { HUB, period, type CalendarEntry } from "@/lib/aoe2/calendar";
import { download } from "@/lib/download";
import {
  changeFollow,
  eventKeys,
  followsEvent,
  followedEvents,
  followedPlayers,
  playerRef,
  readPreferences,
  teamKey,
  type Preference,
} from "@/lib/aoe2/follow";
import { countryPath, countriesPath } from "@/lib/aoe2/countries";
import { getCountryName } from "@/lib/countries";
import { archiveProfile, teamPath } from "@/lib/aoe2/identity";
import { gameCalendar } from "@/lib/aoe2/listings";
import { matchFeed } from "@/lib/aoe2/timeline";
import { calendarLines } from "@/lib/aoe2/ical";
import { calendarDocument, toIcalUtc } from "@/lib/exporters/ical";
import { useCatalog } from "./directory";
import { EventRow } from "./event-row";
import { PlayerFace, SectionHead } from "./elements";
import { seriesBySlug, seriesPath, seriesIndex } from "@/lib/aoe2/tournament-series";
import { savePreferences, setFollowing, usePreferences } from "./follow-controls";
import { useLocalIndex } from "./local-links";
import { PlayerPicker } from "./player-picker";
import { SeriesList } from "./series-list";
import { useResults } from "./use-results";

function saveCalendar(rows: CalendarEntry[]) {
  const stamp = toIcalUtc(new Date());
  const text = calendarDocument(
    "OpenBracket · Following",
    rows.flatMap((row) => calendarLines(row, stamp)),
  );
  download("aoe2-following.ics", text, "text/calendar;charset=utf-8");
}

function Backups({ data }: { data: Preference }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<Preference>();
  return (
    <section className="space-y-3">
      <h2 className="small-title">Move your list</h2>
      <p className="text-sm leading-6 text-pewter">
        The file includes your follows and score visibility. Tournament drafts and edit keys stay separate.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className="control"
          onClick={() => download("aoe2-following.json", JSON.stringify(data, null, 2))}
        >
          <Download size={15} aria-hidden />
          Export
        </button>
        <label className="control cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-amber">
          <Upload size={15} aria-hidden />
          Import
          <input
            type="file"
            className="sr-only"
            aria-label="Import following backup"
            accept=".json,application/json"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setPending(undefined);
              setMessage("");
              try {
                if (file.size > 200000) throw Error();
                setPending(readPreferences(await file.text()));
              } catch {
                setMessage("Choose a valid OpenBracket following backup.");
              }
            }}
          />
        </label>
      </div>
      {pending && (
        <div className="space-y-3 text-sm text-pewter">
          <p>
            Merge {pending.follows.length} items and {pending.hideScores ? "hide" : "show"} scores? Your current
            follows will be kept.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="control primary"
              onClick={() => {
                try {
                  const next = readPreferences(
                    JSON.stringify({
                      ...pending,
                      follows: [...new Set([...data.follows, ...pending.follows])],
                    }),
                  );
                  savePreferences(next);
                  setPending(undefined);
                  setMessage("Backup merged.");
                } catch {
                  setMessage("That would exceed the 500 item limit.");
                }
              }}
            >
              Merge list
            </button>
            <button className="control" onClick={() => setPending(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {message && (
        <p role="status" className="text-sm text-pewter">
          {message}
        </p>
      )}
    </section>
  );
}

export function Following({ asOf }: { asOf: string }) {
  const { data: prefs, saved } = usePreferences();
  const { data, warning } = useCatalog();
  const local = useLocalIndex();
  const { results, unavailable, retry } = useResults(!!prefs?.follows.length);
  const [today, setDate] = useState(asOf);
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setDate(new Date().toISOString().slice(0, 10));
  }, []);
  const follows = useMemo(() => new Set(prefs?.follows), [prefs]);
  const ids = useMemo(() => followedPlayers(data?.players ?? [], follows), [data, follows]);
  const calendar = useMemo(
    () => (data ? gameCalendar(data.events, local.data?.events ?? []) : []),
    [data, local.data],
  );
  const selected = useMemo(() => followedEvents(calendar, follows, ids), [calendar, follows, ids]);
  const active = selected
    .filter((row) => ["current", "upcoming"].includes(period(row, today)))
    .sort((a, b) => a.start.localeCompare(b.start));
  const recent = selected.filter((row) => period(row, today) === "past");
  const matches = useMemo(() => {
    if (!data || !follows.size) return [];
    const direct = new Set(calendar.filter((row) => followsEvent(row, follows)).map((row) => row.href));
    return matchFeed(data.events, data.players, results, local.data).filter(
      (m) =>
        ids.has(m.left.id) ||
        ids.has(m.right.id) ||
        direct.has(m.href) ||
        (!!m.eventId && followsEvent({ eloId: m.eventId }, follows)),
    );
  }, [calendar, data, follows, ids, results, local.data]);
  const people = useMemo(
    () =>
      data?.players
        .filter((p) => !p.sourceOnly)
        .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.name.localeCompare(b.name)) ?? [],
    [data],
  );
  const personal = useMemo(
    () => new Set(people.filter((p) => follows.has(playerRef(p.id))).map((p) => p.id)),
    [people, follows],
  );
  const peopleByKey = new Map(people.map((p) => [playerRef(p.id), p]));
  const teams = new Map(
    people.flatMap((p) => (p.team && !p.newTeam ? [[teamKey(p.team), p.team] as const] : [])),
  );
  const events = new Map(calendar.flatMap((e) => eventKeys(e).map((key) => [key, e] as const)));
  const popular = people.filter((p) => p.rank && !personal.has(p.id)).slice(0, 5);
  function add(key: string) {
    try {
      setFollowing([key], true);
      setMessage("");
      setUndo(undefined);
    } catch (error) {
      setMessage((error as Error).message);
    }
  }
  if (!data || !prefs)
    return (
      warning || (
        <p role="status" className="text-pewter">
          Loading your list…
        </p>
      )
    );
  return (
    <div className="split">
      <div className="min-w-0 space-y-8">
        <section>
          <SectionHead title="Your calendar" href={HUB + "/tournaments"} link="All events" />
          {!!follows.size && (
            <a className="more-link" href={HUB + "/schedule?source=following"}>
              Your match schedule <ArrowRight size={15} aria-hidden />
            </a>
          )}
          {local.error && (
            <p role="status" className="my-3 text-sm text-pewter">
              Organizer schedules are temporarily unavailable.
            </p>
          )}
          {!follows.size ? (
            <div className="mt-4 rounded-lg border border-line bg-surface px-5 py-6 sm:p-7">
              <h3 className="font-display text-xl font-semibold">Who do you follow?</h3>
              <p className="mt-2 mb-4 max-w-xl text-sm leading-6 text-pewter">
                Pick a player below or use the star on a tournament, team, country or player page. Upcoming
                events appear as rosters are announced.
              </p>
              <div className="flex flex-wrap gap-2">
                {popular.map((p) => (
                  <button
                    key={p.id}
                    className="control"
                    type="button"
                    aria-label={"Follow " + p.name}
                    onClick={() => add(playerRef(p.id))}
                  >
                    <PlayerFace player={p} size={24} />
                    {p.name}
                    <Star size={15} aria-hidden />
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
                <a className="more-link" href={HUB + "/players"}>
                  Browse players <ArrowRight size={14} />
                </a>
                <a className="more-link" href={HUB + "/teams"}>
                  Find a team <ArrowRight size={14} />
                </a>
              </div>
            </div>
          ) : active.length ? (
            <>
              {active.slice(0, expanded ? undefined : 5).map((row) => (
                <EventRow row={row} key={row.href} today={today} />
              ))}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className="control" onClick={() => saveCalendar(active)}>
                  <CalendarPlus aria-hidden size={16} />
                  Download event dates
                </button>
                {active.length > 5 && (
                  <button className="more-link" onClick={() => setExpanded(!expanded)}>
                    {expanded ? "Show fewer" : "All " + active.length + " events"}
                  </button>
                )}
              </div>
              <p className="mt-2 text-[13px] text-pewter">
                One-time download of event dates. Open a tournament for its full match schedule.
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm leading-6 text-pewter">
              No upcoming dates match your list yet. Events appear here once they list a player you follow or
              you follow the tournament directly.
            </p>
          )}
        </section>
        {!!follows.size && (
          <section>
            <SectionHead title="Recent results" href={HUB + "/results?source=following"} link="All results" />
            {unavailable && (
              <p className="mt-3 text-sm text-pewter">
                Archive unavailable.{" "}
                <button className="more-link" onClick={retry}>
                  Try again
                </button>
              </p>
            )}
            {!results && !unavailable && (
              <p className="mt-3 text-sm text-pewter" role="status">
                Loading results…
              </p>
            )}
            {results && !matches.length && (
              <p className="mt-3 text-sm text-pewter">No recorded series for your list yet.</p>
            )}
            <SeriesList context="feed" matches={matches.slice(0, 8)} />
          </section>
        )}
        {!!recent.length && (
          <section>
            <SectionHead title="Recently finished" />
            {recent.slice(0, 4).map((row) => (
              <EventRow row={row} key={row.href} today={today} dense />
            ))}
          </section>
        )}
      </div>
      <aside className="aside">
        <section>
          <h2 className="small-title mb-3">Following · {follows.size}</h2>
          <PlayerPicker
            label="Follow a player"
            clearAfterSelect
            exclude={personal}
            players={people}
            onSelect={(p) => add(playerRef(p.id))}
          />
          {message && (
            <p className="mt-2 text-sm text-pewter" role="alert">
              {message}
            </p>
          )}
          {!saved && (
            <p role="alert" className="mt-2 text-sm text-pewter">
              Storage unavailable. Export your list before leaving this page.
            </p>
          )}
          {undo && (
            <p role="status" className="mt-3 text-sm text-pewter">
              Removed from your list.{" "}
              <button className="more-link" onClick={() => add(undo)}>
                Undo
              </button>
            </p>
          )}
          <ul className="mt-2 max-h-[28rem] overflow-auto">
            {[...follows].reverse().map((key) => {
              const p = peopleByKey.get(key),
                team = teams.get(key),
                event = events.get(key);
              const series = (key.startsWith("series:") && seriesBySlug.get(key.slice(7))) || undefined;
              const country =
                key.startsWith("country:") && data?.countries?.includes(key.slice(8))
                  ? key.slice(8)
                  : undefined;
              const label =
                p?.name ??
                team ??
                series?.name ??
                event?.name ??
                getCountryName(country) ??
                "Unavailable · " + key;
              const href = p
                ? archiveProfile(p.id)
                : team
                  ? teamPath(team)
                  : series
                    ? seriesPath(series.slug)
                    : country
                      ? countryPath(country)
                      : event?.href;
              return (
                <li key={key} className="row-link flex items-center gap-2 py-1 text-sm">
                  {p && <PlayerFace player={p} size={26} />}
                  {href ? (
                    <a
                      href={href}
                      className="row-title flex min-w-0 flex-1 items-center gap-1 py-2 [overflow-wrap:anywhere]"
                    >
                      {label}
                      <ChevronRight size={14} aria-hidden className="shrink-0 text-pewter" />
                    </a>
                  ) : (
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{label}</span>
                  )}
                  <button
                    type="button"
                    aria-label={"Unfollow " + label}
                    className="grid size-10 shrink-0 place-items-center rounded text-pewter hover:bg-elevated hover:text-white"
                    onClick={() => {
                      savePreferences(changeFollow(prefs, [key], false));
                      setUndo(key);
                    }}
                  >
                    <X size={15} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <a className="more-link mt-3" href={seriesIndex}>
            Follow a tournament series →
          </a>
          <div>
            <a className="more-link mt-2" href={countriesPath}>
              Follow a country →
            </a>
          </div>
          <p className="mt-3 text-[13px] leading-5 text-pewter">
            Following a team or country includes individual matches from players currently listed there, even
            from previous seasons.
          </p>
        </section>
        <Backups data={prefs} />
      </aside>
    </div>
  );
}
