"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Download,
  ExternalLink,
  GitFork,
  History,
  Map as MapIcon,
  Sparkles,
  Twitch,
  Users,
  type LucideIcon,
} from "lucide-react";
import { mapSlugFromName } from "@/lib/maps";
import { playerSlugFromName } from "@/lib/types";
import type {
  Participant,
  RevisionRecord,
  ScheduleSlot,
  TournamentRecord,
} from "@/lib/types";
import { GAMES } from "@/lib/games";
import { BracketTree } from "@/components/bracket/bracket-tree";
import { EmbedCodeDialog } from "@/components/bracket/embed-code-dialog";
import { CountryFlag } from "@/components/ui/country-flag";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { getCountryName } from "@/lib/countries";

export interface TournamentDetailTabsProps {
  tournament: TournamentRecord;
  revisions: RevisionRecord[];
}

type TabKey = "bracket" | "schedule" | "participants" | "maps-rules" | "audit";

const TAB_HASHES: Record<TabKey, string> = {
  bracket: "bracket",
  schedule: "schedule",
  participants: "participants",
  "maps-rules": "maps-rules",
  audit: "audit-log",
};

interface TabDefinition {
  key: TabKey;
  label: string;
  icon: LucideIcon;
  count?: number;
}

const subscribeToNothing = () => () => {};

const UTC_CLOCK = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const UTC_SCHEDULE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const LOCAL_SCHEDULE = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
});

const TWITCH_CHANNEL = /^[a-zA-Z0-9_]{3,25}$/;

function useMounted(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatUsd(amount: number): string {
  return `US$${amount.toLocaleString("en-US")}`;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const ACTION_META: Record<
  RevisionRecord["action"],
  { label: string; className: string }
> = {
  create: {
    label: "Created",
    className: "border-emerald/30 bg-emerald/10 text-emerald",
  },
  "score-update": {
    label: "Score update",
    className: "border-ice/30 bg-ice/10 text-ice",
  },
  update: {
    label: "Updated",
    className: "border-line bg-line text-pewter",
  },
  import: {
    label: "Imported",
    className: "border-amber/30 bg-amber/10 text-amber",
  },
  delete: {
    label: "Deleted",
    className: "border-line bg-transparent text-pewter",
  },
};

function Panel({
  hidden,
  id,
  labelledBy,
  children,
}: {
  hidden: boolean;
  id: string;
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={id}
      aria-labelledby={labelledBy}
      hidden={hidden}
      className="pt-6"
    >
      {children}
    </div>
  );
}

function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
      {children}
    </div>
  );
}

function BracketPanel({ tournament }: { tournament: TournamentRecord }) {
  const matchCount = tournament.bracket.reduce(
    (total, round) => total + round.matches.length,
    0
  );
  const liveCount = tournament.bracket.reduce(
    (total, round) =>
      total + round.matches.filter((match) => match.status === "live").length,
    0
  );
  const accent =
    tournament.accentColor ?? GAMES[tournament.game].accent ?? "#e5a93b";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-chalk">Bracket</h3>
          {tournament.bracket.length > 0 && (
            <p className="text-sm text-pewter">
              {tournament.bracket.length} rounds · {matchCount} matches
              {liveCount > 0 && (
                <span className="text-crimson"> · {liveCount} live</span>
              )}
            </p>
          )}
        </div>
        <EmbedCodeDialog
          tournamentSlug={tournament.slug}
          tournamentName={tournament.name}
          accentColor={accent}
        />
      </div>
      <div className="rounded-2xl border border-line bg-ground p-3 sm:p-4">
        <BracketTree
          rounds={tournament.bracket}
          theme="dark"
          accentColor={accent}
          tournamentSlug={tournament.slug}
        />
      </div>
    </div>
  );
}

function SchedulePanel({ tournament }: { tournament: TournamentRecord }) {
  const mounted = useMounted();
  const groups = useMemo(() => {
    const map = new Map<string, ScheduleSlot[]>();
    for (const slot of tournament.schedule) {
      const list = map.get(slot.dayLabel) ?? [];
      list.push(slot);
      map.set(slot.dayLabel, list);
    }
    return [...map.entries()];
  }, [tournament.schedule]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-chalk">
            Broadcast schedule
          </h3>
          <p className="text-sm text-pewter">
            Times in UTC with your local timezone alongside.
          </p>
        </div>
        <a
          href={`/api/v1/tournaments/${tournament.slug}/ical`}
          download={`${tournament.slug}.ics`}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-2 text-sm font-medium text-chalk transition-colors hover:border-pewter/60 hover:bg-elevated"
        >
          <Download className="h-4 w-4 text-amber" aria-hidden="true" />
          Add to calendar (.ics)
        </a>
      </div>

      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState>
            <CalendarDays className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
            No broadcast schedule has been published yet.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {groups.map(([day, slots]) => (
            <section key={day} aria-label={day}>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-pewter">
                {day}
              </h4>
              <ol className="relative ml-2 border-l border-line">
                {slots.map((slot) => {
                  const start = parseDate(slot.startsAt);
                  const end = parseDate(slot.endsAt);
                  const channel = slot.streamChannel ?? "";
                  return (
                    <li key={slot.id} className="relative ml-5 pb-4 last:pb-0">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-ground bg-ice"
                      />
                      <div className="rounded-lg border border-line bg-elevated p-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono text-sm font-semibold text-chalk tabular-nums">
                            {start ? UTC_SCHEDULE.format(start) : slot.startsAt}
                            {end && ` – ${UTC_CLOCK.format(end)}`} UTC
                          </span>
                          {mounted && start && (
                            <span className="font-mono text-xs text-meta tabular-nums">
                              · {LOCAL_SCHEDULE.format(start)}
                            </span>
                          )}
                          {slot.stage && (
                            <span className="rounded-full border border-line px-2 py-px text-[11px] text-pewter">
                              {slot.stage}
                            </span>
                          )}
                          {slot.bestOf && (
                            <span className="rounded border border-line px-1 py-px font-mono text-[10px] text-pewter">
                              {slot.bestOf}
                            </span>
                          )}
                          {channel && (
                            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-pewter">
                              <Twitch
                                className="h-3.5 w-3.5 text-[#9146ff]"
                                aria-hidden="true"
                              />
                              {TWITCH_CHANNEL.test(channel) ? (
                                <a
                                  href={`https://twitch.tv/${channel}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-chalk hover:underline"
                                >
                                  twitch.tv/{channel}
                                </a>
                              ) : (
                                channel
                              )}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 font-medium text-chalk">
                          {slot.title}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ParticipantsPanel({ tournament }: { tournament: TournamentRecord }) {
  const regions = useMemo(() => {
    const map = new Map<string, Participant[]>();
    for (const participant of tournament.participants) {
      const region = participant.region ?? "Participants";
      const list = map.get(region) ?? [];
      list.push(participant);
      map.set(region, list);
    }
    return [...map.entries()].map(([region, list]) => ({
      region,
      participants: [...list].sort((a, b) => {
        const bySeed = (a.seed ?? "").localeCompare(b.seed ?? "", undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return bySeed !== 0 ? bySeed : a.name.localeCompare(b.name);
      }),
    }));
  }, [tournament.participants]);

  const confirmedCount = tournament.participants.filter(
    (participant) => participant.confirmed
  ).length;
  const rosterPending =
    tournament.participants.length === 0 && tournament.participantCount > 0;

  return (
    <div>
      <h3 className="text-lg font-semibold text-chalk">Participants</h3>
      <p className="text-sm text-pewter">
        {rosterPending ? (
          `${tournament.participantCount} expected · roster not yet published`
        ) : (
          <>
            {tournament.participants.length} entrants · {confirmedCount}{" "}
            confirmed
            {tournament.topRankedCount > 0 && (
              <span> · {tournament.topRankedCount} top-ranked in field</span>
            )}
          </>
        )}
      </p>

      {regions.length === 0 ? (
        <div className="mt-6">
          <EmptyState>
            <Users className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
            The participant list has not been published yet.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {regions.map(({ region, participants }) => (
            <section key={region} aria-label={region}>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-pewter">
                {region}
                <span className="ml-2 font-mono text-meta tabular-nums">
                  {participants.length}
                </span>
              </h4>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {participants.map((participant) => {
                  const profileHref = `/players/${playerSlugFromName(participant.name)}`;
                  const externalUrl = participant.profileUrl?.startsWith("http")
                    ? participant.profileUrl
                    : null;
                  return (
                    <li
                      key={participant.id}
                      className="flex items-center gap-3 rounded-lg border border-line bg-elevated p-3"
                    >
                      <span className="flex h-9 w-10 shrink-0 items-center justify-center rounded-md bg-line font-mono text-xs font-semibold text-amber tabular-nums">
                        {participant.seed ?? "–"}
                      </span>
                      {participant.avatarUrl && (
                        <Link
                          href={profileHref}
                          tabIndex={-1}
                          aria-hidden="true"
                          className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-line bg-surface"
                        >
                          <img
                            src={participant.avatarUrl}
                            alt=""
                            className="h-full w-full object-cover object-[50%_18%]"
                          />
                        </Link>
                      )}
                      <div className="min-w-0 flex-1">
                        <Link
                          href={profileHref}
                          className="block truncate font-medium text-chalk transition-colors hover:text-amber hover:underline"
                        >
                          {participant.name}
                        </Link>
                        <p className="flex items-center gap-1.5 text-xs text-pewter">
                          {participant.country && (
                            <CountryFlag
                              code={participant.country}
                              size="sm"
                              title={
                                getCountryName(participant.country) ??
                                participant.country
                              }
                            />
                          )}
                          <span className="truncate">
                            {[
                              participant.country
                                ? getCountryName(participant.country) ??
                                  participant.country
                                : null,
                              participant.team,
                            ]
                              .filter(Boolean)
                              .join(" · ") || region}
                          </span>
                        </p>
                        <Link
                          href={profileHref}
                          className="inline-flex items-center gap-1 text-xs text-meta transition-colors hover:text-amber hover:underline"
                        >
                          OpenBracket profile
                          <span aria-hidden="true">→</span>
                        </Link>
                      </div>
                      {participant.confirmed ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald/30 bg-emerald/10 px-2 py-px text-[10px] font-semibold text-emerald">
                          Confirmed
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full border border-line px-2 py-px text-[10px] font-medium text-meta">
                          Unconfirmed
                        </span>
                      )}
                      {externalUrl && (
                        <a
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${participant.name} external profile`}
                          className="shrink-0 rounded-md p-1.5 text-meta transition-colors hover:bg-line hover:text-chalk"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function MapsRulesPanel({ tournament }: { tournament: TournamentRecord }) {
  const totals = useMemo(
    () =>
      tournament.prizeDistribution.reduce(
        (acc, row) => {
          acc.players += row.players;
          acc.subtotal += row.amountUsd * row.players;
          return acc;
        },
        { players: 0, subtotal: 0 }
      ),
    [tournament.prizeDistribution]
  );

  return (
    <div className="space-y-10">
      <section aria-labelledby="maps-heading">
        <h3 id="maps-heading" className="text-lg font-semibold text-chalk">
          Map pool
        </h3>
        {tournament.mapPool.length === 0 ? (
          <div className="mt-4">
            <EmptyState>No map pool has been published.</EmptyState>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tournament.mapPool.map((map) => (
              <li
                key={map.name}
                className={`group rounded-lg border p-4 transition-colors ${
                  map.custom
                    ? "border-amber/50 bg-amber/5 hover:border-amber"
                    : "border-line bg-elevated hover:border-pewter/60"
                }`}
              >
                <Link
                  href={`/maps/${mapSlugFromName(map.name)}`}
                  className="flex h-full flex-col rounded-md outline-none focus-visible:ring-2 focus-visible:ring-amber"
                >
                  <MapThumbnail
                    slug={mapSlugFromName(map.name)}
                    name={map.name}
                    game={tournament.game}
                    custom={map.custom}
                    variant="compact"
                    className="mb-3"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-chalk transition-colors group-hover:text-amber">
                      {map.name}
                    </p>
                    {map.custom && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber/40 bg-amber/10 px-2 py-px text-[10px] font-semibold text-amber">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Custom
                      </span>
                    )}
                  </div>
                  {map.mode && (
                    <p className="mt-1 font-mono text-xs text-pewter">
                      {map.mode}
                    </p>
                  )}
                  {map.note && (
                    <p className="mt-2 text-xs leading-relaxed text-pewter">
                      {map.note}
                    </p>
                  )}
                  <p className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-medium text-meta transition-colors group-hover:text-amber">
                    View map
                    <ArrowRight
                      className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="rules-heading">
        <h3 id="rules-heading" className="text-lg font-semibold text-chalk">
          Tournament rules
        </h3>
        {tournament.specialRules.length === 0 ? (
          <div className="mt-4">
            <EmptyState>No special rules published.</EmptyState>
          </div>
        ) : (
          <ol className="mt-4 space-y-3">
            {tournament.specialRules.map((rule, index) => (
              <li
                key={rule}
                className="flex gap-3 rounded-lg border border-line bg-elevated p-4"
              >
                <span className="font-mono text-sm font-semibold text-amber tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <p className="text-sm leading-relaxed text-chalk/90">{rule}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="prizes-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3
            id="prizes-heading"
            className="text-lg font-semibold text-chalk"
          >
            Prize distribution
          </h3>
          <p className="font-mono text-sm text-pewter tabular-nums">
            Pool {formatUsd(tournament.prizePoolUsd)}
          </p>
        </div>
        {tournament.prizeDistribution.length === 0 ? (
          <div className="mt-4">
            <EmptyState>No prize distribution published.</EmptyState>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wider text-pewter">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Placement
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    Players
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    Per-Player USD
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {tournament.prizeDistribution.map((row) => (
                  <tr key={row.placement} className="bg-elevated">
                    <td className="px-4 py-3 font-medium text-chalk">
                      {row.placement}
                      {row.sharePercent !== undefined && (
                        <span className="ml-2 text-xs text-meta">
                          {row.sharePercent}% share
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">
                      {row.players}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">
                      {formatUsd(row.amountUsd)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-amber tabular-nums">
                      {formatUsd(row.amountUsd * row.players)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-surface">
                <tr>
                  <td className="px-4 py-3 font-semibold text-chalk">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">
                    {totals.players}
                  </td>
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3 text-right font-mono font-semibold text-amber tabular-nums">
                    {formatUsd(totals.subtotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function AuditPanel({ revisions }: { revisions: RevisionRecord[] }) {
  const mounted = useMounted();

  return (
    <div>
      <h3 className="text-lg font-semibold text-chalk">Audit log</h3>
      <p className="text-sm text-pewter">
        Every edit is public and attributable. Expand a revision to inspect its
        recorded change payload.
      </p>
      {revisions.length === 0 ? (
        <div className="mt-6">
          <EmptyState>
            <History className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
            No revisions recorded yet.
          </EmptyState>
        </div>
      ) : (
        <ol className="mt-6 space-y-3">
          {revisions.map((revision) => {
            const meta = ACTION_META[revision.action];
            const date = parseDate(revision.createdAt);
            return (
              <li
                key={revision.id}
                className="rounded-lg border border-line bg-elevated"
              >
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-line font-mono text-xs font-semibold text-chalk">
                      {initials(revision.actor) || "?"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-px text-[10px] font-semibold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        <span className="text-sm font-medium text-chalk">
                          {revision.actor}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-pewter">
                        {revision.summary}
                      </p>
                    </div>
                    <time
                      dateTime={revision.createdAt}
                      className="font-mono text-xs text-meta tabular-nums"
                    >
                      {date ? UTC_SCHEDULE.format(date) : revision.createdAt} UTC
                      {mounted && date && ` · ${LOCAL_SCHEDULE.format(date)}`}
                    </time>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-meta transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <pre className="overflow-x-auto border-t border-line bg-ground p-4 font-mono text-xs leading-relaxed text-pewter">
                    {prettyJson(revision.diffJson)}
                  </pre>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function TournamentDetailTabs({
  tournament,
  revisions,
}: TournamentDetailTabsProps) {
  const baseId = useId();
  const tabRefs = useRef(new Map<TabKey, HTMLButtonElement>());
  const [tab, setTab] = useState<TabKey>(() =>
    tournament.bracket.length > 0
      ? "bracket"
      : tournament.schedule.length > 0
        ? "schedule"
        : tournament.participants.length > 0
          ? "participants"
          : "bracket"
  );

  const tabs: TabDefinition[] = [
    { key: "bracket", label: "Bracket", icon: GitFork },
    { key: "schedule", label: "Schedule", icon: CalendarDays },
    {
      key: "participants",
      label: "Participants",
      icon: Users,
      count: tournament.participants.length,
    },
    { key: "maps-rules", label: "Maps & Rules", icon: MapIcon },
    {
      key: "audit",
      label: "Audit Log",
      icon: History,
      count: revisions.length,
    },
  ];

  useEffect(() => {
    const readHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      const match = (Object.keys(TAB_HASHES) as TabKey[]).find(
        (key) => TAB_HASHES[key] === hash
      );
      if (match) setTab(match);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);

  const selectTab = (next: TabKey) => {
    setTab(next);
    window.history.replaceState(null, "", `#${TAB_HASHES[next]}`);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((entry) => entry.key === tab);
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 || index < 0) return;
    event.preventDefault();
    const next = tabs[(index + delta + tabs.length) % tabs.length];
    selectTab(next.key);
    tabRefs.current.get(next.key)?.focus();
  };

  return (
    <section aria-label="Tournament details">
      <div
        role="tablist"
        aria-label="Tournament sections"
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {tabs.map((entry) => {
          const Icon = entry.icon;
          const active = entry.key === tab;
          return (
            <button
              key={entry.key}
              ref={(node) => {
                if (node) tabRefs.current.set(entry.key, node);
                else tabRefs.current.delete(entry.key);
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${entry.key}`}
              aria-selected={active}
              aria-controls={`${baseId}-panel-${entry.key}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(entry.key)}
              className={`relative flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber ${
                active
                  ? "text-chalk"
                  : "text-pewter hover:text-chalk"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {entry.label}
              {entry.count !== undefined && (
                <span className="rounded-full bg-line px-1.5 py-px font-mono text-[10px] text-pewter tabular-nums">
                  {entry.count}
                </span>
              )}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-amber"
                />
              )}
            </button>
          );
        })}
      </div>

      <Panel
        hidden={tab !== "bracket"}
        id={`${baseId}-panel-bracket`}
        labelledBy={`${baseId}-tab-bracket`}
      >
        <BracketPanel tournament={tournament} />
      </Panel>
      <Panel
        hidden={tab !== "schedule"}
        id={`${baseId}-panel-schedule`}
        labelledBy={`${baseId}-tab-schedule`}
      >
        <SchedulePanel tournament={tournament} />
      </Panel>
      <Panel
        hidden={tab !== "participants"}
        id={`${baseId}-panel-participants`}
        labelledBy={`${baseId}-tab-participants`}
      >
        <ParticipantsPanel tournament={tournament} />
      </Panel>
      <Panel
        hidden={tab !== "maps-rules"}
        id={`${baseId}-panel-maps-rules`}
        labelledBy={`${baseId}-tab-maps-rules`}
      >
        <MapsRulesPanel tournament={tournament} />
      </Panel>
      <Panel
        hidden={tab !== "audit"}
        id={`${baseId}-panel-audit`}
        labelledBy={`${baseId}-tab-audit`}
      >
        <AuditPanel revisions={revisions} />
      </Panel>
    </section>
  );
}
