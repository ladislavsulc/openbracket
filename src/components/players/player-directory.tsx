"use client";

import { ArrowRight, Search, SearchX, Trophy, Users, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GamePill } from "@/components/ui/game-pill";
import { GAME_LIST, GAMES } from "@/lib/games";
import type { GameSlug, PlayerRecord } from "@/lib/types";

const CONTAINER = "mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8";

const ALL_GAMES = "all" as const;
const ALL_REGIONS = "all" as const;

type GameFilter = GameSlug | typeof ALL_GAMES;

export interface DirectoryPlayer {
  player: PlayerRecord;
  activeTournamentCount: number;
  tournamentCount: number;
}

interface PlayerDirectoryProps {
  players: DirectoryPlayer[];
  initialGame?: GameSlug;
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

function comparePlayers(a: DirectoryPlayer, b: DirectoryPlayer): number {
  const active = b.activeTournamentCount - a.activeTournamentCount;
  return active !== 0 ? active : a.player.name.localeCompare(b.player.name);
}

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
          {player.avatarUrl &&
          player.avatarUrl.startsWith("/") &&
          !player.avatarUrl.startsWith("//") ? (
            <Image
              src={player.avatarUrl}
              alt=""
              width={56}
              height={56}
              className="size-14 rounded-lg object-cover object-[50%_18%]"
            />
          ) : player.avatarUrl && /^https?:\/\//i.test(player.avatarUrl) ? (
            <img
              src={player.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="size-14 rounded-lg object-cover object-[50%_18%]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-14 items-center justify-center rounded-lg font-display text-lg font-bold tracking-tight"
              style={{ backgroundColor: config.accentSoft, color: config.accent }}
            >
              {initialsOf(player.name)}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg leading-snug font-semibold text-chalk">
            <Link
              href={profileHref}
              className="transition-colors after:absolute after:inset-0 hover:text-amber"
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

export function PlayerDirectory({ players, initialGame }: PlayerDirectoryProps) {
  const [lastInitialGame, setLastInitialGame] = useState(initialGame);
  const [game, setGame] = useState<GameFilter>(initialGame ?? ALL_GAMES);
  const [region, setRegion] = useState<string>(ALL_REGIONS);
  const [query, setQuery] = useState("");

  if (initialGame !== lastInitialGame) {
    setLastInitialGame(initialGame);
    setGame(initialGame ?? ALL_GAMES);
  }

  useEffect(() => {
    const url = new URL(window.location.href);
    if (game === ALL_GAMES) {
      url.searchParams.delete("game");
    } else {
      url.searchParams.set("game", game);
    }
    if (region === ALL_REGIONS) {
      url.searchParams.delete("region");
    } else {
      url.searchParams.set("region", region);
    }
    window.history.replaceState(null, "", url);
  }, [game, region]);

  const metrics = useMemo(() => {
    const games = new Set<GameSlug>();
    const regions = new Set<string>();
    let entries = 0;
    for (const entry of players) {
      games.add(entry.player.game);
      regions.add(entry.player.region);
      entries += entry.tournamentCount;
    }
    return { players: players.length, games: games.size, regions: regions.size, entries };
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inGame
      .filter(
        (entry) =>
          (region === ALL_REGIONS || entry.player.region === region) &&
          (q === "" || matchesQuery(entry.player, q))
      )
      .sort(comparePlayers);
  }, [inGame, region, query]);

  const hasFilters = game !== ALL_GAMES || region !== ALL_REGIONS || query !== "";

  function clearFilters() {
    setGame(ALL_GAMES);
    setRegion(ALL_REGIONS);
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
              </div>
            </section>

            <section aria-labelledby="players-heading" className="mt-8">
              <div className="flex items-baseline justify-between gap-4">
                <h2
                  id="players-heading"
                  className="font-display text-xl font-semibold text-chalk"
                >
                  Players
                </h2>
                {hasFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-sm font-medium text-amber hover:underline"
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>

              {filtered.length === 0 ? (
                <div className="mt-4 flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-16 text-center">
                  <SearchX className="size-8 text-meta" aria-hidden="true" />
                  <p className="mt-4 font-display text-lg font-semibold text-chalk">
                    No players match these filters
                  </p>
                  <p className="mt-1 max-w-md text-sm text-pewter">
                    Try a different game or region, or clear the search to see
                    every player on OpenBracket.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-6 rounded-md border border-line px-4 py-2 text-sm font-medium text-chalk transition-colors hover:border-pewter"
                  >
                    Clear filters
                  </button>
                </div>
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
