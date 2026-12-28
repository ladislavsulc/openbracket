"use client";

import { Pager, pageSlice, SearchBox } from "@/components/aoe2/directory";
import { searchText } from "@/lib/aoe2/calendar";
import { isTeam, versus } from "@/lib/lineups";
import { SchedulePanel } from "./broadcast-schedule";
import { MatchDirectory } from "./match-directory";
import { PlayerGuide } from "./player-guide";
import { TeamCard } from "./team-card";
import { ScoreCover } from "@/components/aoe2/follow-controls";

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
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ExternalLink,
  GitFork,
  History,
  ListChecks,
  Map as MapIcon,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { poolLink, readMapPool } from "@/lib/aoe2/map-pool";
import { tournamentMapPack } from "@/lib/aoe2/map-packs";
import { mapSlugFromName } from "@/lib/maps";
import { profilePath, rankedId } from "@/lib/aoe2/identity";
import type { Participant, RevisionRecord, TournamentRecord } from "@/lib/types";
import { GAMES } from "@/lib/games";
import { BracketNavigator } from "@/components/bracket/bracket-navigator";
import { EmbedCodeDialog } from "@/components/bracket/embed-code-dialog";
import { utcSchedule } from "@/lib/utc";
import { CountryFlag } from "@/components/ui/country-flag";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { getCountryName } from "@/lib/countries";

export interface TournamentDetailTabsProps {
  tournament: TournamentRecord;
  revisions: RevisionRecord[];
  preview?: boolean;
}

type TabKey = "results" | "bracket" | "schedule" | "participants" | "maps-rules" | "audit";

const TAB_HASHES: Record<TabKey, string> = {
  results: "results",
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

const LOCAL_SCHEDULE = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
});

function useMounted(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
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

const ACTION_META: Record<RevisionRecord["action"], { label: string; className: string }> = {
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
    <div role="tabpanel" id={id} aria-labelledby={labelledBy} hidden={hidden} className="pt-6">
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

function BracketPanel({ tournament, preview }: { tournament: TournamentRecord; preview?: boolean }) {
  const matchCount = tournament.bracket.reduce(
    (total, round) =>
      total + round.matches.filter((m) => ![m.entrantA.label, m.entrantB.label].includes("BYE")).length,
    0,
  );
  const liveCount = tournament.bracket.reduce(
    (total, round) => total + round.matches.filter((match) => match.status === "live").length,
    0,
  );
  const accent = tournament.accentColor ?? GAMES[tournament.game].accent ?? "#e5a93b";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-chalk">Bracket</h3>
          {tournament.bracket.length > 0 && (
            <p className="text-sm text-pewter">
              {tournament.bracket.length} rounds · {matchCount} matches
              {liveCount > 0 && <span className="text-crimson"> · {liveCount} live</span>}
            </p>
          )}
        </div>
        {!preview && (
          <EmbedCodeDialog
            tournamentSlug={tournament.slug}
            tournamentName={tournament.name}
            accentColor={accent}
          />
        )}
      </div>
      <BracketNavigator
        rounds={tournament.bracket}
        game={tournament.game}
        participants={tournament.participants}
        teamSize={tournament.teamSize}
        theme="dark"
        accentColor={accent}
        tournamentSlug={preview ? undefined : tournament.slug}
      />
    </div>
  );
}

function ParticipantsPanel({ tournament }: { tournament: TournamentRecord }) {
  const [query, setQuery] = useState("");
  const [requested, setPage] = useState("1");
  const heading = useRef<HTMLHeadingElement>(null);
  const roster = useMemo(() => {
    const map = new Map<string, Participant[]>();
    for (const participant of tournament.participants) {
      const region = participant.region ?? (isTeam(tournament) ? "Teams" : "Participants");
      const list = map.get(region) ?? [];
      list.push(participant);
      map.set(region, list);
    }
    return [...map.entries()].flatMap(([region, list]) =>
      list
        .sort((a, b) => {
          const bySeed = (a.seed ?? "").localeCompare(b.seed ?? "", undefined, {
            numeric: true,
            sensitivity: "base",
          });
          return bySeed !== 0 ? bySeed : a.name.localeCompare(b.name);
        })
        .map((person) => ({
          region,
          person,
          search: [
            person.name,
            person.seed,
            person.region,
            person.team,
            person.country,
            getCountryName(person.country),
            ...(person.members ?? []).flatMap((m) => [m.name, m.country, getCountryName(m.country)]),
          ]
            .map((text) => searchText(text ?? ""))
            .join(" "),
        })),
    );
  }, [tournament.participants]);
  const words = query.trim().split(/\s+/).map(searchText).filter(Boolean);
  const filtered = roster.filter((row) => words.every((word) => row.search.includes(word)));
  const page = pageSlice(filtered, requested, 24);
  const regions = new Map<string, Participant[]>();
  for (const row of page.shown) {
    const people = regions.get(row.region) ?? [];
    people.push(row.person);
    regions.set(row.region, people);
  }

  const teams = isTeam(tournament);
  const confirmedCount = tournament.participants.filter((participant) => participant.confirmed).length;
  const rosterPending = tournament.participants.length === 0 && tournament.participantCount > 0;

  return (
    <div>
      <h3
        ref={heading}
        tabIndex={-1}
        className="scroll-mt-24 text-lg font-semibold text-chalk focus:outline-none"
      >
        {teams ? versus(tournament.teamSize!) + " lineups" : "Participants"}
      </h3>
      <p className="text-sm text-pewter">
        {rosterPending ? (
          `${tournament.participantCount} expected · roster not yet published`
        ) : (
          <>
            {tournament.participants.length} {teams ? "teams" : "entrants"} · {confirmedCount} confirmed
            {tournament.topRankedCount > 0 && <span> · {tournament.topRankedCount} top-ranked in field</span>}
          </>
        )}
      </p>

      {roster.length > 12 && (
        <div className="discovery mt-4 flex flex-wrap items-center gap-3">
          <SearchBox
            label="Search the roster"
            placeholder={teams ? "Team, player or country" : "Player, seed, team or country"}
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage("1");
            }}
          />
          <span role="status" className="text-sm text-pewter">
            {filtered.length} of {roster.length}
          </span>
        </div>
      )}
      {regions.size === 0 ? (
        <div className="mt-6">
          <EmptyState>
            <Users className="mx-auto mb-3 h-6 w-6" aria-hidden="true" />
            {roster.length
              ? "No matching entries. Try a different name, seed or country."
              : "The participant list has not been published yet."}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {Array.from(regions, ([region, participants]) => (
            <section key={region} aria-label={region}>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-pewter">
                {region}
                <span className="ml-2 font-mono text-meta tabular-nums">{participants.length}</span>
              </h4>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {participants.map((participant) => {
                  if (teams)
                    return (
                      <TeamCard
                        key={participant.id}
                        team={participant}
                        size={tournament.teamSize!}
                        game={tournament.game}
                      />
                    );
                  const profileHref = profilePath(participant.name, tournament.game, participant.profileUrl);
                  const account = rankedId(profileHref);
                  const externalUrl = /^https?:\/\//i.test(participant.profileUrl ?? "")
                    ? participant.profileUrl
                    : null;
                  return (
                    <li
                      key={participant.id}
                      className="group relative flex min-w-0 items-center gap-3 rounded-lg border border-line bg-elevated p-3 hover:border-pewter/60"
                    >
                      <span className="flex h-9 w-10 shrink-0 items-center justify-center rounded-md bg-line font-mono text-xs font-semibold text-amber tabular-nums">
                        {participant.seed ?? "–"}
                      </span>
                      {participant.avatarUrl && (
                        <img
                          src={participant.avatarUrl}
                          alt=""
                          className="size-10 shrink-0 rounded-md border border-line bg-surface object-cover object-[50%_18%]"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <a
                          href={participant.eventOnly ? undefined : profileHref}
                          className="block truncate font-medium text-chalk transition-colors after:absolute after:inset-0 group-hover:text-amber group-hover:underline"
                        >
                          {participant.name}
                        </a>
                        <p className="flex items-center gap-1.5 text-xs text-pewter">
                          {participant.country && (
                            <CountryFlag
                              code={participant.country}
                              size="sm"
                              title={getCountryName(participant.country) ?? participant.country}
                            />
                          )}
                          <span className="truncate">
                            {[
                              participant.country
                                ? (getCountryName(participant.country) ?? participant.country)
                                : null,
                              participant.team,
                            ]
                              .filter(Boolean)
                              .join(" · ") || region}
                          </span>
                        </p>
                        <span className="inline-flex items-center gap-1 text-xs text-pewter">
                          {account
                            ? "DE #" + account
                            : profileHref.includes("/aoe2/players/")
                              ? "Tournament record"
                              : "Player profile"}
                          <span aria-hidden="true">→</span>
                        </span>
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
                          className="relative shrink-0 rounded-md p-1.5 text-meta transition-colors hover:bg-line hover:text-chalk"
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
          <div className="discovery">
            <Pager
              {...page}
              onChange={(value) => {
                setPage(value);
                heading.current?.focus({ preventScroll: true });
                heading.current?.scrollIntoView({ block: "start" });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function MapsRulesPanel({ tournament, preview }: { tournament: TournamentRecord; preview?: boolean }) {
  const pack = tournamentMapPack(tournament);
  const reusable =
    tournament.game === "aoe2"
      ? readMapPool(tournament.mapPool.map((m) => mapSlugFromName(m.name)).join(","))
      : [];
  const totals = useMemo(
    () =>
      tournament.prizeDistribution.reduce(
        (acc, row) => {
          acc.players += row.players;
          acc.subtotal += row.amountUsd * row.players;
          return acc;
        },
        { players: 0, subtotal: 0 },
      ),
    [tournament.prizeDistribution],
  );

  return (
    <div className="space-y-10">
      {tournament.matchRules && <PlayerGuide t={tournament} preview={preview} />}
      <section aria-labelledby="maps-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h3 id="maps-heading" className="text-lg font-semibold text-chalk">
              Map pool
            </h3>
            {pack && (
              <a
                href={pack.url}
                className="inline-flex items-center gap-1 text-sm text-amber hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                {pack.name}
                <ExternalLink size={14} aria-hidden />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </div>
          {!!reusable.length && (
            <a href={poolLink(reusable)} className="text-sm text-amber hover:underline">
              {reusable.length === tournament.mapPool.length
                ? "Explore this map pool"
                : "Explore " + reusable.length + " catalog maps"}{" "}
              →
            </a>
          )}
        </div>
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
                <a
                  href={`/maps/${mapSlugFromName(map.name)}`}
                  className="flex h-full flex-col rounded-md outline-none focus-visible:ring-2 focus-visible:ring-amber"
                >
                  <MapThumbnail
                    slug={mapSlugFromName(map.name)}
                    name={map.name}
                    game={tournament.game}
                    custom={map.custom}
                    imageUrl={pack?.preview(map.name)}
                    variant="compact"
                    className={pack ? "mb-3 aspect-[2/1] p-2" : "mb-3"}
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
                  {map.mode && <p className="mt-1 font-mono text-xs text-pewter">{map.mode}</p>}
                  {map.note && <p className="mt-2 text-xs leading-relaxed text-pewter">{map.note}</p>}
                  <p className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-medium text-meta transition-colors group-hover:text-amber">
                    View map
                    <ArrowRight
                      className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </p>
                </a>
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
              <li key={rule} className="flex gap-3 rounded-lg border border-line bg-elevated p-4">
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
          <h3 id="prizes-heading" className="text-lg font-semibold text-chalk">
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
                        <span className="ml-2 text-xs text-meta">{row.sharePercent}% share</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">{row.players}</td>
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
                  <td className="px-4 py-3 font-semibold text-chalk">Total</td>
                  <td className="px-4 py-3 text-right font-mono text-chalk tabular-nums">{totals.players}</td>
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
        Every edit is public and attributable. Expand a revision to inspect its recorded change payload.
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
              <li key={revision.id} className="rounded-lg border border-line bg-elevated">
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
                        <span className="text-sm font-medium text-chalk">{revision.actor}</span>
                      </div>
                      <p className="mt-1 text-sm text-pewter">{revision.summary}</p>
                    </div>
                    <time dateTime={revision.createdAt} className="font-mono text-xs text-meta tabular-nums">
                      {date ? utcSchedule(date) : revision.createdAt} UTC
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

export function TournamentDetailTabs({ tournament, revisions, preview = false }: TournamentDetailTabsProps) {
  const baseId = useId();
  const tabRefs = useRef(new Map<TabKey, HTMLButtonElement>());
  const [tab, setTab] = useState<TabKey>(() =>
    tournament.bracket.length > 0
      ? "bracket"
      : tournament.schedule.length > 0
        ? "schedule"
        : tournament.participants.length > 0
          ? "participants"
          : "bracket",
  );

  const [focusId, setFocusId] = useState<string>();
  const tabs: TabDefinition[] = [
    { key: "bracket", label: "Bracket", icon: GitFork },
    { key: "results", label: "Matches", icon: ListChecks },
    { key: "schedule", label: "Schedule", icon: CalendarDays },
    {
      key: "participants",
      label: isTeam(tournament) ? "Teams" : "Participants",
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

  if (preview) tabs.pop();
  useEffect(() => {
    if (preview) return;
    const readHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      const ref = hash.match(/^results\/([A-Za-z0-9._-]{1,80})$/)?.[1];
      setFocusId(ref);
      if (ref) {
        setTab("results");
        requestAnimationFrame(() =>
          tabRefs.current.get("results")?.scrollIntoView({ block: "start", inline: "center" }),
        );
        return;
      }
      const match = (Object.keys(TAB_HASHES) as TabKey[]).find((key) => TAB_HASHES[key] === hash);
      if (match) {
        setTab(match);
        requestAnimationFrame(() =>
          tabRefs.current.get(match)?.scrollIntoView({ block: "start", inline: "center" }),
        );
      }
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, [preview]);

  const selectTab = (next: TabKey) => {
    setFocusId(undefined);
    setTab(next);
    if (!preview) window.history.replaceState(window.history.state, "", `#${TAB_HASHES[next]}`);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((entry) => entry.key === tab);
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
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
        className="flex gap-1 overflow-x-auto border-b border-line [&>button]:scroll-mt-20"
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
              style={{ scrollMarginBlockStart: "86px" }}
              id={`${baseId}-tab-${entry.key}`}
              aria-selected={active}
              aria-controls={`${baseId}-panel-${entry.key}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(entry.key)}
              className={`relative flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber ${
                active ? "text-chalk" : "text-pewter hover:text-chalk"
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

      <Panel hidden={tab !== "bracket"} id={`${baseId}-panel-bracket`} labelledBy={`${baseId}-tab-bracket`}>
        {tournament.game === "aoe2" && !preview && tournament.bracket.length > 0 ? (
          <ScoreCover label="bracket and standings">
            <BracketPanel tournament={tournament} preview={preview} />
          </ScoreCover>
        ) : (
          <BracketPanel tournament={tournament} preview={preview} />
        )}
      </Panel>
      <Panel hidden={tab !== "results"} id={`${baseId}-panel-results`} labelledBy={`${baseId}-tab-results`}>
        {tab === "results" &&
          (tournament.game === "aoe2" && !preview ? (
            <ScoreCover label="match results">
              <MatchDirectory key={focusId} tournament={tournament} focusId={focusId} />
            </ScoreCover>
          ) : (
            <MatchDirectory key={focusId} tournament={tournament} preview={preview} focusId={focusId} />
          ))}
      </Panel>
      <Panel hidden={tab !== "schedule"} id={`${baseId}-panel-schedule`} labelledBy={`${baseId}-tab-schedule`}>
        {tab === "schedule" && <SchedulePanel tournament={tournament} preview={preview} />}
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
        <MapsRulesPanel tournament={tournament} preview={preview} />
      </Panel>
      <Panel hidden={tab !== "audit"} id={`${baseId}-panel-audit`} labelledBy={`${baseId}-tab-audit`}>
        <AuditPanel revisions={revisions} />
      </Panel>
    </section>
  );
}
