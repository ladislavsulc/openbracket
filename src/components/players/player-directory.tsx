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
  Trophy,
  Users,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { GamePill } from "@/components/ui/game-pill";
import { Select, type SelectOption } from "@/components/ui/select";
import { getCountryName } from "@/lib/countries";
import { GAME_LIST, GAMES } from "@/lib/games";
import type { GameSlug, PlayerRecord } from "@/lib/types";

const CONTAINER = "mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8";

const ALL_GAMES = "all" as const;
const ALL_REGIONS = "all" as const;
const ALL_COUNTRIES = "all" as const;

type GameFilter = GameSlug | typeof ALL_GAMES;
type DirectoryView = "cards" | "table";
type SortKey = "active" | "name" | "achievements" | "country";

const SORT_OPTIONS: ReadonlyArray<SelectOption<SortKey>> = [
  { value: "active", label: "Active tournaments" },
  { value: "name", label: "Name A–Z" },
  { value: "achievements", label: "Achievements" },
  { value: "country", label: "Country" },
];

const SORT_DIRECTION: Record<SortKey, "asc" | "desc"> = {
  active: "desc",
  name: "asc",
  achievements: "desc",
  country: "asc",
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

export interface DirectoryPlayer {
  player: PlayerRecord;
  activeTournamentCount: number;
  tournamentCount: number;
}

interface PlayerDirectoryProps {
  players: DirectoryPlayer[];
  initialGame?: GameSlug;
  initialRegion?: string;
  initialCountry?: string;
  initialQuery?: string;
}

function initialsOf(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9]/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  if (words.length === 1) {
    return (words[0] ?? "").slice(0, 2).toUpperCase();
  }
  return `${(words[0] ?? "")[0]}${(words[1] ?? "")[0]}`.toUpperCase();
}

function compareNames(a: DirectoryPlayer, b: DirectoryPlayer): number {
  return a.player.name.localeCompare(b.player.name);
}

const SORTERS: Record<SortKey, (a: DirectoryPlayer, b: DirectoryPlayer) => number> = {
  active: (a, b) => b.activeTournamentCount - a.activeTournamentCount || compareNames(a, b),
  name: compareNames,
  achievements: (a, b) =>
    b.player.achievements.length - a.player.achievements.length || compareNames(a, b),
  country: (a, b) =>
    a.player.countryName.localeCompare(b.player.countryName) || compareNames(a, b),
};

function matchesQuery(player: PlayerRecord, query: string): boolean {
  const haystack = [
    player.name,
    player.fullName ?? "",
    player.team ?? "",
    player.country,
    player.countryName,
    player.slug,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function localAvatarUrl(url: string | undefined): string | null {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

function remoteAvatarUrl(url: string | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

function Avatar({
  player,
  size,
}: {
  player: PlayerRecord;
  size: "md" | "sm";
}) {
  const config = GAMES[player.game];
  const local = localAvatarUrl(player.avatarUrl);
  const remote = remoteAvatarUrl(player.avatarUrl);
  const frame =
    size === "md"
      ? "size-14 rounded-lg object-cover object-[50%_18%]"
      : "size-8 rounded-md object-cover object-[50%_18%]";
  if (local) {
    return (
      <Image
        src={local}
        alt=""
        width={size === "md" ? 56 : 32}
        height={size === "md" ? 56 : 32}
        className={frame}
      />
    );
  }
  if (remote) {
    return <img src={remote} alt="" referrerPolicy="no-referrer" className={frame} />;
  }
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center font-display font-bold tracking-tight ${
        size === "md" ? "size-14 rounded-lg text-lg" : "size-8 rounded-md text-xs"
      }`}
      style={{ backgroundColor: config.accentSoft, color: config.accent }}
    >
      {initialsOf(player.name)}
    </div>
  );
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
      aria-label="Player view"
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

function PlayerCard({ entry }: { entry: DirectoryPlayer }) {
  const { player, activeTournamentCount, tournamentCount } = entry;
  const config = GAMES[player.game];
  const profileHref = `/players/${player.slug}`;
  const topAchievement = player.achievements[0];
  const moreAchievements = Math.max(0, player.achievements.length - 1);

  return (
    <article className="group relative flex min-w-0 flex-1 flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-pewter/50">
      <div className="flex items-start gap-4">
        <div
          className="shrink-0 rounded-xl border-2 bg-elevated p-0.5"
          style={{ borderColor: config.accent }}
        >
          <Avatar player={player} size="md" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-display text-lg leading-snug font-semibold text-chalk">
            <CountryFlag
              code={player.country}
              size="sm"
              title={player.countryName}
            />
            <Link
              href={profileHref}
              className="min-w-0 truncate transition-colors after:absolute after:inset-0 hover:text-amber"
            >
              {player.name}
            </Link>
          </h3>
          {player.fullName && player.fullName !== player.name ? (
            <p className="mt-0.5 truncate text-sm text-pewter">{player.fullName}</p>
          ) : null}
        </div>

        <GamePill game={player.game} />
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-meta">Country</dt>
          <dd className="truncate text-right">
            <span className="font-mono font-semibold tracking-wide text-chalk">
              {player.country}
            </span>
            <span className="text-pewter"> · {player.countryName}</span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="shrink-0 text-meta">Team</dt>
          <dd>
            {player.team ? (
              <span className="inline-flex max-w-full items-center truncate rounded-md border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide text-pewter uppercase">
                {player.team}
              </span>
            ) : (
              <span className="font-mono text-[11px] tracking-wide text-meta uppercase">
                Free agent
              </span>
            )}
          </dd>
        </div>
        {player.role ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 text-meta">Role</dt>
            <dd className="truncate text-right text-pewter">{player.role}</dd>
          </div>
        ) : null}
      </dl>

      <p className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-elevated px-3 py-2.5 text-sm text-pewter">
        <Trophy className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
        <span className="line-clamp-1 min-w-0 flex-1">
          {topAchievement ?? "No recorded titles yet"}
        </span>
        {moreAchievements > 0 ? (
          <span className="shrink-0 font-mono text-xs tabular-nums text-meta">
            +{moreAchievements}
          </span>
        ) : null}
      </p>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="font-mono text-xs tabular-nums text-meta">
          <span className="text-chalk">{activeTournamentCount}</span> active ·{" "}
          {tournamentCount} {tournamentCount === 1 ? "entry" : "entries"}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber">
          View profile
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
  className?: string;
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
  className = "",
}: SortHeaderProps) {
  const active = sort === sortKey;
  const direction = SORT_DIRECTION[sortKey];
  const SortIcon = !active ? ArrowUpDown : direction === "desc" ? ArrowDown : ArrowUp;

  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "desc" ? "descending" : "ascending") : "none"}
      className={`${HEADER_CLASS} ${align === "right" ? "text-right" : ""} ${className}`}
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

function PlayerTable({
  entries,
  sort,
  onSort,
}: {
  entries: DirectoryPlayer[];
  sort: SortKey;
  onSort: (key: SortKey) => void;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Players table</caption>
        <thead>
          <tr>
            <SortHeader label="Player" sortKey="name" sort={sort} onSort={onSort} />
            <SortHeader
              label="Country"
              sortKey="country"
              sort={sort}
              onSort={onSort}
              className="hidden sm:table-cell"
            />
            <th scope="col" className={HEADER_CLASS}>
              Game
            </th>
            <th scope="col" className={`${HEADER_CLASS} hidden lg:table-cell`}>
              Team
            </th>
            <SortHeader
              label="Top achievement"
              sortKey="achievements"
              sort={sort}
              onSort={onSort}
              className="hidden md:table-cell"
            />
            <SortHeader
              label="Active"
              sortKey="active"
              sort={sort}
              onSort={onSort}
              align="right"
              className="hidden sm:table-cell"
            />
            <th scope="col" className={`${HEADER_CLASS} text-right`}>
              Entries
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {entries.map((entry) => {
            const { player } = entry;
            const profileHref = `/players/${player.slug}`;
            const topAchievement = player.achievements[0];
            return (
              <tr
                key={player.slug}
                className="transition-colors hover:bg-elevated/55"
              >
                <td className="px-3 py-3 align-middle sm:px-4">
                  <div className="flex items-center gap-3">
                    <Link
                      href={profileHref}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="shrink-0 rounded-md border border-line bg-elevated"
                    >
                      <Avatar player={player} size="sm" />
                    </Link>
                    <div className="min-w-0">
                      <Link
                        href={profileHref}
                        className="font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                      >
                        {player.name}
                      </Link>
                      {player.fullName && player.fullName !== player.name ? (
                        <p className="mt-0.5 truncate text-xs text-pewter">
                          {player.fullName}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="hidden px-3 py-3 align-middle sm:table-cell sm:px-4">
                  <span className="inline-flex items-center gap-2 text-sm text-chalk">
                    <CountryFlag
                      code={player.country}
                      size="sm"
                      title={player.countryName}
                    />
                    <span className="whitespace-nowrap">{player.countryName}</span>
                  </span>
                </td>
                <td className="px-3 py-3 align-middle sm:px-4">
                  <GamePill game={player.game} />
                </td>
                <td className="hidden px-3 py-3 align-middle text-sm whitespace-nowrap text-pewter sm:px-4 lg:table-cell">
                  {player.team ?? (
                    <span className="font-mono text-[11px] tracking-wide text-meta uppercase">
                      Free agent
                    </span>
                  )}
                </td>
                <td className="hidden max-w-[22rem] px-3 py-3 align-middle text-sm text-pewter md:table-cell sm:px-4">
                  <span className="line-clamp-1">{topAchievement ?? "—"}</span>
                </td>
                <td className="hidden px-3 py-3 text-right align-middle font-mono text-sm tabular-nums text-chalk sm:table-cell sm:px-4">
                  {entry.activeTournamentCount}
                </td>
                <td className="px-3 py-3 text-right align-middle font-mono text-sm tabular-nums text-pewter sm:px-4">
                  {entry.tournamentCount}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PlayerDirectory({
  players,
  initialGame,
  initialRegion,
  initialCountry,
  initialQuery,
}: PlayerDirectoryProps) {
  const [game, setGame] = useState<GameFilter>(initialGame ?? ALL_GAMES);
  const [region, setRegion] = useState<string>(initialRegion ?? ALL_REGIONS);
  const [country, setCountry] = useState<string>(initialCountry ?? ALL_COUNTRIES);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [sort, setSort] = useState<SortKey>("active");
  const [view, setView] = useState<DirectoryView>("cards");
  const [lastInitial, setLastInitial] = useState({
    game: initialGame,
    region: initialRegion,
    country: initialCountry,
    query: initialQuery,
  });

  if (
    initialGame !== lastInitial.game ||
    initialRegion !== lastInitial.region ||
    initialCountry !== lastInitial.country ||
    initialQuery !== lastInitial.query
  ) {
    setLastInitial({
      game: initialGame,
      region: initialRegion,
      country: initialCountry,
      query: initialQuery,
    });
    setGame(initialGame ?? ALL_GAMES);
    setRegion(initialRegion ?? ALL_REGIONS);
    setCountry(initialCountry ?? ALL_COUNTRIES);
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
    sync("region", region === ALL_REGIONS ? null : region);
    sync("country", country === ALL_COUNTRIES ? null : country);
    sync("q", query.trim() === "" ? null : query.trim());
    window.history.replaceState(null, "", url);
  }, [game, region, country, query]);

  const metrics = useMemo(() => {
    const games = new Set<GameSlug>();
    const regions = new Set<string>();
    let entries = 0;
    for (const entry of players) {
      games.add(entry.player.game);
      regions.add(entry.player.region);
      entries += entry.tournamentCount;
    }
    return {
      players: players.length,
      games: games.size,
      regions: regions.size,
      entries,
    };
  }, [players]);

  const gameCounts = useMemo(() => {
    const counts: Partial<Record<GameSlug, number>> = {};
    for (const entry of players) {
      counts[entry.player.game] = (counts[entry.player.game] ?? 0) + 1;
    }
    return counts;
  }, [players]);

  const inGame = useMemo(
    () =>
      game === ALL_GAMES
        ? players
        : players.filter((entry) => entry.player.game === game),
    [players, game]
  );

  const regionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of inGame) {
      counts.set(entry.player.region, (counts.get(entry.player.region) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => a[0].localeCompare(b[0]));
  }, [inGame]);

  const inRegion = useMemo(
    () =>
      region === ALL_REGIONS
        ? inGame
        : inGame.filter((entry) => entry.player.region === region),
    [inGame, region]
  );

  const countryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of inRegion) {
      counts.set(entry.player.country, (counts.get(entry.player.country) ?? 0) + 1);
    }
    const options: SelectOption<string>[] = [{ value: ALL_COUNTRIES, label: "All Countries" }];
    for (const [code, count] of [...counts].sort((a, b) => {
      const nameA = getCountryName(a[0]) ?? a[0];
      const nameB = getCountryName(b[0]) ?? b[0];
      return nameA.localeCompare(nameB);
    })) {
      options.push({
        value: code,
        label: `${getCountryName(code) ?? code} (${count})`,
      });
    }
    return options;
  }, [inRegion]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const compare = SORTERS[sort];
    return inRegion
      .filter(
        (entry) =>
          (country === ALL_COUNTRIES || entry.player.country === country) &&
          (q === "" || matchesQuery(entry.player, q))
      )
      .sort(compare);
  }, [inRegion, country, query, sort]);

  const hasFilters =
    game !== ALL_GAMES ||
    region !== ALL_REGIONS ||
    country !== ALL_COUNTRIES ||
    query !== "";

  function clearFilters() {
    setGame(ALL_GAMES);
    setRegion(ALL_REGIONS);
    setCountry(ALL_COUNTRIES);
    setQuery("");
  }

  return (
    <div className="pb-20">
      <section className="border-b border-line bg-surface">
        <div className={`${CONTAINER} pt-12 pb-10 lg:pt-16 lg:pb-12`}>
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-amber uppercase">
            Player directory
          </p>
          <h1 className="mt-4 max-w-4xl font-display text-4xl leading-[1.08] font-semibold tracking-tight text-chalk sm:text-5xl lg:text-6xl">
            Every competitor.{" "}
            <span className="text-pewter">One open record.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-pewter">
            Search players across five titles by handle, real name, team, or
            country. Every profile is structured data with a public JSON and
            Markdown endpoint.
          </p>
        </div>
      </section>

      <section
        aria-label="Directory metrics"
        className="border-b border-line bg-ground"
      >
        <dl className={`${CONTAINER} grid grid-cols-2 md:grid-cols-4`}>
          <div className="flex flex-col justify-between border-b border-line py-5 pr-5 md:border-b-0 md:py-6 md:pr-8">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Players
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.players}
            </dd>
          </div>
          <div className="flex flex-col justify-between border-b border-l border-line py-5 pl-5 md:border-b-0 md:px-8 md:py-6">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Games
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.games}
            </dd>
          </div>
          <div className="flex flex-col justify-between py-5 pr-5 md:border-l md:border-line md:px-8 md:py-6">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Regions
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.regions}
            </dd>
          </div>
          <div className="flex flex-col justify-between border-l border-line py-5 pl-5 md:py-6 md:pl-8">
            <dt className="font-mono text-[11px] font-medium tracking-[0.14em] text-meta uppercase">
              Tournament entries
            </dt>
            <dd className="mt-2 font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-[28px]">
              {metrics.entries}
            </dd>
          </div>
        </dl>
      </section>

      <div className={CONTAINER}>
        {players.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-16 text-center">
            <Users className="size-8 text-meta" aria-hidden="true" />
            <p className="mt-4 font-display text-lg font-semibold text-chalk">
              No players in the directory yet
            </p>
            <p className="mt-1 max-w-md text-sm text-pewter">
              Profiles appear here as soon as records are added through{" "}
              <code className="font-mono text-pewter">POST /api/v1/players</code>.
            </p>
            <Link
              href="/api-docs"
              className="mt-6 rounded-md border border-line px-4 py-2 text-sm font-medium text-chalk transition-colors hover:border-pewter"
            >
              Open API Reference
            </Link>
          </div>
        ) : (
          <>
            <section
              aria-labelledby="filters-heading"
              className="mt-8 rounded-card border border-line bg-surface p-4 sm:p-5"
            >
              <h2 id="filters-heading" className="sr-only">
                Filter players
              </h2>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-meta" />
                  <label htmlFor="player-search" className="sr-only">
                    Search players by handle, full name, team, or country
                  </label>
                  <input
                    id="player-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search handle, full name, team, or country…"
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
                  {filtered.length} of {players.length} players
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
                      <Count
                        value={players.length}
                        selected={game === ALL_GAMES}
                      />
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

                <div
                  role="group"
                  aria-labelledby="filter-region"
                  className="flex items-start gap-3"
                >
                  <span
                    id="filter-region"
                    className="w-14 shrink-0 pt-2 font-mono text-[11px] tracking-wider text-meta uppercase"
                  >
                    Region
                  </span>
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <FilterButton
                      selected={region === ALL_REGIONS}
                      onClick={() => setRegion(ALL_REGIONS)}
                    >
                      All Regions{" "}
                      <Count
                        value={inGame.length}
                        selected={region === ALL_REGIONS}
                      />
                    </FilterButton>
                    {regionCounts.map(([name, count]) => (
                      <FilterButton
                        key={name}
                        selected={region === name}
                        onClick={() => setRegion(name)}
                      >
                        {name}{" "}
                        <Count value={count} selected={region === name} />
                      </FilterButton>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                  <div className="flex items-center gap-3">
                    <span
                      id="filter-country"
                      className="w-14 shrink-0 font-mono text-[11px] tracking-wider text-meta uppercase"
                    >
                      Country
                    </span>
                    <Select<string>
                      ariaLabelledBy="filter-country"
                      value={country}
                      options={countryOptions}
                      onChange={setCountry}
                      triggerClassName="sm:w-64"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      id="sort-players"
                      className="w-14 shrink-0 font-mono text-[11px] tracking-wider text-meta uppercase"
                    >
                      Sort
                    </span>
                    <Select<SortKey>
                      ariaLabelledBy="sort-players"
                      value={sort}
                      options={SORT_OPTIONS}
                      onChange={setSort}
                      triggerClassName="sm:w-64"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section aria-labelledby="players-heading" className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-baseline gap-3">
                  <h2
                    id="players-heading"
                    className="font-display text-xl font-semibold text-chalk"
                  >
                    Players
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
                    No players match these filters
                  </p>
                  <p className="mt-1 max-w-md text-sm text-pewter">
                    Try a different game, region, or country, or clear the search
                    to see every player on OpenBracket.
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
                <PlayerTable entries={filtered} sort={sort} onSort={setSort} />
              ) : (
                <ul className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((entry) => (
                    <li key={entry.player.slug} className="flex min-w-0">
                      <PlayerCard entry={entry} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
