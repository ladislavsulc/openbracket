"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { drawSections, sectionMatches, type DrawSection } from "@/lib/draw-sections";
import type { Participant } from "@/lib/types";
import { BracketTree, type BracketTreeProps } from "./bracket-tree";
import { Standings } from "./standings";

function Sections({
  parts,
  active,
  select,
  people,
  light,
}: {
  parts: DrawSection[];
  active?: DrawSection;
  select: (key: string, label?: string) => void;
  people: readonly Participant[];
  light: boolean;
}) {
  const ref = useRef<HTMLSelectElement>(null);
  const [search, setSearch] = useState("");
  const hits = useMemo(() => sectionMatches(parts, people, search), [parts, people, search]);
  const index = active ? parts.indexOf(active) : -1;
  const control =
    "h-11 min-w-0 rounded-lg border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40 " +
    (light ? "border-slate-300 bg-white text-slate-900" : "border-line bg-surface text-chalk");
  const detail = light ? "text-slate-600" : "text-pewter";
  const go = (key: string, label?: string) => {
    setSearch("");
    select(key, label);
    if (label) ref.current?.focus();
  };
  return (
    <div className="mb-5">
      <div className="flex flex-wrap gap-2">
        <div className="flex min-w-0 flex-[2_1_310px] gap-1">
          <button
            type="button"
            className={control}
            disabled={index <= 0}
            onClick={() => go(parts[index - 1].key)}
            aria-label="Previous bracket section"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <NativeSelect
            aria-label="Bracket section"
            ref={ref}
            className="flex-1 font-semibold"
            light={light}
            value={active?.key ?? "all"}
            onChange={(e) => go(e.target.value)}
          >
            {parts.map((p) => (
              <NativeSelectOption key={p.key} value={p.key}>
                {p.title}
                {p.live ? " · " + p.live + " live" : ""}
              </NativeSelectOption>
            ))}
            <NativeSelectOption value="all">Full draw</NativeSelectOption>
          </NativeSelect>
          <button
            type="button"
            className={control}
            disabled={index < 0 || index >= parts.length - 1}
            onClick={() => go(parts[index + 1].key)}
            aria-label="Next bracket section"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <div className="relative min-w-0 flex-[1_1_245px]">
          <Search className={"pointer-events-none absolute top-3.5 left-3 " + detail} size={16} aria-hidden />
          <input
            type="search"
            aria-label="Find a player or team"
            placeholder="Find a player or team"
            className={control + " w-full !pl-9"}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setSearch("");
              }
              if (e.key === "Enter" && hits.length) {
                e.preventDefault();
                go(hits[0].part.key, hits[0].label);
              }
            }}
          />
        </div>
      </div>
      <p role="status" className={"mt-2 text-sm " + detail}>
        {search.trim() ? (
          !hits.length ? (
            "No matching players or teams."
          ) : (
            hits.length +
            (hits.length === 1 ? " match" : " matches") +
            (hits.length > 6 ? " · Showing the first 6" : "")
          )
        ) : active ? (
          <>
            Section {index + 1} of {parts.length} · {active.matches}{" "}
            {active.matches === 1 ? "match" : "matches"}
          </>
        ) : (
          "Showing the full draw"
        )}
      </p>
      {search.trim() && hits.length > 0 && (
        <ul className="mt-1">
          {hits.slice(0, 6).map(({ part, name, label }, i) => (
            <li key={i}>
              <button
                type="button"
                className={
                  "flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 border-b py-2 text-left text-sm " +
                  (light ? "border-slate-300 hover:bg-slate-100" : "border-line hover:bg-surface")
                }
                onClick={() => go(part.key, label)}
              >
                <span className="font-semibold [overflow-wrap:anywhere]">{name}</span>
                <span className={"inline-flex items-center gap-1 " + detail}>
                  {part.title} <ArrowRight size={14} aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BracketNavigator(props: BracketTreeProps) {
  const { rounds, participants, compact, tournamentSlug } = props;
  const parts = useMemo(() => drawSections(rounds), [rounds]);
  const [picked, setPicked] = useState<string | null>(null);
  const [player, setPlayer] = useState<string | null>(null);
  const pairings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!tournamentSlug || !parts.length) return;
    const read = () => {
      const params = new URLSearchParams(location.search);
      setPicked(params.get("draw"));
      setPlayer(params.get("entrant"));
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [tournamentSlug, parts.length]);
  const active =
    picked === "all"
      ? undefined
      : (parts.find((p) => p.key === picked) ?? parts.find((p) => p.live) ?? parts[0]);
  const selected = player && active?.names.has(player) ? player : undefined;
  const visible = useMemo(() => {
    if (!selected || !active) return active?.rounds ?? rounds;
    return active.rounds
      .map((round) => ({
        ...round,
        matches: round.matches.filter((m) => m.entrantA.label === selected || m.entrantB.label === selected),
      }))
      .filter((round) => round.matches.length);
  }, [selected, active, rounds]);
  const hasTable =
    !!active &&
    !compact &&
    active.table.some((r) => r.matches.length && ["group", "swiss", "league"].includes(r.stage ?? ""));
  const choose = (key: string, label?: string) => {
    setPicked(key);
    setPlayer(label ?? null);
    if (!tournamentSlug) return;
    const url = new URL(location.href);
    url.searchParams.set("draw", key);
    if (label) url.searchParams.set("entrant", label);
    else url.searchParams.delete("entrant");
    if (!compact) url.hash = "bracket";
    try {
      window.history.replaceState(window.history.state, "", url);
    } catch {
      /* Sandboxed embeds can still switch sections. */
    }
  };
  return (
    <>
      {parts.length > 0 && (
        <Sections
          parts={parts}
          active={active}
          select={choose}
          people={participants ?? []}
          light={props.theme === "light"}
        />
      )}
      {selected && active && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <p role="status" className="font-semibold [overflow-wrap:anywhere]">
            Pairings for {selected}
          </p>
          <button
            type="button"
            className="min-h-9 underline underline-offset-4"
            onClick={() => choose(active.key)}
          >
            Show all pairings
          </button>
        </div>
      )}
      {hasTable && (
        <button
          type="button"
          className="mb-2 min-h-9 text-sm font-medium text-amber xl:hidden"
          onClick={() => {
            pairings.current?.focus({ preventScroll: true });
            pairings.current?.scrollIntoView({ block: "start" });
          }}
        >
          Jump to pairings ↓
        </button>
      )}
      <div
        className={
          hasTable
            ? "grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(350px,0.9fr)_minmax(0,2fr)] xl:gap-6"
            : "min-w-0"
        }
      >
        {!compact && <Standings rounds={active?.table ?? rounds} highlight={selected} />}
        <div
          ref={pairings}
          tabIndex={-1}
          className={
            "min-w-0 scroll-mt-24 focus:outline-none " +
            (compact ? "" : "rounded-2xl border border-line bg-ground p-3 sm:p-4")
          }
        >
          <BracketTree {...props} key={(active?.key ?? "all") + ":" + (selected ?? "")} rounds={visible} />
        </div>
      </div>
    </>
  );
}
