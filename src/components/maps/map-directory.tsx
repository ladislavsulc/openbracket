"use client";

import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, LayoutGrid, List, Sparkles } from "lucide-react";
import { useMemo } from "react";
import { formatUsd } from "@/components/players/player-profile-format";
import { GamePill } from "@/components/ui/game-pill";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import {
  Choice,
  Count,
  Filters,
  Pager,
  pageSlice,
  SearchBox,
  selectPage,
  useFilters,
} from "@/components/aoe2/directory";
import { PageHead } from "@/components/aoe2/elements";
import { HUB, searchText } from "@/lib/aoe2/calendar";
import type { MapRecord } from "@/db/maps-repository";
import { GAME_LIST, GAMES, isGameSlug } from "@/lib/games";

type DirectoryView = "cards" | "table";
type SortKey = "tournaments" | "active" | "prize" | "name" | "game";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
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

function compareNames(a: MapRecord, b: MapRecord): number {
  return a.name.localeCompare(b.name, "en");
}

const SORTERS: Record<SortKey, (a: MapRecord, b: MapRecord) => number> = {
  tournaments: (a, b) => b.tournamentCount - a.tournamentCount || compareNames(a, b),
  active: (a, b) => b.activeTournamentCount - a.activeTournamentCount || compareNames(a, b),
  prize: (a, b) => b.totalPrizePoolUsd - a.totalPrizePoolUsd || compareNames(a, b),
  name: compareNames,
  game: (a, b) => GAMES[a.game].shortName.localeCompare(GAMES[b.game].shortName, "en") || compareNames(a, b),
};

function matchesQuery(map: MapRecord, query: string): boolean {
  const game = GAMES[map.game];
  const haystack = [map.name, map.slug, map.category, ...map.modes, map.game, game.name, game.shortName]
    .join(" ")
    .toLowerCase();
  return searchText(haystack).includes(searchText(query));
}

function ViewSwitcher({ view, onChange }: { view: DirectoryView; onChange: (view: DirectoryView) => void }) {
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
        <h2 className="flex flex-wrap items-center gap-2 font-display text-lg leading-snug font-semibold text-chalk">
          <a href={href} className="min-w-0 transition-colors after:absolute after:inset-0 hover:text-amber">
            {map.name}
          </a>
          {map.custom ? <CustomBadge /> : null}
        </h2>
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

      <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-pewter">{map.description}</p>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="font-mono text-xs tabular-nums text-meta">
          <span className="text-chalk">{map.activeTournamentCount}</span> active · {map.tournamentCount}{" "}
          {map.tournamentCount === 1 ? "event" : "events"}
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

function SortHeader({ label, sortKey, sort, onSort, align = "left" }: SortHeaderProps) {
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
        <SortIcon aria-hidden="true" className={`size-3 ${active ? "text-amber" : "opacity-70"}`} />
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
            <SortHeader label="Tournaments" sortKey="tournaments" sort={sort} onSort={onSort} align="right" />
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
                    <a
                      href={`/maps/${map.slug}`}
                      className="font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                    >
                      {map.name}
                    </a>
                    <p className="mt-0.5 line-clamp-1 max-w-[20rem] text-xs text-meta">{map.description}</p>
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
                  <span className="font-mono text-[11px] tracking-wide text-meta uppercase">Standard</span>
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

export function MapDirectory({ maps }: { maps: MapRecord[] }) {
  const { values, change, reset, filtered } = useFilters({
    game: "",
    type: "",
    terrain: "",
    q: "",
    sort: "tournaments",
    page: "1",
    view: "cards",
  });
  const game = isGameSlug(values.game) ? values.game : "";
  const sort = SORT_OPTIONS.find((item) => item.value === values.sort)?.value ?? "tournaments";
  const view = values.view === "table" ? "table" : "cards";
  const inGame = useMemo(() => (!game ? maps : maps.filter((map) => map.game === game)), [maps, game]);
  const terrain = [...new Set(inGame.map((map) => map.category))].sort();
  const results = useMemo(
    () =>
      inGame
        .filter((map) => {
          if (values.type === "custom" && !map.custom) return false;
          if (values.type === "standard" && map.custom) return false;
          if (values.terrain && map.category !== values.terrain) return false;
          return !values.q || matchesQuery(map, values.q);
        })
        .sort(SORTERS[sort]),
    [inGame, sort, values.q, values.type, values.terrain],
  );
  const page = pageSlice(results, values.page, view === "cards" ? 12 : 25);
  return (
    <div className="site-width discovery pb-16">
      <PageHead
        title="Map directory"
        actions={
          <a className="more-link" href={HUB + "/maps"}>
            Build an AoE2 map pool <ArrowRight size={15} aria-hidden />
          </a>
        }
      >
        Explore layouts and tournament map pools. Illustrations show typical terrain.
      </PageHead>
      <section id="directory" aria-label="All maps" tabIndex={-1} className="focus:outline-none">
        <div className="flex flex-wrap gap-2.5">
          <SearchBox
            value={values.q}
            onChange={(q) => change({ q })}
            label="Search maps, games or modes"
            placeholder="Map or game"
          />
          <Filters count={[game, values.type, values.terrain, sort !== "tournaments"].filter(Boolean).length}>
            <Choice
              label="Game"
              value={game}
              onChange={(game) => change({ game, terrain: "" })}
              options={[
                ["", "All games"],
                ...GAME_LIST.filter((g) => maps.some((m) => m.game === g.slug)).map(
                  (g) => [g.slug, g.shortName] as [string, string],
                ),
              ]}
            />
            <Choice
              label="Map type"
              value={values.type}
              onChange={(type) => change({ type })}
              options={[
                ["", "All types"],
                ["standard", "Standard"],
                ["custom", "Custom"],
              ]}
            />
            <Choice
              label="Map category"
              value={values.terrain}
              onChange={(terrain) => change({ terrain })}
              options={[["", "All categories"], ...terrain]}
            />
            <Choice
              label="Sort maps"
              value={sort}
              onChange={(sort) => change({ sort })}
              options={SORT_OPTIONS.map((item) => [item.value, item.label])}
            />
          </Filters>
        </div>
        <Count count={results.length} unit="map" reset={filtered ? reset : undefined}>
          <ViewSwitcher view={view} onChange={(view) => change({ view })} />
        </Count>
        {view === "table" && results.length > 0 && (
          <MapTable maps={page.shown} sort={sort} onSort={(sort) => change({ sort })} />
        )}
        {view === "cards" && (
          <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {page.shown.map((map) => (
              <li key={map.slug} className="flex min-w-0">
                <MapCard map={map} />
              </li>
            ))}
          </ul>
        )}
        <Pager {...page} onChange={(next) => selectPage(next, change)} />
      </section>
    </div>
  );
}
