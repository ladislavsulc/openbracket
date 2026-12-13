"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useMemo, useState } from "react";
import { ChevronDown, Copy, Play, Search } from "lucide-react";
import { eventBoard, hasPicks } from "@/lib/aoe2/match-rules";
import { day, searchText, linkedEventId } from "@/lib/aoe2/calendar";
import { formatSeries, recordingLink } from "@/lib/series-details";
import { archiveEvent, playerKey, profilePath } from "@/lib/aoe2/identity";
import { byes, pending } from "@/lib/studio/bracket";
import { utcSchedule } from "@/lib/utc";
import { isTeam } from "@/lib/lineups";
import type { TournamentRecord } from "@/lib/types";
import { GameResults } from "../bracket/game-results";

export function MatchDirectory({
  tournament: t,
  preview,
  focusId,
}: {
  tournament: TournamentRecord;
  preview?: boolean;
  focusId?: string;
}) {
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState(focusId ? "selected" : "all");
  const [limit, setLimit] = useState(20);
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  const archive = t.game === "aoe2" && linkedEventId(t);
  const people = useMemo(
    () =>
      new Map(
        t.participants.filter((p) => !p.eventOnly).map((p) => [playerKey(p.name, t.game), p.profileUrl]),
      ),
    [t],
  );
  const all = useMemo(
    () =>
      t.bracket
        .flatMap((round, i) =>
          round.matches
            .filter((m) => !byes(m))
            .map((m) => ({
              m,
              round,
              i,
              terms: searchText(
                [
                  m.id,
                  round.title,
                  m.group,
                  m.entrantA.label,
                  m.entrantB.label,
                  ...(m.games?.flatMap((g) => [g.map, ...g.civsA, ...g.civsB]) ?? []),
                ].join(" "),
              ),
            })),
        )
        .sort((a, b) => {
          const priority = { live: 0, completed: 1, pending: 2 };
          if (a.m.status !== b.m.status) return priority[a.m.status] - priority[b.m.status];
          return (a.m.status === "completed" ? -1 : 1) * (a.i - b.i || a.m.order - b.m.order);
        }),
    [t],
  );
  const terms = query.split(/\s+/).map(searchText).filter(Boolean);
  const results = all.filter(
    ({ m, round, terms: entry }) =>
      (!stage || round.id === stage) &&
      terms.every((part) => entry.includes(part)) &&
      (status === "selected"
        ? m.id === focusId
        : status === "logged"
          ? m.games?.length
          : status === "all" || m.status === status),
  );
  const clear = () => {
    setQuery("");
    setStage("");
    setStatus("all");
    setLimit(20);
  };
  const teams = isTeam(t);
  return (
    <div className="discovery">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="section-title">Matches</h3>
        {archive && (
          <a className="more-link" href={archiveEvent(archive)}>
            Tournament Elo score sheet →
          </a>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="control flex-auto basis-56">
          <Search size={16} aria-hidden className="text-pewter" />
          <input
            aria-label="Filter matches"
            className="min-w-0 flex-1 bg-transparent placeholder:text-pewter focus:outline-none"
            placeholder={t.game === "aoe2" ? "Player, round, map or civilization" : "Player or round"}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(20);
            }}
          />
        </label>
        <NativeSelect
          aria-label="Round"
          value={stage}
          onChange={(e) => {
            setStage(e.target.value);
            setLimit(20);
          }}
        >
          <NativeSelectOption value="">All rounds</NativeSelectOption>
          {t.bracket.map((r) => (
            <NativeSelectOption value={r.id} key={r.id}>
              {r.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Match status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setLimit(20);
          }}
        >
          {focusId && <NativeSelectOption value="selected">Shared match</NativeSelectOption>}
          <NativeSelectOption value="all">All matches</NativeSelectOption>
          <NativeSelectOption value="live">Live</NativeSelectOption>
          <NativeSelectOption value="completed">Completed</NativeSelectOption>
          <NativeSelectOption value="pending">Scheduled</NativeSelectOption>
          {t.game === "aoe2" && <NativeSelectOption value="logged">With game logs</NativeSelectOption>}
        </NativeSelect>
      </div>
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-pewter">
        <span role="status">
          {results.length === 1 ? "1 match" : results.length + " matches"} · Live first, then completed and
          upcoming
        </span>
        {(stage || status !== "all" || query) && (
          <button className="more-link" onClick={clear}>
            Show all matches
          </button>
        )}
      </div>
      {!results.length && (
        <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-pewter">
          {all.length ? "No matches fit these filters." : "The organizer hasn’t posted any pairings yet."}
        </p>
      )}
      {results.slice(0, limit).map(({ m, round }) => {
        const url = "/tournaments/" + t.slug + "#results/" + m.id;
        const link = recordingLink(m.streamUrl);
        const date =
          m.scheduledAt && Number.isFinite(Date.parse(m.scheduledAt)) ? new Date(m.scheduledAt) : null;
        const sides = [m.entrantA, m.entrantB];
        return (
          <details
            key={m.id}
            open={m.id === focusId || undefined}
            className="group border-t border-line open:pb-4"
          >
            <summary className="list-none py-3.5 text-sm hover:bg-white/[.025] [&::-webkit-details-marker]:hidden">
              <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-pewter">
                <span className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">
                  {[round.title, m.group, formatSeries(m)].filter(Boolean).join(" · ")}
                </span>
                {m.games?.length ? (
                  <span className="text-ice">
                    {m.games.length === 1 ? "1 game" : m.games.length + " games"}
                  </span>
                ) : null}
                {m.ruling && (
                  <span className="text-amber">
                    {m.ruling.type === "admin" ? "Admin decision" : "Forfeit"}
                  </span>
                )}
                {m.playAll &&
                  m.status === "completed" &&
                  !m.ruling &&
                  m.entrantA.score === m.entrantB.score && <span>Draw</span>}
                {m.status !== "completed" && (
                  <span className={m.status === "live" ? "text-red-300" : ""}>
                    {m.status === "live" ? "Live" : date ? "Scheduled" : "Pending"}
                  </span>
                )}
                {m.playedOn && (!date || date.toISOString().slice(0, 10) !== m.playedOn) && (
                  <time dateTime={m.playedOn}>Played {day(m.playedOn)}</time>
                )}
                {date && <time dateTime={m.scheduledAt}>{utcSchedule(date)} UTC</time>}
                <ChevronDown size={16} className="shrink-0 group-open:rotate-180" aria-hidden />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                <span
                  className={
                    "text-right [overflow-wrap:anywhere] " +
                    (m.entrantA.winner ? "font-semibold" : "text-pewter")
                  }
                >
                  {m.entrantA.label}
                  {m.entrantA.winner && <span className="sr-only"> won</span>}
                </span>
                <span className="flex min-w-20 items-center justify-center gap-2 rounded-md border border-line bg-surface px-2 py-1 font-mono">
                  <span className={m.entrantA.winner ? "text-amber" : ""}>{m.entrantA.score ?? "–"}</span>·
                  <span className={m.entrantB.winner ? "text-amber" : ""}>{m.entrantB.score ?? "–"}</span>
                </span>
                <span
                  className={
                    "[overflow-wrap:anywhere] " + (m.entrantB.winner ? "font-semibold" : "text-pewter")
                  }
                >
                  {m.entrantB.label}
                  {m.entrantB.winner && <span className="sr-only"> won</span>}
                </span>
              </div>
            </summary>
            <div className="grid gap-3 rounded-lg bg-surface p-3 text-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="font-mono text-xs text-pewter">{m.id}</span>
                {sides.map(
                  (s, i) =>
                    !pending(s.label) &&
                    people.has(playerKey(s.label, t.game)) && (
                      <a
                        className="more-link [overflow-wrap:anywhere]"
                        key={i}
                        href={
                          teams
                            ? "#participants"
                            : profilePath(s.label, t.game, people.get(playerKey(s.label, t.game)))
                        }
                      >
                        {s.label} ↗
                      </a>
                    ),
                )}
                {!preview &&
                  t.matchRules &&
                  hasPicks(t.matchRules) &&
                  sides.every((s) => !pending(s.label)) && (
                    <a className="more-link min-h-9" href={eventBoard(t.slug, m.id)}>
                      Draft for this match →
                    </a>
                  )}
                {link && (
                  <a href={link} rel="noreferrer nofollow" target="_blank" className="more-link">
                    <Play size={14} aria-hidden />
                    {m.status === "completed" ? "Watch recording" : "Watch stream"}
                  </a>
                )}
                {!preview && (
                  <button
                    className="quiet-link ml-auto min-h-9"
                    onClick={async () => {
                      const absolute = new URL(url, location.href).href;
                      try {
                        await navigator.clipboard.writeText(absolute);
                        setCopied(m.id);
                      } catch {
                        setManual(m.id);
                      }
                    }}
                  >
                    <Copy size={14} />
                    {copied === m.id ? "Link copied" : "Copy match link"}
                  </button>
                )}
              </div>
              {manual === m.id && (
                <input
                  readOnly
                  className="control w-full"
                  aria-label="Match link"
                  value={new URL(url, location.href).href}
                  onFocus={(e) => e.currentTarget.select()}
                />
              )}
              {m.note && (
                <p className="leading-6 whitespace-pre-line text-pewter [overflow-wrap:anywhere]">{m.note}</p>
              )}
              <GameResults match={m} />
            </div>
          </details>
        );
      })}
      {results.length > limit && (
        <button type="button" className="control mt-4" onClick={() => setLimit(limit + 20)}>
          More matches
        </button>
      )}
    </div>
  );
}
