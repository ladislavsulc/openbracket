"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  LayoutGrid,
  List,
  ArrowLeftRight,
  Trophy,
} from "lucide-react";
import Image from "next/image";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { GamePill } from "@/components/ui/game-pill";
import {
  Choice,
  Count,
  Filters,
  Pager,
  pageSlice,
  SearchBox,
  selectPage,
  useCatalog,
  useFilters,
} from "@/components/aoe2/directory";
import { PageHead, Source } from "@/components/aoe2/elements";
import { HUB, searchText, type CalendarEntry } from "@/lib/aoe2/calendar";
import {
  mergeDirectory,
  profileHref,
  searchProfile,
  type DirectoryProfile,
  type DirectoryPlayer,
} from "@/lib/aoe2/directory";
import { getCountryName } from "@/lib/countries";
import { GAME_LIST, GAMES, isGameSlug } from "@/lib/games";
type DirectoryView = "cards" | "table";
type SortKey = "active" | "name" | "achievements" | "country" | "elo" | "events";

const SORT_OPTIONS: [SortKey, string][] = [
  ["active", "Active tournaments"],
  ["name", "Name A–Z"],
  ["events", "Most events"],
  ["elo", "AoE2 Elo"],
  ["achievements", "Achievements"],
  ["country", "Country"],
];

const SORT_DIRECTION: Record<SortKey, "asc" | "desc"> = {
  active: "desc",
  elo: "desc",
  events: "desc",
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
  return a.player.name.localeCompare(b.player.name, "en");
}

const SORTERS: Record<SortKey, (a: DirectoryPlayer, b: DirectoryPlayer) => number> = {
  active: (a, b) =>
    b.activeTournamentCount - a.activeTournamentCount ||
    (a.archive?.rank ?? Infinity) - (b.archive?.rank ?? Infinity) ||
    compareNames(a, b),
  events: (a, b) => b.tournamentCount - a.tournamentCount || compareNames(a, b),
  elo: (a, b) => (b.archive?.elo ?? 0) - (a.archive?.elo ?? 0) || compareNames(a, b),
  name: compareNames,
  achievements: (a, b) => b.player.achievements.length - a.player.achievements.length || compareNames(a, b),
  country: (a, b) =>
    (a.player.countryName || "~").localeCompare(b.player.countryName || "~", "en") || compareNames(a, b),
};

function localAvatarUrl(url: string | undefined): string | null {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

function remoteAvatarUrl(url: string | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

function Avatar({ player, size }: { player: DirectoryProfile; size: "md" | "sm" }) {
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

function ViewSwitcher({ view, onChange }: { view: DirectoryView; onChange: (view: DirectoryView) => void }) {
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

function PlayerCard({ entry }: { entry: DirectoryPlayer }) {
  const { player, activeTournamentCount, tournamentCount } = entry;
  const config = GAMES[player.game];
  const href = profileHref(entry);
  const topAchievement = player.achievements[0];
  const moreAchievements = Math.max(0, player.achievements.length - 1);

  return (
    <article className="group relative flex min-w-0 flex-1 flex-col rounded-card border border-line bg-surface p-5 transition-colors hover:border-pewter/50">
      <div className="flex items-start gap-4">
        <div className="shrink-0 rounded-xl border-2 bg-elevated p-0.5" style={{ borderColor: config.accent }}>
          <Avatar player={player} size="md" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-display text-lg leading-snug font-semibold text-chalk">
            <CountryFlag code={player.country} size="sm" title={player.countryName} />
            <a
              href={href}
              className="min-w-0 truncate transition-colors after:absolute after:inset-0 hover:text-amber"
            >
              {player.name}
            </a>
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
            <span className="text-pewter">{player.countryName || "—"}</span>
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
              <span className="font-mono text-[11px] tracking-wide text-meta uppercase">Not listed</span>
            )}
          </dd>
        </div>
        {entry.archive?.elo ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-meta">Tournament Elo</dt>
            <dd className="font-mono text-amber">
              {entry.archive.elo}
              {entry.archive.rank && " · #" + entry.archive.rank}
            </dd>
          </div>
        ) : player.role ? (
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 text-meta">Role</dt>
            <dd className="truncate text-right text-pewter">{player.role}</dd>
          </div>
        ) : null}
      </dl>

      <p className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-elevated px-3 py-2.5 text-sm text-pewter">
        <Trophy className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
        <span className="line-clamp-1 min-w-0 flex-1">{topAchievement ?? "No titles listed"}</span>
        {moreAchievements > 0 ? (
          <span className="shrink-0 font-mono text-xs tabular-nums text-meta">+{moreAchievements}</span>
        ) : null}
      </p>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="font-mono text-xs tabular-nums text-meta">
          <span className="text-chalk">{activeTournamentCount}</span> active · {tournamentCount}{" "}
          {tournamentCount === 1 ? "entry" : "entries"}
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

function SortHeader({ label, sortKey, sort, onSort, align = "left", className = "" }: SortHeaderProps) {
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
        <SortIcon aria-hidden="true" className={`size-3 ${active ? "text-amber" : "opacity-70"}`} />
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
              label="Highlight"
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
            <SortHeader label="Events" sortKey="events" sort={sort} onSort={onSort} align="right" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {entries.map((entry) => {
            const { player } = entry;
            const href = profileHref(entry);
            const topAchievement = player.achievements[0];
            return (
              <tr key={href} className="transition-colors hover:bg-elevated/55">
                <td className="px-3 py-3 align-middle sm:px-4">
                  <div className="flex items-center gap-3">
                    <a
                      href={href}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="shrink-0 rounded-md border border-line bg-elevated"
                    >
                      <Avatar player={player} size="sm" />
                    </a>
                    <div className="min-w-0">
                      <a
                        href={href}
                        className="font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                      >
                        {player.name}
                      </a>
                      {entry.archive?.elo ? (
                        <p className="mt-0.5 truncate text-xs text-pewter">
                          {entry.archive.rank && "#" + entry.archive.rank + " · "}
                          {entry.archive.elo} Elo
                        </p>
                      ) : player.fullName && player.fullName !== player.name ? (
                        <p className="mt-0.5 truncate text-xs text-pewter">{player.fullName}</p>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td className="hidden px-3 py-3 align-middle sm:table-cell sm:px-4">
                  <span className="inline-flex items-center gap-2 text-sm text-chalk">
                    <CountryFlag code={player.country} size="sm" title={player.countryName} />
                    <span className="whitespace-nowrap">{player.countryName || "—"}</span>
                  </span>
                </td>
                <td className="px-3 py-3 align-middle sm:px-4">
                  <GamePill game={player.game} />
                </td>
                <td className="hidden px-3 py-3 align-middle text-sm whitespace-nowrap text-pewter sm:px-4 lg:table-cell">
                  {player.team ?? (
                    <span className="font-mono text-[11px] tracking-wide text-meta uppercase">Not listed</span>
                  )}
                </td>
                <td className="hidden max-w-[22rem] px-3 py-3 align-middle text-sm text-pewter md:table-cell sm:px-4">
                  <span className="line-clamp-1">
                    {topAchievement ??
                      (entry.archive?.lastPlayed ? "Last series · " + entry.archive.lastPlayed : "—")}
                  </span>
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
  players: native,
  local,
}: {
  players: DirectoryPlayer[];
  local: CalendarEntry[];
}) {
  const { data, warning } = useCatalog();
  const { values, change, reset, filtered } = useFilters({
    game: "",
    q: "",
    country: "",
    region: "",
    view: "table",
    sort: "active",
    page: "1",
  });
  const [today, setDay] = useState("");
  useEffect(() => {
    setDay(new Date().toISOString().slice(0, 10));
  }, []);
  const players = useMemo(
    () => (data && today ? mergeDirectory(native, data, local, today) : native),
    [native, data, local, today],
  );
  const game = isGameSlug(values.game) ? values.game : "";
  const sort = SORT_OPTIONS.find(([key]) => key === values.sort)?.[0] ?? "active";
  const view = values.view === "cards" ? "cards" : "table";
  const q = useDeferredValue(values.q);
  const inGame = useMemo(
    () => (!game ? players : players.filter((e) => e.player.game === game)),
    [game, players],
  );
  const regions = useMemo(
    () => [...new Set(inGame.map((e) => e.player.region).filter(Boolean))].sort(),
    [inGame],
  );
  const region = regions.find((r) => r.toLowerCase() === values.region.toLowerCase()) ?? "";
  const inRegion = useMemo(
    () => (!region ? inGame : inGame.filter((e) => e.player.region === region)),
    [inGame, region],
  );
  const countries = useMemo(
    () =>
      [...new Set(inRegion.map((e) => e.player.country).filter(Boolean))]
        .map((code) => [code, getCountryName(code) || code] as [string, string])
        .sort((a, b) => a[1].localeCompare(b[1], "en")),
    [inRegion],
  );
  const country = countries.find(([code]) => code === values.country.toUpperCase())?.[0] ?? "";
  const results = useMemo(() => {
    const tokens = q.split(/\s+/).map(searchText).filter(Boolean);
    const candidates = inRegion.filter((entry) => {
      if (country && entry.player.country !== country) return false;
      if (!tokens.length) return true;
      const label = searchProfile(entry);
      return tokens.every((token) => label.includes(token));
    });
    const exact = searchText(q);
    return candidates.sort((a, b) => {
      if (exact) {
        const match = Number(searchText(b.player.name) === exact) - Number(searchText(a.player.name) === exact);
        if (match) return match;
      }
      return SORTERS[sort](a, b);
    });
  }, [inRegion, country, q, sort]);
  const page = pageSlice(results, values.page, view === "cards" ? 24 : 25);
  return (
    <div className="site-width discovery pb-16">
      <PageHead
        title="Player directory"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <a className="control" href={HUB + "/players/compare"}>
              <ArrowLeftRight size={16} aria-hidden />
              Compare AoE2 players
            </a>
            <a className="more-link" href={HUB + "/players"}>
              AoE2 rankings <ArrowRight size={15} aria-hidden />
            </a>
          </div>
        }
      >
        Search across five games, including the Age of Empires II tournament archive.
      </PageHead>
      <section id="directory" aria-label="All players" tabIndex={-1} className="focus:outline-none">
        <div className="flex flex-wrap gap-2.5">
          <SearchBox
            value={values.q}
            onChange={(q) => change({ q })}
            label="Search players, teams or aliases"
            placeholder="Player or team"
          />
          <Filters count={[game, region, country, sort !== "active"].filter(Boolean).length}>
            <Choice
              label="Game"
              value={game}
              onChange={(game) => change({ game, region: "", country: "" })}
              options={[["", "All games"], ...GAME_LIST.map((g) => [g.slug, g.shortName] as [string, string])]}
            />
            <Choice
              label="Region"
              value={region}
              onChange={(region) => change({ region, country: "" })}
              options={[["", "All regions"], ...regions]}
            />
            <Choice
              label="Country"
              value={country}
              onChange={(country) => change({ country })}
              options={[["", "All countries"], ...countries]}
            />
            <Choice
              label="Sort players"
              value={sort}
              onChange={(sort) => change({ sort })}
              options={SORT_OPTIONS}
            />
          </Filters>
        </div>
        {warning}
        <Count count={results.length} unit="player" reset={filtered ? reset : undefined}>
          <ViewSwitcher view={view} onChange={(view) => change({ view })} />
        </Count>
        {results.length === 0 ? (
          <div className="mt-4 rounded-lg border border-line px-5 py-9 text-center text-sm text-pewter">
            Try a different name or country.
            <a className="more-link ml-2" href={HUB + "/coverage"}>
              Suggest a missing player <ArrowRight size={14} />
            </a>
          </div>
        ) : view === "table" ? (
          <PlayerTable entries={page.shown} sort={sort} onSort={(sort) => change({ sort })} />
        ) : (
          <ul className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {page.shown.map((entry) => (
              <li key={profileHref(entry)} className="flex min-w-0">
                <PlayerCard entry={entry} />
              </li>
            ))}
          </ul>
        )}
        <Pager {...page} onChange={(next) => selectPage(next, change)} />
        {(!game || game === "aoe2") && (
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <p className="text-sm text-pewter">
              AoE2 Elo covers rated 1v1 tournaments. Countries appear where known.{" "}
              <a
                className="text-amber underline underline-offset-4"
                href={HUB + "/ladder?q=" + encodeURIComponent(values.q)}
              >
                Search ranked accounts →
              </a>
            </p>
            <Source date={data?.playersChecked?.slice(0, 10) ?? data?.asOf} />
          </footer>
        )}
      </section>
    </div>
  );
}
