"use client";

import { Register, useDeadlines } from "@/components/tournament/entry-link";
import {
  BadgeCheck,
  CalendarPlus,
  Code,
  ExternalLink,
  LayoutGrid,
  List,
  MapPin,
  ArrowRight,
  ChevronRight,
  SearchX,
  Upload,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useState } from "react";
import { GamePill } from "@/components/ui/game-pill";
import { TierBadge } from "@/components/ui/tier-badge";
import { TournamentCrest } from "@/components/ui/tournament-crest";
import { VisibilityExplainer } from "@/components/ui/visibility-explainer";
import { GAME_LIST, GAMES, isGameSlug } from "@/lib/games";
import { ScoreCover, usePreferences } from "@/components/aoe2/follow-controls";
import { HUB, day } from "@/lib/aoe2/calendar";
import { Choice, Filters, SearchBox, useFilters } from "@/components/aoe2/directory";
import { FeaturedGame, type GameStats } from "./featured-game";
import { RelatedEvents } from "./related-events";
import { safeMediaUrl, sanitizeLogoSvg } from "@/lib/svg";
import type { GameSlug, Tier, TournamentStatus } from "@/lib/types";
import { TournamentTable } from "./tournament-table";
import {
  type ExplorerItem,
  type ListedTournament,
  type ExplorerView,
  formatDateRange,
  formatLocationLabel,
  formatUsd,
  STATUS_LABELS,
  STATUS_STYLES,
  VIEW_STORAGE_KEY,
} from "./tournament-format";

const CONTAINER = "site-width";

const ALL_GAMES = "all" as const;
const ALL_TIERS = "all" as const;
const ALL_STATUSES = "all" as const;

type GameFilter = GameSlug | typeof ALL_GAMES;
type TierFilter = Tier | typeof ALL_TIERS;
type StatusFilter = TournamentStatus | typeof ALL_STATUSES;

const TIER_FILTERS: Tier[] = ["S", "A", "B", "C", "Community"];
const STATUS_FILTERS: TournamentStatus[] = ["live", "upcoming", "completed", "cancelled"];
const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};
const DEFAULT_VIEW: ExplorerView = "table";

export interface TournamentExplorerProps {
  items: ExplorerItem[];
  today: string;
  feature: GameStats;
}

interface ViewOption {
  view: ExplorerView;
  label: string;
  icon: typeof LayoutGrid;
}

const VIEW_OPTIONS: ViewOption[] = [
  { view: "table", label: "Table", icon: List },
  { view: "cards", label: "Cards", icon: LayoutGrid },
];

function readStoredView(): ExplorerView | null {
  try {
    const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return stored === "table" || stored === "cards" ? stored : null;
  } catch {
    return null;
  }
}

function ViewSwitcher({ view, onChange }: { view: ExplorerView; onChange: (view: ExplorerView) => void }) {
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
              active ? "bg-elevated text-chalk shadow-sm ring-1 ring-amber/40" : "text-pewter hover:text-chalk"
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

function compareItems(a: ExplorerItem, b: ExplorerItem): number {
  const rank = STATUS_RANK[a.tournament.status] - STATUS_RANK[b.tournament.status];
  if (rank !== 0) {
    return rank;
  }
  const delta = a.tournament.startDate.localeCompare(b.tournament.startDate);
  return a.tournament.status === "upcoming" ? delta : -delta;
}

function matchesQuery(tournament: ListedTournament, query: string): boolean {
  const haystack = [
    tournament.name,
    tournament.shortName ?? "",
    tournament.summary,
    tournament.location,
    tournament.slug,
    ...tournament.organizers,
    ...tournament.names,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function StatusChip({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide uppercase ${STATUS_STYLES[status]}`}
    >
      {status === "live" ? <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald" /> : null}
      {STATUS_LABELS[status]}
    </span>
  );
}

function Logo({ tournament }: { tournament: ListedTournament }) {
  const logoUrl = safeMediaUrl(tournament.logoUrl);
  const svg = sanitizeLogoSvg(tournament.logoSvg);

  if (logoUrl) {
    return (
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-elevated p-1.5">
        <img src={logoUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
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
  const matcherinoUrl = tournament.matcherinoUrl;
  const locationLabel = formatLocationLabel(tournament.location, tournament.isLan);
  const showOnlineTag = !tournament.isLan && !/^online\b/i.test(locationLabel);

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
        <Register t={tournament} />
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
        <a href={`/tournaments/${tournament.slug}`} className="transition-colors hover:text-amber">
          {tournament.name}
        </a>
      </h3>
      {tournament.game === "aoe2" && (tournament.status === "completed" || tournament.status === "live") ? (
        <ScoreCover label="tournament summary">
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-pewter">{tournament.summary}</p>
        </ScoreCover>
      ) : (
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-pewter">{tournament.summary}</p>
      )}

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
              <span className="shrink-0 font-mono text-[11px] tracking-wide text-meta uppercase">Online</span>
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
          <dd className="text-right text-pewter">{tournament.organizers.join(", ")}</dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <a
          href={`/tournaments/${tournament.slug}`}
          className="inline-flex items-center gap-1.5 rounded-md bg-amber px-3.5 py-1.5 text-xs font-semibold text-ground transition-colors hover:bg-amber/85"
        >
          {tournament.hasBracket ? "View Bracket" : "View Event"}
        </a>
        <div className="flex items-center gap-2">
          <a
            href={`/embed/${tournament.slug}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk"
          >
            <Code className="size-3.5" />
            Embed
          </a>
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

function Spotlights({ items, today }: { items: ExplorerItem[]; today: string }) {
  const spotlight = items
    .filter(
      ({ tournament: t, visibility }) =>
        visibility.visibleOnHomepage &&
        t.status !== "cancelled" &&
        (t.status !== "live" || (t.startDate <= today && t.endDate >= today)) &&
        (t.status !== "upcoming" || t.endDate >= today),
    )
    .sort(compareItems);
  const live = spotlight.filter((item) => item.tournament.status === "live");
  const { data: preferences } = usePreferences();
  const heading = live.length ? "In progress" : "On the calendar";
  const shown = (live.length ? live : spotlight).slice(0, 3);
  return (
    <section className="min-w-0" aria-label="Featured tournaments">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <h2 className="section-title flex items-center gap-2.5">{heading}</h2>
        <a href="/api/v1/calendar.ics" className="more-link">
          <CalendarPlus size={16} aria-hidden /> Calendar
        </a>
      </div>
      {shown.length === 0 && (
        <div className="mt-4 leading-relaxed text-pewter">
          <p>Find past results or add an event to the calendar.</p>
          <a className="more-link mt-2" href="/studio">
            Create a tournament <ArrowRight size={14} />
          </a>
        </div>
      )}
      {shown.map(({ tournament: t, pairing: preview }) => {
        const hidden = t.game === "aoe2" && preferences?.hideScores;
        const pairing = hidden ? undefined : preview;
        const fragment =
          pairing?.kind === "Live" && (t.game !== "aoe2" || preferences)
            ? "#results/" + encodeURIComponent(pairing.id)
            : "";
        return (
          <a
            key={t.id}
            href={"/tournaments/" + t.slug + fragment}
            className="row-link flex min-h-[76px] items-center gap-3 py-3 last:border-none"
          >
            <Logo tournament={t} />
            <div className="min-w-0 flex-1">
              <p className="row-title truncate text-[15px]">{t.name}</p>
              <p className="mt-0.5 truncate text-[13px] text-pewter">
                <span className="font-medium" style={{ color: GAMES[t.game].accent }}>
                  {GAMES[t.game].shortName}
                </span>
                {" · "}
                {pairing ? (
                  <span className={t.game === "aoe2" && !preferences ? "ob-score-pending" : undefined}>
                    <span className={pairing.kind === "Live" ? "font-semibold text-[#ff8585]" : ""}>
                      {pairing.kind} ·{" "}
                    </span>
                    {pairing.left}
                    <span className="font-medium text-chalk">
                      {pairing.kind === "Next" || pairing.kind === "Draw"
                        ? " vs "
                        : " " + (pairing.a ?? "–") + " : " + (pairing.b ?? "–") + " "}
                    </span>
                    {pairing.right}
                  </span>
                ) : (
                  formatDateRange(t.startDate, t.endDate)
                )}
              </p>
            </div>
            <ChevronRight className="shrink-0 text-meta" size={17} aria-hidden />
          </a>
        );
      })}
      {live.length > shown.length && (
        <a className="more-link" href="/?status=live#directory">
          All {live.length} events in progress <ArrowRight size={14} />
        </a>
      )}
      {shown.length > 0 && shown.length < 3 && (
        <p className="mt-2 text-sm text-pewter">Updated calendar for {day(today)}</p>
      )}
    </section>
  );
}

export function TournamentExplorer({ items, today, feature }: TournamentExplorerProps) {
  const { values, change } = useFilters({ game: "", tier: "", status: "", q: "", view: "" });
  const game: GameFilter = isGameSlug(values.game) ? values.game : ALL_GAMES;
  const tier: TierFilter = TIER_FILTERS.find((t) => t === values.tier) ?? ALL_TIERS;
  const now = useDeadlines(items.map((item) => item.tournament.registrationDeadline));
  const signup = values.status === "signup";
  const status: StatusFilter = STATUS_FILTERS.find((t) => t === values.status) ?? ALL_STATUSES;
  const query = values.q;
  const [storedView, setStoredView] = useState<ExplorerView>(DEFAULT_VIEW);
  const view = values.view === "cards" || values.view === "table" ? values.view : storedView;

  useEffect(() => {
    const stored = readStoredView();
    if (stored) setStoredView(stored);
  }, []);

  function selectView(next: ExplorerView) {
    setStoredView(next);
    change({ view: next === "cards" ? next : "" });
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // The URL still restores the chosen layout when storage is disabled.
    }
  }

  const gameCounts = useMemo(() => {
    const counts: Partial<Record<GameSlug, number>> = {};
    for (const item of items) {
      counts[item.tournament.game] = (counts[item.tournament.game] ?? 0) + 1;
    }
    return counts;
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
        if (signup && !(Date.parse(item.tournament.registrationDeadline || "") > now)) return false;
        if (status !== ALL_STATUSES && item.tournament.status !== status) {
          return false;
        }
        return q === "" || matchesQuery(item.tournament, q);
      })
      .sort(compareItems);
  }, [items, game, tier, status, query, signup, now]);

  const hasFilters = signup || game !== ALL_GAMES || tier !== ALL_TIERS || status !== ALL_STATUSES || !!query;
  function clearFilters() {
    change({ game: "", tier: "", status: "", q: "" });
  }
  const aoeQuery =
    !signup && (game === ALL_GAMES || game === "aoe2") && tier === ALL_TIERS && status === ALL_STATUSES;
  return (
    <div className={CONTAINER + " discovery pb-16"}>
      <div className="grid gap-6 pt-5 sm:pt-7 lg:grid-cols-[minmax(0,1.8fr)_minmax(340px,1fr)] lg:gap-8">
        <FeaturedGame stats={feature} />
        <Spotlights items={items} today={today} />
      </div>
      <section
        id="directory"
        aria-labelledby="tournaments-heading"
        className="mt-8 border-t border-line pt-6 sm:mt-9"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1
            id="tournaments-heading"
            className="font-display text-[clamp(1.7rem,2.4vw,2.2rem)] font-bold tracking-[-.045em]"
          >
            Tournament brackets
          </h1>
          <div className="flex flex-wrap items-center gap-4">
            <a className="quiet-link" href="/import">
              <Upload size={15} aria-hidden />
              Import
            </a>
            <ViewSwitcher view={view} onChange={selectView} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <SearchBox
            value={query}
            onChange={(q) => change({ q })}
            label="Search tournaments, organizers or players"
            placeholder="Event or player"
          />
          <Filters count={[values.game, values.tier, values.status].filter(Boolean).length}>
            <Choice
              label="Game"
              value={values.game}
              onChange={(game) => change({ game })}
              options={[["", "All games"], ...GAME_LIST.map((g) => [g.slug, g.shortName] as [string, string])]}
            />
            <Choice
              label="Tier"
              value={values.tier}
              onChange={(tier) => change({ tier })}
              options={[
                ["", "All tiers"],
                ...TIER_FILTERS.map((t) => [t, t === "Community" ? t : t + " tier"] as [string, string]),
              ]}
            />
            <Choice
              label="Event status"
              value={values.status}
              onChange={(status) => change({ status })}
              options={[
                ["", "All dates"],
                ["signup", "Registration open"],
                ...STATUS_FILTERS.map((t) => [t, STATUS_LABELS[t]] as [string, string]),
              ]}
            />
          </Filters>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-pewter">
          <div className="flex items-center gap-3">
            <span aria-live="polite">
              {filtered.length} {filtered.length === 1 ? "event" : "events"} on OpenBracket
            </span>
            {hasFilters && (
              <button className="more-link" type="button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
          {(game === ALL_GAMES || game === "aoe2") && (
            <a
              className="more-link"
              href={HUB + "/tournaments" + (query ? "?q=" + encodeURIComponent(query) : "")}
            >
              Full AoE2 calendar <ArrowRight size={15} aria-hidden />
            </a>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="mt-5 flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-16 text-center">
            <SearchX className="size-8 text-meta" />
            <p className="mt-4 font-display text-lg font-semibold text-chalk">
              No brackets match these filters
            </p>
            <p className="mt-1 max-w-md text-sm text-pewter">
              Try a different game, tier, or status, or clear the search to see all organizer pages.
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

      {aoeQuery && !!query.trim() && <RelatedEvents query={query} items={items} />}
      <section aria-labelledby="game-hubs-heading" className="mt-16 border-t border-line pt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="game-hubs-heading" className="font-display text-xl font-semibold text-chalk">
            Game hubs
          </h2>
          <p className="text-sm text-pewter">Schedules, results and tournament rules for each game.</p>
        </div>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {GAME_LIST.map((entry) => (
            <li key={entry.slug} className="flex min-w-0">
              <a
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
                  {formatEventCount(entry.slug === "aoe2" ? feature.events : (gameCounts[entry.slug] ?? 0))}
                </span>
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-medium text-amber">
                  Open hub
                  <ExternalLink className="size-3" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
