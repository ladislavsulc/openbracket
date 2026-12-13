"use client";

import {
  CalendarClock,
  ChevronDown,
  Swords,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { TierBadge } from "@/components/ui/tier-badge";
import {
  formatDateRange,
  formatMatchDate,
  formatUsd,
  MEDAL_STYLES,
  NEUTRAL_BADGE_CLASS,
  STATUS_META,
} from "@/components/players/player-profile-format";
import { getCountryName } from "@/lib/countries";
import type {
  NextMatch,
  ProfileMatch,
  TournamentResult,
} from "@/lib/player-stats";
import type { BracketMatch } from "@/lib/types";

type SectionFilter = "all" | "active" | "completed";
type SectionView = "tournaments" | "matches";

const LOCAL_DATE_TIME = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
});

const subscribeToNothing = () => () => {};

function useMounted(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const TABLE_HEAD_CLASS =
  "border-b border-line bg-ground/60 px-3 py-2.5 font-mono text-[11px] font-semibold tracking-wider text-meta uppercase whitespace-nowrap sm:px-4";

function Opponent({
  name,
  country,
  slug,
}: {
  name: string;
  country?: string;
  slug: string | null;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      {country && (
        <CountryFlag
          code={country}
          size="xs"
          title={getCountryName(country) ?? country}
        />
      )}
      {slug ? (
        <a
          href={`/players/${slug}`}
          className="truncate font-medium text-chalk transition-colors hover:text-amber"
        >
          {name}
        </a>
      ) : (
        <span className="truncate font-medium text-chalk">{name}</span>
      )}
    </span>
  );
}

function StatusBadge({ status }: { status: TournamentResult["status"] }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap ${meta.className}`}
    >
      {meta.live && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-crimson" />
        </span>
      )}
      {meta.label}
    </span>
  );
}

function LanBadge({ isLan }: { isLan: boolean }) {
  return isLan ? (
    <span className="rounded-sm border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-amber uppercase">
      LAN
    </span>
  ) : (
    <span className="font-mono text-[11px] tracking-wide text-meta uppercase">Online</span>
  );
}

function PlacementBadge({ result }: { result: TournamentResult }) {
  if (result.placement) {
    const style =
      result.placement.medal !== null
        ? MEDAL_STYLES[result.placement.medal]
        : NEUTRAL_BADGE_CLASS;
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tracking-wide whitespace-nowrap ${style}`}
      >
        {result.placement.label}
      </span>
    );
  }
  if (result.seed) {
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs tracking-wide whitespace-nowrap ${NEUTRAL_BADGE_CLASS}`}
      >
        Seed {result.seed}
      </span>
    );
  }
  return <span className="text-meta">—</span>;
}

function MatchStatusChip({ status }: { status: BracketMatch["status"] }) {
  const meta =
    status === "live"
      ? { label: "Live", className: "text-[#ff7a80]" }
      : status === "completed"
        ? { label: "Final", className: "text-meta" }
        : { label: "Scheduled", className: "text-ice" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider whitespace-nowrap uppercase ${meta.className}`}
    >
      {status === "live" && (
        <span
          className="size-1.5 animate-pulse rounded-full bg-crimson"
          aria-hidden="true"
        />
      )}
      {meta.label}
    </span>
  );
}

function Score({
  match,
  className = "",
}: {
  match: ProfileMatch;
  className?: string;
}) {
  const hasScore = match.playerScore !== null && match.opponentScore !== null;
  const score = hasScore ? `${match.playerScore} – ${match.opponentScore}` : null;
  const tone =
    match.outcome === "win"
      ? "text-emerald"
      : match.outcome === "loss"
        ? "text-crimson"
        : match.status === "live"
          ? "text-chalk"
          : "text-meta";

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums whitespace-nowrap ${tone} ${className}`}>
      {match.outcome === "win" && (
        <span
          aria-hidden="true"
          className="inline-flex size-4 items-center justify-center rounded-sm border border-emerald/50 bg-emerald/15 text-[10px] font-bold"
        >
          W
        </span>
      )}
      {match.outcome === "loss" && (
        <span
          aria-hidden="true"
          className="inline-flex size-4 items-center justify-center rounded-sm border border-crimson/50 bg-crimson/15 text-[10px] font-bold"
        >
          L
        </span>
      )}
      <span className="sr-only">
        {match.outcome === "win" ? "Win " : match.outcome === "loss" ? "Loss " : ""}
      </span>
      {score ?? (match.status === "pending" ? "—" : "vs")}
    </span>
  );
}

function MatchList({ matches }: { matches: ProfileMatch[] }) {
  if (matches.length === 0) {
    return (
      <p className="px-4 py-3 text-sm text-meta">No matches recorded yet.</p>
    );
  }
  return (
    <ul className="divide-y divide-line/60">
      {matches.map((match) => (
        <li
          key={match.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-sm"
        >
          <MatchStatusChip status={match.status} />
          <span className="min-w-0 flex-1 basis-48">
            <span className="block font-mono text-[11px] text-meta">
              {match.roundTitle} · {match.playAll ? "All " : "Bo"}{match.bestOf}{match.ruling && (match.ruling.type === "admin" ? " · Admin decision" : " · Forfeit")}
            </span>
            <span className="flex items-center gap-1.5 text-pewter">
              <span className="text-meta">vs</span>
              <Opponent
                name={match.opponent}
                country={match.opponentCountry}
                slug={match.opponentSlug}
              />
            </span>
          </span>
          <Score match={match} />
          <span className="font-mono text-xs text-meta">{formatMatchDate(match)}</span>
        </li>
      ))}
    </ul>
  );
}

function TournamentsTable({ results }: { results: TournamentResult[] }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const baseId = useId();

  const toggle = (slug: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });

  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
        <caption className="sr-only">Tournament results</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TABLE_HEAD_CLASS} pl-4`}>
              Event
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Dates
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Status
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Seed / Finish
            </th>
            <th scope="col" className={`${TABLE_HEAD_CLASS} text-right`}>
              Event W–L
            </th>
            <th scope="col" className={`${TABLE_HEAD_CLASS} text-right`}>
              Prize
            </th>
          </tr>
        </thead>
        {results.map((result) => {
          const panelId = `${baseId}-${result.slug}`;
          const isOpen = expanded.has(result.slug);
          const hasRecord = result.wins > 0 || result.losses > 0;
          return (
            <tbody key={result.slug} className="divide-y divide-line/70">
              <tr className="transition-colors hover:bg-elevated/55">
                <td className="px-3 py-3 align-middle sm:pl-4">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      aria-label={`${isOpen ? "Hide" : "Show"} matches at ${result.name}`}
                      onClick={() => toggle(result.slug)}
                      className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-line text-pewter transition-colors hover:border-pewter hover:text-chalk"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={`size-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                      />
                    </button>
                    <span className="min-w-0">
                      <a
                        href={`/tournaments/${result.slug}`}
                        className="block max-w-[22rem] truncate font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                      >
                        {result.name}
                      </a>
                      <span className="mt-1.5 flex flex-wrap items-center gap-2">
                        <TierBadge tier={result.tier} compact />
                        <LanBadge isLan={result.isLan} />
                        {!result.confirmed && (
                          <span className="font-mono text-[11px] tracking-wide text-meta uppercase">
                            Unconfirmed
                          </span>
                        )}
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 align-middle font-mono text-xs whitespace-nowrap text-pewter sm:px-4">
                  {formatDateRange(result.startDate, result.endDate)}
                </td>
                <td className="px-3 py-3 align-middle sm:px-4">
                  <StatusBadge status={result.status} />
                </td>
                <td className="px-3 py-3 align-middle sm:px-4">
                  <PlacementBadge result={result} />
                </td>
                <td className="px-3 py-3 text-right align-middle font-mono text-sm font-semibold tabular-nums text-chalk sm:px-4">
                  {hasRecord ? `${result.wins}–${result.losses}` : "—"}
                </td>
                <td className="px-3 py-3 text-right align-middle sm:pr-4">
                  <p
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      result.prizeEarnedUsd > 0 ? "text-amber" : "text-meta"
                    }`}
                  >
                    {result.prizeEarnedUsd > 0 ? formatUsd(result.prizeEarnedUsd) : "—"}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-meta">
                    {result.prizePoolUsd > 0
                      ? `${formatUsd(result.prizePoolUsd)} pool`
                      : "No pool"}
                  </p>
                </td>
              </tr>
              {isOpen && (
                <tr className="bg-ground/40">
                  <td colSpan={6} className="px-0 py-0">
                    <div id={panelId}>
                      <MatchList matches={result.matches} />
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function MatchesTable({ matches }: { matches: ProfileMatch[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[64rem] border-collapse text-left text-sm">
        <caption className="sr-only">Match history across all tournaments</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TABLE_HEAD_CLASS} pl-4`}>
              Status
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Tournament
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Round
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Opponent
            </th>
            <th scope="col" className={TABLE_HEAD_CLASS}>
              Format
            </th>
            <th scope="col" className={`${TABLE_HEAD_CLASS} text-right`}>
              Score
            </th>
            <th scope="col" className={`${TABLE_HEAD_CLASS} text-right`}>
              Date
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {matches.map((match) => (
            <tr
              key={match.id}
              className={`transition-colors hover:bg-elevated/55 ${
                match.status === "live" ? "bg-crimson/[0.04]" : ""
              }`}
            >
              <td className="px-3 py-3 align-middle sm:pl-4">
                <MatchStatusChip status={match.status} />
              </td>
              <td className="max-w-[20rem] px-3 py-3 align-middle sm:px-4">
                <span className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/tournaments/${match.tournamentSlug}`}
                    className="truncate font-medium text-chalk transition-colors hover:text-amber"
                  >
                    {match.tournamentName}
                  </a>
                  <TierBadge tier={match.tournamentTier} compact />
                </span>
              </td>
              <td className="px-3 py-3 align-middle font-mono text-xs whitespace-nowrap text-pewter sm:px-4">
                {match.roundTitle}
              </td>
              <td className="max-w-[18rem] px-3 py-3 align-middle sm:px-4">
                <span className="flex items-center gap-1.5">
                  <span className="text-meta">vs</span>
                  <Opponent
                    name={match.opponent}
                    country={match.opponentCountry}
                    slug={match.opponentSlug}
                  />
                </span>
              </td>
              <td className="px-3 py-3 align-middle font-mono text-xs whitespace-nowrap text-pewter sm:px-4">
                {match.playAll ? "All " : "Bo"}{match.bestOf}{match.ruling && (match.ruling.type === "admin" ? " · Admin decision" : " · Forfeit")}
              </td>
              <td className="px-3 py-3 text-right align-middle sm:px-4">
                <Score match={match} />
              </td>
              <td className="px-3 py-3 text-right align-middle font-mono text-xs whitespace-nowrap text-meta sm:pr-4">
                {formatMatchDate(match)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FILTERS: Array<{ key: SectionFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "active", label: "Live & Upcoming" },
  { key: "completed", label: "Completed" },
];

const VIEWS: Array<{ key: SectionView; label: string; icon: LucideIcon }> = [
  { key: "tournaments", label: "Tournaments", icon: Trophy },
  { key: "matches", label: "Matches", icon: Swords },
];

const isActiveResult = (result: TournamentResult): boolean =>
  result.status === "live" || result.status === "upcoming";

export function PlayerProfileSections({
  results,
  matches,
}: {
  results: TournamentResult[];
  matches: ProfileMatch[];
}) {
  const [filter, setFilter] = useState<SectionFilter>("all");
  const [view, setView] = useState<SectionView>("tournaments");

  const counts = useMemo(
    () => ({
      all: results.length,
      active: results.filter(isActiveResult).length,
      completed: results.filter((result) => result.status === "completed").length,
    }),
    [results]
  );

  const visibleResults = useMemo(() => {
    if (filter === "active") return results.filter(isActiveResult);
    if (filter === "completed") {
      return results.filter((result) => result.status === "completed");
    }
    return results;
  }, [results, filter]);

  const visibleMatches = useMemo(() => {
    if (filter === "active") {
      return matches.filter((match) => match.status !== "completed");
    }
    if (filter === "completed") {
      return matches.filter((match) => match.status === "completed");
    }
    return matches;
  }, [matches, filter]);

  const empty =
    view === "tournaments"
      ? visibleResults.length === 0
      : visibleMatches.length === 0;
  const emptyMessage =
    filter === "active"
      ? "No live or upcoming events on OpenBracket."
      : filter === "completed"
        ? "No completed events recorded yet."
        : "No entries recorded yet.";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="group"
          aria-label="Filter by event status"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map((entry) => {
            const selected = filter === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setFilter(entry.key)}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  selected
                    ? "border-amber bg-amber/15 text-chalk"
                    : "border-line text-pewter hover:border-pewter hover:text-chalk"
                }`}
              >
                {entry.key === "active" && counts.active > 0 ? (
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${
                      results.some((result) => result.status === "live")
                        ? "animate-pulse bg-crimson"
                        : "bg-ice"
                    }`}
                  />
                ) : null}
                {entry.label}
                <span
                  className={`font-mono text-xs tabular-nums ${
                    selected ? "text-chalk/90" : "text-meta"
                  }`}
                >
                  {counts[entry.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Section view"
          className="inline-flex shrink-0 items-center rounded-lg border border-line bg-ground/70 p-0.5"
        >
          {VIEWS.map((entry) => {
            const selected = view === entry.key;
            const Icon = entry.icon;
            return (
              <button
                key={entry.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setView(entry.key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? "bg-elevated text-chalk shadow-sm ring-1 ring-amber/40"
                    : "text-pewter hover:text-chalk"
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>

      {empty ? (
        <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
          {emptyMessage}
        </p>
      ) : view === "tournaments" ? (
        <div className="mt-4">
          <TournamentsTable results={visibleResults} />
        </div>
      ) : (
        <div className="mt-4">
          <MatchesTable matches={visibleMatches} />
        </div>
      )}
    </div>
  );
}

export function MatchSpotlight({ nextMatch }: { nextMatch: NextMatch }) {
  const mounted = useMounted();
  const { match } = nextMatch;
  const date = parseDate(match.scheduledAt);
  const hasScore = match.playerScore !== null && match.opponentScore !== null;

  return (
    <section
      aria-label={nextMatch.isLive ? "Live match" : "Next match"}
      className={`rounded-2xl border p-5 sm:p-6 ${
        nextMatch.isLive
          ? "border-crimson/40 bg-[linear-gradient(135deg,rgba(229,72,77,0.14)_0%,rgba(18,23,32,0.98)_55%)]"
          : "border-line bg-ground/50"
      }`}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="min-w-0">
          <p
            className={`inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.2em] uppercase ${
              nextMatch.isLive ? "text-[#ff7a80]" : "text-ice"
            }`}
          >
            {nextMatch.isLive ? (
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2.5 rounded-full bg-crimson" />
              </span>
            ) : (
              <CalendarClock className="size-3.5" aria-hidden="true" />
            )}
            {nextMatch.isLive ? "Live now" : "Up next"}
          </p>
          <h2 className="mt-3 font-display text-2xl leading-tight font-semibold text-chalk">
            <a
              href={`/tournaments/${nextMatch.tournamentSlug}#bracket`}
              className="transition-colors hover:text-amber"
            >
              {nextMatch.tournamentName}
            </a>
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <TierBadge tier={nextMatch.tournamentTier} />
            <LanBadge isLan={nextMatch.isLan} />
            <span className="text-sm text-pewter">
              {match.roundTitle} · {match.playAll ? "All " : "Bo"}{match.bestOf}{match.ruling && (match.ruling.type === "admin" ? " · Admin decision" : " · Forfeit")}
            </span>
          </div>
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-base text-pewter">
            <span>vs</span>
            <span className="inline-flex min-w-0 items-center gap-2 font-medium text-chalk">
              {match.opponentCountry && (
                <CountryFlag
                  code={match.opponentCountry}
                  size="sm"
                  title={getCountryName(match.opponentCountry) ?? match.opponentCountry}
                />
              )}
              {match.opponentSlug ? (
                <a
                  href={`/players/${match.opponentSlug}`}
                  className="truncate transition-colors hover:text-amber"
                >
                  {match.opponent}
                </a>
              ) : (
                <span className="truncate">{match.opponent}</span>
              )}
            </span>
            {nextMatch.isLive && hasScore && (
              <span className="font-mono text-lg font-semibold tabular-nums text-chalk">
                {match.playerScore} – {match.opponentScore}
              </span>
            )}
          </p>
        </div>

        <div className="shrink-0 lg:text-right">
          {date && (
            <>
              <time
                dateTime={match.scheduledAt ?? undefined}
                className="block font-mono text-sm text-chalk tabular-nums"
              >
                {formatMatchDate(match)}
              </time>
              {mounted && (
                <p className="mt-1 font-mono text-xs text-meta tabular-nums">
                  {LOCAL_DATE_TIME.format(date)}
                </p>
              )}
            </>
          )}
          <a
            href={`/tournaments/${nextMatch.tournamentSlug}#bracket`}
            className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-amber hover:underline"
          >
            Open bracket
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </section>
  );
}
