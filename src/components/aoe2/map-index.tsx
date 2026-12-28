"use client";

import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Layers3,
  Link2,
  Plus,
  X,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { number, searchText } from "@/lib/aoe2/calendar";
import { mapActivity } from "@/lib/aoe2/map-activity";
import { createWithPool, maxPoolSize, poolLink, poolParam, readMapPool } from "@/lib/aoe2/map-pool";
import { statsDates } from "@/lib/aoe2/stats";
import type { MapCatalogEntry } from "@/lib/maps";
import {
  Choice,
  Count,
  Filters,
  Pager,
  pageSlice,
  SearchBox,
  selectPage,
  useFilters,
  useInteractive,
} from "./directory";

type MapItem = MapCatalogEntry;
type PoolProps = { maps: MapItem[]; update: (next: MapItem[]) => void; close: () => void };

function PoolDetails({ maps, update, close }: PoolProps) {
  const box = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState("");
  const [clear, promptClear] = useState(false);
  useLayoutEffect(() => {
    const node = box.current!;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = original;
    };
  }, []);
  async function copy(link: boolean) {
    const text = link ? new URL(poolLink(maps), location.origin).href : maps.map((m) => m.name).join(", ");
    setManual("");
    try {
      await navigator.clipboard.writeText(text);
      setNotice(link ? "Pool link copied" : "Map names copied");
    } catch {
      setNotice("Select and copy the text below.");
      setManual(text);
    }
  }
  function change(index: number, offset: number) {
    const next = maps.slice();
    const [item] = next.splice(index, 1);
    setManual("");
    promptClear(false);
    if (offset) next.splice(index + offset, 0, item);
    setNotice(offset ? item.name + " is now number " + (index + offset + 1) : item.name + " removed");
    update(next);
    if (!next.length) close();
  }
  return (
    <dialog
      ref={box}
      aria-labelledby="pool-heading"
      className="m-auto w-[min(94vw,35rem)] rounded-xl border border-line bg-ground text-chalk shadow-xl backdrop:bg-black/70"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="p-3.5 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="section-title" id="pool-heading">
            Map pool · {maps.length}
          </h2>
          <button type="button" className="control !p-2.5" aria-label="Close map pool" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <p className="mt-1 mb-3 text-sm text-pewter">Set the map order before sharing or starting a draft.</p>
        <ol className="max-h-[45dvh] overflow-y-auto overscroll-contain border-y border-line">
          {maps.map((map, i) => (
            <li
              key={map.slug}
              className="flex items-center gap-1 border-b border-line py-2 text-sm last:border-b-0 sm:gap-2"
            >
              <span className="w-6 shrink-0 text-center font-mono text-pewter">{i + 1}</span>
              <a className="min-w-0 flex-1 font-medium break-words hover:text-amber" href={"/maps/" + map.slug}>
                {map.name}
              </a>
              {([-1, 1, 0] as const).map((offset) => {
                const Icon = offset < 0 ? ArrowUp : offset > 0 ? ArrowDown : X;
                return (
                  <button
                    key={offset}
                    type="button"
                    className="control shrink-0 !p-2"
                    aria-label={
                      offset ? "Move " + map.name + (offset < 0 ? " up" : " down") : "Remove " + map.name
                    }
                    disabled={i + offset < 0 || i + offset >= maps.length}
                    onClick={() => change(i, offset)}
                  >
                    <Icon size={16} aria-hidden />
                  </button>
                );
              })}
            </li>
          ))}
        </ol>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" className="more-link !min-h-10" onClick={() => copy(true)}>
            <Link2 size={15} aria-hidden />
            Copy pool link
          </button>
          <button type="button" className="more-link !min-h-10" onClick={() => copy(false)}>
            <Copy size={15} aria-hidden />
            Copy names
          </button>
          <button type="button" className="quiet-link !min-h-10" onClick={() => promptClear((v) => !v)}>
            {clear ? "Cancel" : "Clear pool"}
          </button>
          {clear && (
            <button
              type="button"
              className="control"
              onClick={() => {
                update([]);
                close();
              }}
            >
              Remove all maps
            </button>
          )}
        </div>
        <p role="status" className="text-sm text-pewter">
          {notice}
        </p>
        {manual && (
          <input
            className="control my-1 w-full"
            aria-label="Map pool text"
            readOnly
            value={manual}
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="control" onClick={close}>
            Add maps
          </button>
          <a className="control" href={"/games/aoe2/draft?pool=" + poolParam(maps)}>
            Practice picks & bans
          </a>
          <a className="control primary flex-auto justify-center" href={createWithPool(maps)}>
            Start tournament <ArrowRight size={16} aria-hidden />
          </a>
        </div>
      </div>
    </dialog>
  );
}

const defaults = { q: "", type: "", activity: "", family: "", order: "", page: "1", pool: "" };
const plays = (n: number) => number(n) + " " + (n === 1 ? "game" : "games");

export function MapIndex({ maps }: { maps: MapItem[] }) {
  const { values, change } = useFilters(defaults);
  const [open, setOpen] = useState(false);
  const ready = useInteractive();
  const pool = useMemo(() => readMapPool(values.pool), [values.pool]);
  const picked = new Set(pool.map((map) => map.slug));
  const types = [...new Set(maps.map((m) => m.category))].sort();
  const catalog = useMemo(() => maps.map((map) => ({ map, ...mapActivity(map.name) })), [maps]);
  const families = [...new Set(catalog.map((row) => row.family))].sort();
  const mode = values.activity;
  const results = catalog.filter(({ map, solo, team, lobby, ranked, family, id }) => {
    if ((values.type && values.type !== map.category) || (values.family && values.family !== family))
      return false;
    if (
      (mode === "solo" && !solo) ||
      (mode === "team" && !team) ||
      (mode === "lobby" && !lobby) ||
      (mode === "ranked" && !ranked) ||
      (mode === "pool" && !picked.has(map.slug))
    )
      return false;
    return searchText([map.name, map.category, family, id].join(" ")).includes(searchText(values.q));
  });
  const sort = values.order || mode;
  if (sort !== "name") {
    const field = sort === "solo" || sort === "team" || sort === "lobby" ? sort : "ranked";
    results.sort((a, b) =>
      sort === "pool"
        ? pool.findIndex((m) => m.slug === a.map.slug) - pool.findIndex((m) => m.slug === b.map.slug)
        : b[field] - a[field] || b.lobby - a.lobby || a.map.name.localeCompare(b.map.name, "en"),
    );
  }
  const page = pageSlice(results, values.page, 12);
  const filters = [values.type, mode, values.family, values.order].filter(Boolean).length;
  function setPool(next: MapItem[]) {
    change({ pool: poolParam(next), page: values.page, activity: !next.length && mode === "pool" ? "" : mode });
  }
  function favorites(kind: "solo" | "team") {
    const top = catalog
      .filter((m) => m[kind] > 0)
      .sort((a, b) => b[kind] - a[kind])
      .slice(0, 7);
    setPool(top.map((m) => m.map));
    setOpen(true);
  }
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search maps"
          placeholder="Find maps"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={filters}>
          <Choice
            label="Activity"
            options={[
              ["", "All activity"],
              ["ranked", "Played in ranked"],
              ["solo", "Ranked 1v1"],
              ["team", "Ranked teams"],
              ["lobby", "Unranked lobbies"],
              ["pool", "Your pool"],
            ]}
            value={mode}
            onChange={(activity) => change({ activity })}
          />
          <Choice
            label="Map type"
            options={[["", "All terrain"], ...types]}
            value={values.type}
            onChange={(type) => change({ type })}
          />
          <Choice
            label="Map family"
            options={[["", "All families"], ...families]}
            value={values.family}
            onChange={(family) => change({ family })}
          />
          <Choice
            label="Sort maps"
            options={[
              ["", "Most played"],
              ["solo", "Most 1v1"],
              ["team", "Most team games"],
              ["lobby", "Most lobbies"],
              ["name", "A to Z"],
            ]}
            value={values.order}
            onChange={(order) => change({ order })}
          />
        </Filters>
      </div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4">
        <Count
          count={results.length}
          unit="map"
          reset={filters || values.q ? () => change({ ...defaults, pool: values.pool }) : undefined}
        />
        <span className="text-xs text-pewter">Random Map activity · {statsDates()}</span>
      </div>
      {!pool.length && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm">
          <span className="inline-flex items-center gap-2 py-1 text-pewter">
            <Layers3 size={16} aria-hidden />
            Start with seven popular maps
          </span>
          <button
            className="more-link !min-h-10"
            type="button"
            disabled={!ready}
            onClick={() => favorites("solo")}
          >
            Top 1v1 maps
          </button>
          <button
            className="more-link !min-h-10"
            type="button"
            disabled={!ready}
            onClick={() => favorites("team")}
          >
            Top team maps
          </button>
        </div>
      )}
      {!!pool.length && (
        <div className="sticky top-[61px] z-20 mb-4 flex min-h-14 items-center gap-2 rounded-lg border border-[#5c5138] bg-[#171c24] p-1.5 sm:px-3">
          <button
            className="control shrink-0 !px-2.5"
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <Layers3 size={16} aria-hidden />
            <span aria-live="polite">Pool · {pool.length}</span>
            <ChevronDown size={15} aria-hidden />
          </button>
          <span className="hidden min-w-0 flex-1 truncate px-1 text-sm text-pewter md:block">
            {pool.length >= maxPoolSize ? "Pool full · " : ""}
            {pool.map((m) => m.name).join(" · ")}
          </span>
          <a className="control primary ml-auto shrink-0 !px-2.5" href={createWithPool(pool)}>
            Start draft <ArrowRight size={16} aria-hidden />
          </a>
        </div>
      )}
      {!results.length && (
        <p className="py-6 text-sm text-pewter">
          {mode === "pool" && !pool.length
            ? "Pick your first map from the full list or start with a popular pool."
            : "Try a different name or clear the filters. Your map pool will stay selected."}
        </p>
      )}
      <div className="mt-3 grid gap-x-6 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {page.shown.map(({ map: m, solo, team, lobby }) => {
          const active = picked.has(m.slug);
          return (
            <article className="flex min-w-0 flex-col [&_a]:scroll-mt-36 [&_button]:scroll-mt-36" key={m.slug}>
              <div className="relative">
                <a className="group min-w-0" href={"/maps/" + m.slug}>
                  <MapThumbnail
                    slug={m.slug}
                    name={m.name}
                    game={m.game}
                    custom={m.custom}
                    className={"bg-surface group-hover:border-amber" + (active ? " !border-amber" : "")}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <h2 className="row-title text-lg group-hover:text-amber">{m.name}</h2>
                    <span className="table-label">{m.category}</span>
                  </div>
                </a>
                <button
                  type="button"
                  aria-label={(active ? "Remove " + m.name + " from" : "Add " + m.name + " to") + " map pool"}
                  className="control absolute top-2.5 right-2.5 z-10 shadow-sm !px-3"
                  aria-pressed={active}
                  disabled={!ready || (!active && pool.length >= maxPoolSize)}
                  onClick={() => setPool(active ? pool.filter((row) => row.slug !== m.slug) : [...pool, m])}
                >
                  {active ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
                </button>
              </div>
              <p className="mt-1.5 text-[13px] text-amber tabular-nums">
                {[
                  solo && number(solo) + " in 1v1",
                  team && number(team) + " team",
                  lobby && number(lobby) + " unranked",
                ]
                  .filter(Boolean)
                  .join(" · ") || (m.custom ? "Tournament map" : "No recent games")}
              </p>
              <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-pewter">{m.description}</p>
            </article>
          );
        })}
      </div>
      <Pager {...page} onChange={(next) => selectPage(next, change)} />
      <p className="mt-5 text-xs leading-5 text-pewter">
        <a
          className="underline underline-offset-4 hover:text-chalk"
          href="https://www.aoe2companion.com/more/api"
          rel="noreferrer"
          target="_blank"
        >
          AoE II Companion
        </a>{" "}
        · Public Random Map games lasting at least two minutes. Ranked counts require balanced sides and a
        result. Lobby rules vary.
        {mode &&
          mode !== "pool" &&
          results.length > 0 &&
          " " +
            plays(
              results.reduce(
                (sum, row) =>
                  sum +
                  (mode === "solo"
                    ? row.solo
                    : mode === "team"
                      ? row.team
                      : mode === "lobby"
                        ? row.lobby
                        : row.ranked),
                0,
              ),
            ) +
            " in this selection."}
      </p>
      {open && !!pool.length && <PoolDetails maps={pool} update={setPool} close={() => setOpen(false)} />}
    </div>
  );
}
