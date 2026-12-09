"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  LayoutGrid,
  List,
  Search,
  SearchX,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatUsd } from "@/components/players/player-profile-format";
import { GamePill } from "@/components/ui/game-pill";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { Select, type SelectOption } from "@/components/ui/select";
import type { MapRecord } from "@/db/maps-repository";
import { GAME_LIST, GAMES } from "@/lib/games";
import type { GameSlug } from "@/lib/types";

const CONTAINER = "mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8";

const ALL_GAMES = "all" as const;
const ALL_TYPES = "all" as const;

type GameFilter = GameSlug | typeof ALL_GAMES;
type TypeFilter = "standard" | "custom" | typeof ALL_TYPES;
type DirectoryView = "cards" | "table";
type SortKey = "tournaments" | "active" | "prize" | "name" | "game";

const SORT_OPTIONS: ReadonlyArray<SelectOption<SortKey>> = [
  { value: "tournaments", label: "Most tournaments" },
  { value: "active", label: "Active events" },
  { value: "prize", label: "Combined prize pools" },
  { value: "name", label: "Name A–Z" },
  { value: "game", label: "Game" },
];

const SORT_DIRECTION: Record<SortKey, "asc" | "desc"> = {
  tournaments: "desc",
  active: "desc",
  prize: "desc",
  name: "asc",
  game: "asc",
};

interface ViewOption {
  view: DirectoryView;
  label: string;
  icon: typeof LayoutGrid;
}

const VIEW_OPTIONS: ViewOption[] = [
  { view: "cards", label: "Cards", icon: LayoutGrid },
  { view: "table", label: "Table", icon: List },
];

const CATEGORY_PILL =
  "inline-flex items-center rounded-md border border-line bg-ground px-2 py-0.5 text-xs text-pewter";
const MODE_PILL =
  "inline-flex items-center rounded-md border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide text-pewter";

export interface MapDirectoryProps {
  maps: MapRecord[];
  initialGame?: GameSlug;
  initialQuery?: string;
}

function compareNames(a: MapRecord, b: MapRecord): number {
  return a.name.localeCompare(b.name);
}

const SORTERS: Record<SortKey, (a: MapRecord, b: MapRecord) => number> = {
  tournaments: (a, b) =>
    b.tournamentCount - a.tournamentCount || compareNames(a, b),
  active: (a, b) =>
    b.activeTournamentCount - a.activeTournamentCount || compareNames(a, b),
  prize: (a, b) =>
    b.totalPrizePoolUsd - a.totalPrizePoolUsd || compareNames(a, b),
  name: compareNames,
  game: (a, b) =>
    GAMES[a.game].shortName.localeCompare(GAMES[b.game].shortName) ||
    compareNames(a, b),
};

function matchesQuery(map: MapRecord, query: string): boolean {
  const game = GAMES[map.game];
  const haystack = [
    map.name,
    map.slug,
    map.category,
    ...map.modes,
    map.game,
    game.name,
    game.shortName,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

interface FilterButtonProps {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  accent?: string;
}

function FilterButton({ selected, onClick, children, accent }: FilterButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        selected
          ? "border-amber bg-amber/15 text-chalk"
          : "border-line text-pewter hover:border-pewter hover:text-chalk"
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

function Count({ value, selected }: { value: number; selected: boolean }) {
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

function ViewSwitcher({
  view,
  onChange,
}: {
  view: DirectoryView;
  onChange: (view: DirectoryView) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Map view"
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

function CustomBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber/40 bg-amber/10 px-2 py-px text-[10px] font-semibold text-amber">
      <Sparkles className="size-3" aria-hidden="true" />
      Custom
    </span>
  );
}

function MapCard({ map }: { map: MapRecord }) {
  const href = `/maps/${map.slug}`;

  return (
    <article className="group relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-line bg-surface p-5 transition-colors hover:border-pewter/60">
      <div className="relative -mx-5 -mt-5 mb-4 overflow-hidden border-b border-line transition-colors group-hover:border-amber/40">
        <MapThumbnail
          slug={map.slug}
          name={map.name}
          game={map.game}
          custom={map.custom}
          variant="card"
          className="rounded-none border-0 transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none"
        />
      </div>
      <div className="min-w-0">
        <h3 className="flex flex-wrap items-center gap-2 font-display text-lg leading-snug font-semibold text-chalk">
          <Link
            href={href}
            className="min-w-0 transition-colors after:absolute after:inset-0 hover:text-amber"
          >
            {map.name}
          </Link>
          {map.custom ? <CustomBadge /> : null}
        </h3>
        <div className="mt-2">
          <GamePill game={map.game} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <span className={CATEGORY_PILL}>{map.category}</span>
        {map.modes.map((mode) => (
          <span key={mode} className={MODE_PILL}>
            {mode}
          </span>
        ))}
      </div>

      <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-pewter">
        {map.description}
      </p>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="font-mono text-xs tabular-nums text-meta">
          <span className="text-chalk">{map.activeTournamentCount}</span> active ·{" "}
          {map.tournamentCount} {map.tournamentCount === 1 ? "event" : "events"}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber">
          View map
          <ArrowRight
            className="size-3.5 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </article>
  );
}

const HEADER_CLASS =
  "border-b border-line bg-ground/60 px-3 py-2.5 font-mono text-[11px] font-semibold tracking-wider text-meta uppercase whitespace-nowrap sm:px-4";

interface SortHeaderProps {
  label: string;
  sortKey: SortKey;
  sort: SortKey;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
}: SortHeaderProps) {
  const active = sort === sortKey;
  const direction = SORT_DIRECTION[sortKey];
  const SortIcon = !active ? ArrowUpDown : direction === "desc" ? ArrowDown : ArrowUp;

  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "desc" ? "descending" : "ascending") : "none"}
      className={`${HEADER_CLASS} ${align === "right" ? "text-right" : ""}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 rounded-sm tracking-wider uppercase transition-colors hover:text-chalk ${
          active ? "text-chalk" : ""
        }`}
      >
        {label}
        <SortIcon
          aria-hidden="true"
          className={`size-3 ${active ? "text-amber" : "opacity-70"}`}
        />
      </button>
    </th>
  );
}

function MapTable({
  maps,
  sort,
  onSort,
}: {
  maps: MapRecord[];
  sort: SortKey;
  onSort: (key: SortKey) => void;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[56rem] border-collapse text-left">
        <caption className="sr-only">Maps table</caption>
        <thead>
          <tr>
            <SortHeader label="Map" sortKey="name" sort={sort} onSort={onSort} />
            <SortHeader label="Game" sortKey="game" sort={sort} onSort={onSort} />
            <th scope="col" className={HEADER_CLASS}>
              Category / Modes
            </th>
            <th scope="col" className={HEADER_CLASS}>
              Type
            </th>
            <SortHeader
              label="Tournaments"
              sortKey="tournaments"
              sort={sort}
              onSort={onSort}
              align="right"
            />
            <SortHeader
              label="Combined Prize Pools"
              sortKey="prize"
              sort={sort}
              onSort={onSort}
              align="right"
            />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {maps.map((map) => (
            <tr key={map.slug} className="transition-colors hover:bg-elevated/55">
              <td className="px-3 py-3 align-middle sm:px-4">
                <div className="flex items-center gap-3">
                  <MapThumbnail
                    slug={map.slug}
                    name={map.name}
                    game={map.game}
                    custom={map.custom}
                    variant="thumb"
                  />
                  <div className="min-w-0">
                    <Link
                      href={`/maps/${map.slug}`}
                      className="font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                    >
                      {map.name}
                    </Link>
                    <p className="mt-0.5 line-clamp-1 max-w-[20rem] text-xs text-meta">
                      {map.description}
                    </p>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3 align-middle sm:px-4">
                <GamePill game={map.game} />
              </td>
              <td className="px-3 py-3 align-middle sm:px-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={CATEGORY_PILL}>{map.category}</span>
                  {map.modes.map((mode) => (
                    <span key={mode} className={MODE_PILL}>
                      {mode}
                    </span>
                  ))}
                </div>
              </td>
              <td className="px-3 py-3 align-middle sm:px-4">
                {map.custom ? (
                  <CustomBadge />
                ) : (
                  <span className="font-mono text-[11px] tracking-wide text-meta uppercase">
                    Standard
                  </span>
                )}
              </td>
              <td className="px-3 py-3 text-right align-middle font-mono text-sm tabular-nums sm:px-4">
                <span className="text-chalk">{map.tournamentCount}</span>
                {map.activeTournamentCount > 0 ? (
                  <span className="text-meta"> · {map.activeTournamentCount} active</span>
                ) : null}
              </td>
              <td className="px-3 py-3 text-right align-middle font-mono text-sm tabular-nums text-pewter sm:px-4">
                {map.totalPrizePoolUsd > 0 ? formatUsd(map.totalPrizePoolUsd) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Metric({
  label,
  value,
  className = "",
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className={`flex flex-col justify-between py-5 md:py-6 ${className}`}>
      <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
        {label}
      </dt>
      <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
        {value}
      </dd>
    </div>
  );
}

export function MapDirectory({ maps, initialGame, initialQuery }: MapDirectoryProps) {
  const [game, setGame] = useState<GameFilter>(initialGame ?? ALL_GAMES);
  const [type, setType] = useState<TypeFilter>(ALL_TYPES);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [sort, setSort] = useState<SortKey>("tournaments");
  const [view, setView] = useState<DirectoryView>("cards");
  const [lastInitial, setLastInitial] = useState({ game: initialGame, query: initialQuery });

  if (initialGame !== lastInitial.game || initialQuery !== lastInitial.query) {
    setLastInitial({ game: initialGame, query: initialQuery });
    setGame(initialGame ?? ALL_GAMES);
    setQuery(initialQuery ?? "");
  }

  useEffect(() => {
    const url = new URL(window.location.href);
    const sync = (key: string, value: string | null) => {
      if (value === null || value === "") {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, value);
      }
    };
    sync("game", game === ALL_GAMES ? null : game);
    sync("q", query.trim() === "" ? null : query.trim());
    window.history.replaceState(null, "", url);
  }, [game, query]);

  const metrics = useMemo(() => {
    const games = new Set<GameSlug>();
    let custom = 0;
    let appearances = 0;
    for (const map of maps) {
      games.add(map.game);
      if (map.custom) custom += 1;
      appearances += map.tournamentCount;
    }
    return { maps: maps.length, games: games.size, custom, appearances };
  }, [maps]);

  const gameCounts = useMemo(() => {
    const counts: Partial<Record<GameSlug, number>> = {};
    for (const map of maps) {
      counts[map.game] = (counts[map.game] ?? 0) + 1;
    }
    return counts;
  }, [maps]);

  const inGame = useMemo(
    () =>
      game === ALL_GAMES
        ? maps
        : maps.filter((map) => map.game === game),
    [maps, game]
  );

  const typeCounts = useMemo(() => {
    let custom = 0;
    for (const map of inGame) {
      if (map.custom) custom += 1;
    }
    return { custom, standard: inGame.length - custom };
  }, [inGame]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const compare = SORTERS[sort];
    return inGame
      .filter((map) => {
        if (type === "custom" && !map.custom) return false;
        if (type === "standard" && map.custom) return false;
        return q === "" || matchesQuery(map, q);
      })
      .sort(compare);
  }, [inGame, type, query, sort]);

  const hasFilters = game !== ALL_GAMES || type !== ALL_TYPES || query !== "";

  function clearFilters() {
    setGame(ALL_GAMES);
    setType(ALL_TYPES);
    setQuery("");
  }

  return (
    <div className="pb-20">
      <section className="border-b border-line bg-surface">
        <div className={`${CONTAINER} pt-12 pb-10 lg:pt-16 lg:pb-12`}>
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-amber uppercase">
            Map directory
          </p>
          <h1 className="mt-4 max-w-4xl font-display text-4xl leading-[1.08] font-semibold tracking-tight text-chalk sm:text-5xl lg:text-6xl">
            Every map.{" "}
            <span className="text-pewter">Every map pool.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-pewter">
            Search competitive maps by name, category, mode, or game and see
            which tournaments feature each one. Every map page has a public JSON
            and Markdown endpoint.
          </p>
        </div>
      </section>

      <section
        aria-label="Directory metrics"
        className="border-b border-line bg-ground"
      >
        <dl className={`${CONTAINER} grid grid-cols-2 md:grid-cols-4`}>
          <Metric
            label="Maps"
            value={metrics.maps}
            className="border-b border-line pr-5 md:border-b-0 md:pr-8"
          />
          <Metric
            label="Games"
            value={metrics.games}
            className="border-b border-l border-line pl-5 md:border-b-0 md:px-8"
          />
          <Metric
            label="Custom Maps"
            value={metrics.custom}
            className="pr-5 md:border-l md:border-line md:px-8"
          />
          <Metric
            label="Tournament Appearances"
            value={metrics.appearances}
            className="border-l border-line pl-5 md:pl-8"
          />
        </dl>
      </section>

      <div className={CONTAINER}>
        <section
          aria-labelledby="filters-heading"
          className="mt-8 rounded-card border border-line bg-surface p-4 sm:p-5"
        >
          <h2 id="filters-heading" className="sr-only">
            Filter maps
          </h2>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-meta" />
              <label htmlFor="map-search" className="sr-only">
                Search maps by name, category, mode, or game
              </label>
              <input
                id="map-search"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search map, category, mode, or game…"
                autoComplete="off"
                className="w-full rounded-md border border-line bg-ground py-2.5 pr-9 pl-9 text-sm text-chalk placeholder:text-meta focus:border-amber"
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
              className="font-mono text-sm tabular-nums text-pewter sm:shrink-0"
            >
              {filtered.length} of {maps.length} maps
            </p>
          </div>

          <div className="mt-4 space-y-3 border-t border-line pt-4">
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
                  All Games{" "}
                  <Count value={maps.length} selected={game === ALL_GAMES} />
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

            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              <div className="flex items-center gap-3">
                <span
                  id="filter-type"
                  className="w-14 shrink-0 font-mono text-[11px] tracking-wider text-meta uppercase"
                >
                  Type
                </span>
                <div
                  role="group"
                  aria-labelledby="filter-type"
                  className="flex flex-wrap items-center gap-2"
                >
                  <FilterButton
                    selected={type === ALL_TYPES}
                    onClick={() => setType(ALL_TYPES)}
                  >
                    All{" "}
                    <Count value={inGame.length} selected={type === ALL_TYPES} />
                  </FilterButton>
                  <FilterButton
                    selected={type === "standard"}
                    onClick={() => setType("standard")}
                  >
                    Standard{" "}
                    <Count
                      value={typeCounts.standard}
                      selected={type === "standard"}
                    />
                  </FilterButton>
                  <FilterButton
                    selected={type === "custom"}
                    onClick={() => setType("custom")}
                  >
                    Custom{" "}
                    <Count
                      value={typeCounts.custom}
                      selected={type === "custom"}
                    />
                  </FilterButton>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  id="sort-maps"
                  className="w-14 shrink-0 font-mono text-[11px] tracking-wider text-meta uppercase"
                >
                  Sort
                </span>
                <Select<SortKey>
                  ariaLabelledBy="sort-maps"
                  value={sort}
                  options={SORT_OPTIONS}
                  onChange={setSort}
                  triggerClassName="sm:w-64"
                />
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="maps-heading" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <h2
                id="maps-heading"
                className="font-display text-xl font-semibold text-chalk"
              >
                Maps
              </h2>
              <p className="font-mono text-xs text-meta tabular-nums">
                {filtered.length} shown
              </p>
            </div>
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
              <ViewSwitcher view={view} onChange={setView} />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-16 text-center">
              <SearchX className="size-8 text-meta" aria-hidden="true" />
              <p className="mt-4 font-display text-lg font-semibold text-chalk">
                No maps match these filters
              </p>
              <p className="mt-1 max-w-md text-sm text-pewter">
                Try a different game or map type, or clear the search to see
                every map on OpenBracket.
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
            <MapTable maps={filtered} sort={sort} onSort={setSort} />
          ) : (
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((map) => (
                <li key={map.slug} className="flex min-w-0">
                  <MapCard map={map} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
