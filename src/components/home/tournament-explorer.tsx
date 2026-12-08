"use client";

import {
  BadgeCheck,
  CalendarPlus,
  Code,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
  Search,
  SearchX,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useState } from "react";
import { GamePill } from "@/components/ui/game-pill";
import { TierBadge } from "@/components/ui/tier-badge";
import { TournamentCrest } from "@/components/ui/tournament-crest";
import { VisibilityExplainer } from "@/components/ui/visibility-explainer";
import { GAME_LIST } from "@/lib/games";
import { safeMediaUrl, sanitizeLogoSvg } from "@/lib/svg";
import type {
  BracketMatch,
  GameSlug,
  Tier,
  TournamentRecord,
  TournamentStatus,
} from "@/lib/types";
import { TournamentTable } from "./tournament-table";
import {
  type ExplorerItem,
  type ExplorerView,
  formatDateRange,
  formatLocationLabel,
  formatUsd,
  STATUS_LABELS,
  STATUS_STYLES,
  VIEW_STORAGE_KEY,
} from "./tournament-format";

const CONTAINER = "mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8";

const ALL_GAMES = "all" as const;
const ALL_TIERS = "all" as const;
const ALL_STATUSES = "all" as const;

type GameFilter = GameSlug | typeof ALL_GAMES;
type TierFilter = Tier | typeof ALL_TIERS;
type StatusFilter = TournamentStatus | typeof ALL_STATUSES;

const TIER_FILTERS: Tier[] = ["S", "A", "B", "C", "Community"];
const STATUS_FILTERS: TournamentStatus[] = ["live", "upcoming", "completed"];
const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};
const DEFAULT_VIEW: ExplorerView = "cards";

export interface TournamentExplorerProps {
  items: ExplorerItem[];
  initialGame?: GameSlug;
  initialView?: ExplorerView;
}

interface ViewOption {
  view: ExplorerView;
  label: string;
  icon: typeof LayoutGrid;
}

const VIEW_OPTIONS: ViewOption[] = [
  { view: "cards", label: "Cards", icon: LayoutGrid },
  { view: "table", label: "Table", icon: List },
];

function readStoredView(): ExplorerView | null {
  try {
    const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return stored === "table" || stored === "cards" ? stored : null;
  } catch {
    return null;
  }
}

function ViewSwitcher({
  view,
  onChange,
}: {
  view: ExplorerView;
  onChange: (view: ExplorerView) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Tournament view"
      className="inline-flex shrink-0 items-center rounded-lg border border-line bg-ground/70 p-0.5"
    >
      {VIEW_OPTIONS.map((option) => {
        const active = view === option.view;
        const Icon = option.icon;
        return (
          <button
            key={option.view}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.view)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? "bg-elevated text-chalk shadow-sm ring-1 ring-amber/40"
                : "text-pewter hover:text-chalk"
            }`}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

interface LiveMatchPreview {
  match: BracketMatch;
  roundTitle: string;
}

function compareItems(a: ExplorerItem, b: ExplorerItem): number {
  const rank =
    STATUS_RANK[a.tournament.status] - STATUS_RANK[b.tournament.status];
  if (rank !== 0) {
    return rank;
  }
  const delta = a.tournament.startDate.localeCompare(b.tournament.startDate);
  return a.tournament.status === "upcoming" ? delta : -delta;
}

function matchesQuery(tournament: TournamentRecord, query: string): boolean {
  const haystack = [
    tournament.name,
    tournament.shortName ?? "",
    tournament.summary,
    tournament.location,
    tournament.slug,
    ...tournament.organizers,
    ...tournament.participants.map((participant) => participant.name),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function findLiveMatches(tournament: TournamentRecord): LiveMatchPreview[] {
  const live: LiveMatchPreview[] = [];
  for (const round of tournament.bracket) {
    for (const match of round.matches) {
      if (match.status === "live") {
        live.push({ match, roundTitle: round.title });
      }
    }
  }
  return live;
}

function findLatestResult(
  tournament: TournamentRecord
): LiveMatchPreview | null {
  let latest: LiveMatchPreview | null = null;
  for (const round of tournament.bracket) {
    for (const match of round.matches) {
      if (match.status === "completed") {
        latest = { match, roundTitle: round.title };
      }
    }
  }
  return latest;
}

function findUpcomingMatches(
  tournament: TournamentRecord
): LiveMatchPreview[] {
  const upcoming: LiveMatchPreview[] = [];
  for (const round of tournament.bracket) {
    for (const match of round.matches) {
      if (
        match.status === "pending" &&
        !/^(winner|loser|tbd)\b/i.test(match.entrantA.label) &&
        !/^(winner|loser|tbd)\b/i.test(match.entrantB.label)
      ) {
        upcoming.push({ match, roundTitle: round.title });
      }
    }
  }
  return upcoming;
}

interface FilterButtonProps {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accent?: string;
}

function FilterButton({
  selected,
  onClick,
  children,
  accent,
}: FilterButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${
        selected
          ? "border-amber bg-amber/15 text-chalk"
          : "border-line bg-ground/40 text-pewter hover:border-pewter/70 hover:text-chalk"
      }`}
    >
      {accent ? (
        <span
          aria-hidden="true"
          className="size-2 rounded-full"
          style={{ backgroundColor: accent }}
        />
      ) : null}
      {children}
    </button>
  );
}

function Count({ value, selected = false }: { value: number; selected?: boolean }) {
  return (
    <span
      className={`font-mono text-xs tabular-nums ${
        selected ? "text-chalk/90" : "text-meta"
      }`}
    >
      {value}
    </span>
  );
}

function Scoreline({ match, roundTitle }: LiveMatchPreview) {
  const isPending = match.status === "pending";
  return (
    <div className="rounded-md border border-line bg-elevated px-3 py-2">
      <p className="font-mono text-[11px] tracking-wider text-meta uppercase">
        {roundTitle} · Bo{match.bestOf}
        {isPending ? " · Up next" : ""}
      </p>
      <p className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
        <span className="truncate font-medium text-chalk">
          {match.entrantA.label}
        </span>
        <span className="font-mono text-xs font-semibold tabular-nums text-pewter">
          {isPending
            ? "vs"
            : `${match.entrantA.score ?? "?"} – ${match.entrantB.score ?? "?"}`}
        </span>
        <span className="truncate text-right font-medium text-chalk">
          {match.entrantB.label}
        </span>
      </p>
    </div>
  );
}

function StatusChip({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide uppercase ${STATUS_STYLES[status]}`}
    >
      {status === "live" ? (
        <span
          aria-hidden="true"
          className="size-1.5 animate-pulse rounded-full bg-crimson"
        />
      ) : null}
      {STATUS_LABELS[status]}
    </span>
  );
}

function Logo({ tournament }: { tournament: TournamentRecord }) {
  const logoUrl = safeMediaUrl(tournament.logoUrl);
  const svg = sanitizeLogoSvg(tournament.logoSvg);

  if (logoUrl) {
    return (
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-elevated p-1.5">
        <img
          src={logoUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  if (svg) {
    return (
      <div
        aria-hidden="true"
        className="flex size-12 shrink-0 items-center justify-center rounded-md border border-line bg-elevated p-1.5 [&>svg]:h-full [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }

  return (
    <TournamentCrest
      name={tournament.name}
      shortName={tournament.shortName}
      slug={tournament.slug}
      game={tournament.game}
      accentColor={tournament.accentColor}
      size="sm"
    />
  );
}

function formatEventCount(count: number): string {
  return count === 1 ? "1 event" : `${count} events`;
}

function TournamentCard({ item }: { item: ExplorerItem }) {
  const { tournament, tier, visibility } = item;
  const matcherinoUrl = tournament.links.matcherinoUrl;
  const locationLabel = formatLocationLabel(
    tournament.location,
    tournament.isLan
  );
  const showOnlineTag =
    !tournament.isLan && !/^online\b/i.test(locationLabel);

  return (
    <article className="flex min-w-0 flex-1 flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-pewter/50 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <Logo tournament={tournament} />
        <div className="flex flex-wrap justify-end gap-2">
          <GamePill game={tournament.game} />
          <TierBadge tier={tier.tier} score={tier.totalScore} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusChip status={tournament.status} />
        {tournament.verifiedOrganizer ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald">
            <BadgeCheck className="size-4" />
            <span className="sr-only">Verified organizer</span>
          </span>
        ) : null}
        {visibility.visibleOnHomepage ? null : (
          <span className="rounded-md border border-line px-2 py-0.5 font-mono text-[11px] tracking-wide text-meta uppercase">
            Calendar only
          </span>
        )}
        <VisibilityExplainer visibility={visibility} />
      </div>

      <h3 className="mt-3 font-display text-lg leading-snug font-semibold text-chalk">
        <Link
          href={`/tournaments/${tournament.slug}`}
          className="transition-colors hover:text-amber"
        >
          {tournament.name}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-pewter">
        {tournament.summary}
      </p>

      <dl className="mt-5 space-y-2.5 pb-5 text-[13px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-meta">Dates</dt>
          <dd className="text-right font-mono text-chalk">
            {formatDateRange(tournament.startDate, tournament.endDate)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-meta">Location</dt>
          <dd className="flex min-w-0 items-center justify-end gap-1.5 text-right text-chalk">
            <MapPin className="size-3.5 shrink-0 text-meta" />
            <span className="truncate">{locationLabel}</span>
            {tournament.isLan ? (
              <span className="shrink-0 rounded-sm border border-ice/50 bg-ice/15 px-1.5 font-mono text-[11px] tracking-wide text-ice uppercase">
                LAN
              </span>
            ) : showOnlineTag ? (
              <span className="shrink-0 font-mono text-[11px] tracking-wide text-meta uppercase">
                Online
              </span>
            ) : null}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-meta">Prize pool</dt>
          <dd className="flex flex-wrap items-center justify-end gap-2">
            {tournament.prizePoolUsd > 0 ? (
              <span className="font-mono font-medium tabular-nums text-chalk">
                {formatUsd(tournament.prizePoolUsd)}
              </span>
            ) : (
              <span className="text-meta">None</span>
            )}
            {tournament.crowdfundingEnabled ? (
              matcherinoUrl ? (
                <a
                  href={matcherinoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md border border-amber/50 bg-amber/15 px-1.5 py-0.5 font-mono text-[11px] tracking-wide text-amber uppercase transition-colors hover:bg-amber/25"
                >
                  Matcherino
                </a>
              ) : (
                <span className="rounded-md border border-amber/50 bg-amber/15 px-1.5 py-0.5 font-mono text-[11px] tracking-wide text-amber uppercase">
                  Crowdfunded
                </span>
              )
            ) : null}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-meta">Organizers</dt>
          <dd className="text-right text-pewter">
            {tournament.organizers.join(", ")}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <Link
          href={`/tournaments/${tournament.slug}`}
          className="inline-flex items-center gap-1.5 rounded-md bg-amber px-3.5 py-1.5 text-xs font-semibold text-ground transition-colors hover:bg-amber/85"
        >
          {tournament.bracket.length > 0 ? "View Bracket" : "View Event"}
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/embed/${tournament.slug}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk"
          >
            <Code className="size-3.5" />
            Embed
          </Link>
          <a
            href={`/api/v1/tournaments/${tournament.slug}/ical`}
            className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk"
          >
            <CalendarPlus className="size-3.5" />
            iCal
          </a>
        </div>
      </div>
    </article>
  );
}

function LiveSpotlight({ liveItems }: { liveItems: ExplorerItem[] }) {
  const featured = liveItems[0];
  if (!featured) {
    return null;
  }
  const { tournament, tier } = featured;
  const livePreviews = findLiveMatches(tournament).slice(0, 2);
  const upcomingPreviews =
    livePreviews.length === 0 ? findUpcomingMatches(tournament).slice(0, 2) : [];
  const latestResult =
    livePreviews.length === 0 && upcomingPreviews.length === 0
      ? findLatestResult(tournament)
      : null;
  const previews = livePreviews.length > 0 ? livePreviews : upcomingPreviews;
  const others = liveItems.slice(1, 4);
  const hiddenCount = liveItems.length - 1 - others.length;

  return (
    <section
      aria-label="Live now"
      className="mt-8 rounded-card border border-crimson/35 bg-[linear-gradient(135deg,rgba(229,72,77,0.12)_0%,rgba(18,23,32,0.98)_55%)] p-5 sm:p-6"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.2em] text-[#ff7a80] uppercase">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-crimson" />
            </span>
            Live now
          </p>
          <h2 className="mt-3 font-display text-2xl leading-tight font-semibold text-chalk">
            <Link
              href={`/tournaments/${tournament.slug}`}
              className="transition-colors hover:text-amber"
            >
              {tournament.name}
            </Link>
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <GamePill game={tournament.game} />
            <TierBadge tier={tier.tier} score={tier.totalScore} />
            <span className="text-sm text-pewter">
              {formatLocationLabel(tournament.location, tournament.isLan)}
              {tournament.isLan ? " · LAN" : ""}
              {tournament.prizePoolUsd > 0
                ? ` · ${formatUsd(tournament.prizePoolUsd)}`
                : ""}
            </span>
          </div>
          {liveItems.length > 1 ? (
            <p className="mt-4 text-sm text-pewter">
              {liveItems.length} events live ·{" "}
              {others.map((other, index) => (
                <span key={other.tournament.id}>
                  {index > 0 ? ", " : ""}
                  <Link
                    href={`/tournaments/${other.tournament.slug}`}
                    className="text-chalk underline decoration-line underline-offset-4 transition-colors hover:text-amber"
                  >
                    {other.tournament.name}
                  </Link>
                </span>
              ))}
              {hiddenCount > 0 ? ` +${hiddenCount} more` : ""}
            </p>
          ) : null}
        </div>

        <div className="min-w-0 space-y-2.5">
          {previews.length > 0 ? (
            previews.map((preview) => (
              <Scoreline key={preview.match.id} {...preview} />
            ))
          ) : latestResult ? (
            <Scoreline {...latestResult} />
          ) : (
            <p className="rounded-md border border-line bg-elevated px-3.5 py-2.5 text-sm text-pewter">
              Bracket underway — no match score posted yet.
            </p>
          )}
          <div className="pt-1">
            <Link
              href={`/tournaments/${tournament.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-amber hover:underline"
            >
              Open live bracket →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TournamentExplorer({
  items,
  initialGame,
  initialView,
}: TournamentExplorerProps) {
  const [lastInitialGame, setLastInitialGame] = useState(initialGame);
  const [game, setGame] = useState<GameFilter>(initialGame ?? ALL_GAMES);
  const [tier, setTier] = useState<TierFilter>(ALL_TIERS);
  const [status, setStatus] = useState<StatusFilter>(ALL_STATUSES);
  const [query, setQuery] = useState("");
  const [lastInitialView, setLastInitialView] = useState(initialView);
  const [view, setView] = useState<ExplorerView>(initialView ?? DEFAULT_VIEW);

  if (initialGame !== lastInitialGame) {
    setLastInitialGame(initialGame);
    setGame(initialGame ?? ALL_GAMES);
  }

  if (initialView !== lastInitialView) {
    setLastInitialView(initialView);
    setView(initialView ?? DEFAULT_VIEW);
  }

  useEffect(() => {
    if (initialView === undefined) {
      const stored = readStoredView();
      if (stored) {
        setView(stored);
      }
    }
  }, [initialView]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (game === ALL_GAMES) {
      url.searchParams.delete("game");
    } else {
      url.searchParams.set("game", game);
    }
    window.history.replaceState(null, "", url);
  }, [game]);

  function selectView(next: ExplorerView) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private mode, blocked); the view still switches.
    }
    const url = new URL(window.location.href);
    if (next === "cards") {
      url.searchParams.delete("view");
    } else {
      url.searchParams.set("view", next);
    }
    window.history.replaceState(null, "", url);
  }

  const gameCounts = useMemo(() => {
    const counts: Partial<Record<GameSlug, number>> = {};
    for (const item of items) {
      counts[item.tournament.game] = (counts[item.tournament.game] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const metrics = useMemo(() => {
    let live = 0;
    let prize = 0;
    const games = new Set<GameSlug>();
    for (const item of items) {
      if (item.tournament.status === "live") {
        live += 1;
      }
      prize += item.tournament.prizePoolUsd;
      games.add(item.tournament.game);
    }
    return { events: items.length, live, prize, games: games.size };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (game !== ALL_GAMES && item.tournament.game !== game) {
          return false;
        }
        if (tier !== ALL_TIERS && item.tier.tier !== tier) {
          return false;
        }
        if (status !== ALL_STATUSES && item.tournament.status !== status) {
          return false;
        }
        return q === "" || matchesQuery(item.tournament, q);
      })
      .sort(compareItems);
  }, [items, game, tier, status, query]);

  const liveItems = filtered.filter(
    (item) => item.tournament.status === "live"
  );

  const hasFilters =
    game !== ALL_GAMES ||
    tier !== ALL_TIERS ||
    status !== ALL_STATUSES ||
    query !== "";

  function clearFilters() {
    setGame(ALL_GAMES);
    setTier(ALL_TIERS);
    setStatus(ALL_STATUSES);
    setQuery("");
  }

  return (
    <div className="pb-20">
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_75%_at_12%_0%,rgba(229,169,59,0.075),transparent_70%)]"
        />
        <div className={`${CONTAINER} relative pt-10 pb-10 lg:pt-14 lg:pb-12`}>
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-amber uppercase">
            Tournament explorer
          </p>
          <h1 className="mt-4 max-w-4xl text-balance font-display text-4xl leading-[1.08] font-semibold tracking-tight text-chalk sm:text-5xl lg:text-6xl">
            The open esports encyclopedia.{" "}
            <span className="text-pewter">
              Zero wikitext. Transparent rules.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-pewter">
            Every tournament across five titles in one place. Tiers come from a
            published formula, homepage placement follows published lead-time
            windows, and every bracket is structured data you can embed or
            subscribe to.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 rounded-md bg-amber px-4 py-2.5 text-sm font-semibold text-ground transition-colors hover:bg-amber/85"
            >
              <Code className="size-4" />
              Launch Visual Studio
            </Link>
            <Link
              href="/import"
              className="inline-flex items-center gap-2 rounded-md border border-line bg-elevated px-4 py-2.5 text-sm font-medium text-chalk transition-colors hover:border-pewter"
            >
              <Upload className="size-4 text-amber" />
              Import from Liquipedia
            </Link>
            <a
              href="/api/v1/calendar.ics"
              className="inline-flex items-center gap-2 rounded-md border border-line bg-elevated px-4 py-2.5 text-sm font-medium text-chalk transition-colors hover:border-pewter"
            >
              <CalendarPlus className="size-4 text-amber" />
              Subscribe iCal Feed
            </a>
          </div>
        </div>
      </section>

      <section
        aria-label="Platform metrics"
        className="border-b border-line bg-ground"
      >
        <dl className={`${CONTAINER} grid grid-cols-2 md:grid-cols-4`}>
          <div className="flex flex-col justify-between border-b border-line py-5 pr-5 md:border-b-0 md:py-6 md:pr-8">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Events
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.events}
            </dd>
          </div>
          <div className="flex flex-col justify-between border-b border-l border-line py-5 pl-5 md:border-b-0 md:px-8 md:py-6">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Live now
            </dt>
            <dd className="mt-2 inline-flex items-center gap-2.5 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.live > 0 ? (
                <span aria-hidden="true" className="relative flex size-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson opacity-60" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-crimson" />
                </span>
              ) : null}
              {metrics.live}
            </dd>
          </div>
          <div className="flex flex-col justify-between py-5 pr-5 md:border-l md:border-line md:px-8 md:py-6">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Combined prize pool
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {formatUsd(metrics.prize)}
            </dd>
          </div>
          <div className="flex flex-col justify-between border-l border-line py-5 pl-5 md:py-6 md:pl-8">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Games
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.games}
            </dd>
          </div>
        </dl>
      </section>

      <div className={CONTAINER}>
        <section
          aria-labelledby="filters-heading"
          className="mt-8 rounded-card border border-line bg-surface p-5 sm:p-6"
        >
          <h2 id="filters-heading" className="sr-only">
            Filter tournaments
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-meta" />
              <label htmlFor="tournament-search" className="sr-only">
                Search tournaments, organizers, or players
              </label>
              <input
                id="tournament-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search tournaments, organizers, players…"
                autoComplete="off"
                className="w-full rounded-md border border-line bg-ground py-2.5 pr-9 pl-10 text-sm text-chalk placeholder:text-meta focus:border-amber focus:ring-1 focus:ring-amber/35 focus:outline-none"
              />
              {query !== "" ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded text-meta transition-colors hover:text-chalk"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </div>
            <p
              aria-live="polite"
              className="font-mono text-xs tabular-nums text-pewter sm:shrink-0 sm:text-sm"
            >
              {filtered.length} of {items.length} events
            </p>
          </div>

          <div className="mt-4 space-y-3.5 border-t border-line pt-4">
            <div
              role="group"
              aria-labelledby="filter-game"
              className="flex items-start gap-3"
            >
              <span
                id="filter-game"
                className="w-14 shrink-0 pt-2 font-mono text-[11px] tracking-wider text-meta uppercase"
              >
                Game
              </span>
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <FilterButton
                  selected={game === ALL_GAMES}
                  onClick={() => setGame(ALL_GAMES)}
                >
                  All Games <Count value={items.length} selected={game === ALL_GAMES} />
                </FilterButton>
                {GAME_LIST.map((entry) => (
                  <FilterButton
                    key={entry.slug}
                    selected={game === entry.slug}
                    onClick={() => setGame(entry.slug)}
                    accent={entry.accent}
                  >
                    {entry.shortName}{" "}
                    <Count
                      value={gameCounts[entry.slug] ?? 0}
                      selected={game === entry.slug}
                    />
                  </FilterButton>
                ))}
              </div>
            </div>

            <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-6">
              <div
                role="group"
                aria-labelledby="filter-tier"
                className="flex items-start gap-3"
              >
                <span
                  id="filter-tier"
                  className="w-14 shrink-0 pt-2 font-mono text-[11px] tracking-wider text-meta uppercase"
                >
                  Tier
                </span>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <FilterButton
                    selected={tier === ALL_TIERS}
                    onClick={() => setTier(ALL_TIERS)}
                  >
                    All
                  </FilterButton>
                  {TIER_FILTERS.map((value) => (
                    <FilterButton
                      key={value}
                      selected={tier === value}
                      onClick={() => setTier(value)}
                    >
                      {value}
                    </FilterButton>
                  ))}
                </div>
              </div>
              <div
                role="group"
                aria-labelledby="filter-status"
                className="flex items-start gap-3"
              >
                <span
                  id="filter-status"
                  className="w-14 shrink-0 pt-2 font-mono text-[11px] tracking-wider text-meta uppercase"
                >
                  Status
                </span>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <FilterButton
                    selected={status === ALL_STATUSES}
                    onClick={() => setStatus(ALL_STATUSES)}
                  >
                    All
                  </FilterButton>
                  {STATUS_FILTERS.map((value) => (
                    <FilterButton
                      key={value}
                      selected={status === value}
                      onClick={() => setStatus(value)}
                    >
                      {STATUS_LABELS[value]}
                    </FilterButton>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <LiveSpotlight liveItems={liveItems} />

        <section aria-labelledby="tournaments-heading" className="mt-10">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="tournaments-heading"
              className="font-display text-xl font-semibold text-chalk"
            >
              Tournaments
            </h2>
            <div className="flex items-center gap-4">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm font-medium text-amber hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
              <ViewSwitcher view={view} onChange={selectView} />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-5 flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-16 text-center">
              <SearchX className="size-8 text-meta" />
              <p className="mt-4 font-display text-lg font-semibold text-chalk">
                No tournaments match these filters
              </p>
              <p className="mt-1 max-w-md text-sm text-pewter">
                Try a different game, tier, or status, or clear the search to
                see every event on OpenBracket.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 rounded-md border border-line px-4 py-2 text-sm font-medium text-chalk transition-colors hover:border-pewter"
              >
                Clear filters
              </button>
            </div>
          ) : view === "table" ? (
            <TournamentTable items={filtered} />
          ) : (
            <ul className="mt-5 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((item) => (
                <li key={item.tournament.id} className="flex min-w-0">
                  <TournamentCard item={item} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="game-hubs-heading"
          className="mt-16 border-t border-line pt-10"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="game-hubs-heading"
              className="font-display text-xl font-semibold text-chalk"
            >
              Game hubs
            </h2>
            <p className="text-sm text-pewter">
              Tier benchmarks, lead-time windows, and every event per title.
            </p>
          </div>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {GAME_LIST.map((entry) => (
              <li key={entry.slug} className="flex min-w-0">
                <Link
                  href={`/games/${entry.slug}`}
                  style={{ "--hub-accent": entry.accent } as CSSProperties}
                  className="group flex min-w-0 flex-1 flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-(--hub-accent)"
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: entry.accent }}
                    />
                    <span className="font-mono text-xs font-semibold tracking-wide text-pewter uppercase group-hover:text-chalk">
                      {entry.shortName}
                    </span>
                  </span>
                  <span className="mt-2.5 font-display text-base leading-snug font-semibold text-chalk">
                    {entry.name}
                  </span>
                  <span className="mt-1 text-xs text-meta">
                    {entry.genre} ·{" "}
                    {formatEventCount(gameCounts[entry.slug] ?? 0)}
                  </span>
                  <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-medium text-amber">
                    Open hub
                    <ExternalLink className="size-3" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
