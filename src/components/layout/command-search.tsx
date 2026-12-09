"use client";

import { CountryFlag } from "@/components/ui/country-flag";
import { TierBadge } from "@/components/ui/tier-badge";
import type { MapRecord } from "@/db/maps-repository";
import { GAMES, GAME_LIST, type GameConfig } from "@/lib/games";
import type { PublicTournament } from "@/lib/integrations/external-sync";
import type { PlayerRecord } from "@/lib/types";
import {
  AlertTriangle,
  Loader2,
  Map as MapIcon,
  Search,
  Zap,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

const TOURNAMENT_RESULT_LIMIT = 8;
const PLAYER_RESULT_LIMIT = 8;
const MAP_RESULT_LIMIT = 8;

const QUICK_ACTIONS = [
  { href: "/studio", label: "Create a tournament", hint: "Studio" },
  { href: "/import", label: "Import a tournament", hint: "Import" },
  { href: "/rules", label: "Tier & visibility rules", hint: "Rules" },
  { href: "/organizers", label: "Browse organizers", hint: "Organizers" },
  { href: "/api-docs", label: "API reference", hint: "API Docs" },
] as const;

type LoadStatus = "idle" | "loading" | "ready" | "error";

interface SearchIndex {
  tournaments: PublicTournament[];
  players: PlayerRecord[];
  maps: MapRecord[];
}

type Result =
  | { kind: "tournament"; key: string; href: string; tournament: PublicTournament }
  | { kind: "player"; key: string; href: string; player: PlayerRecord }
  | { kind: "map"; key: string; href: string; map: MapRecord }
  | { kind: "game"; key: string; href: string; game: GameConfig }
  | { kind: "action"; key: string; href: string; label: string; hint: string };

interface Section {
  id: string;
  label: string;
  items: Result[];
}

let indexCache: SearchIndex | null = null;
let inflight: Promise<SearchIndex> | null = null;

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

function formatPrize(amount: number): string | null {
  return amount > 0 ? `$${amount.toLocaleString("en-US")}` : null;
}

function localAvatarUrl(url: string | undefined): string | null {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : null;
}

function remoteAvatarUrl(url: string | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

function matches(haystack: string, tokens: string[]): boolean {
  return tokens.every((token) => haystack.includes(token));
}

function tournamentHaystack(tournament: PublicTournament): string {
  const game = GAMES[tournament.game];
  return [
    tournament.name,
    tournament.shortName ?? "",
    tournament.slug,
    tournament.game,
    game.name,
    tournament.location,
    ...tournament.organizers,
  ]
    .join(" ")
    .toLowerCase();
}

function playerHaystack(player: PlayerRecord): string {
  return [
    player.name,
    player.fullName ?? "",
    player.team ?? "",
    player.countryName,
    player.region,
    player.game,
    GAMES[player.game].name,
  ]
    .join(" ")
    .toLowerCase();
}

function mapHaystack(map: MapRecord): string {
  return [
    map.name,
    map.slug,
    map.category,
    ...map.modes,
    map.game,
    GAMES[map.game].name,
  ]
    .join(" ")
    .toLowerCase();
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request to ${url} failed with status ${response.status}.`);
  }
  return (await response.json()) as T;
}

function loadIndex(): Promise<SearchIndex> {
  if (indexCache) return Promise.resolve(indexCache);
  if (!inflight) {
    inflight = Promise.all([
      fetchJson<{ tournaments: PublicTournament[] }>("/api/v1/tournaments"),
      fetchJson<{ players: PlayerRecord[] }>("/api/v1/players"),
      // Maps are an additive index: if that endpoint fails, tournament and
      // player search must still work.
      fetchJson<{ maps: MapRecord[] }>("/api/v1/maps").catch(() => null),
    ])
      .then(([tournaments, players, maps]) => {
        indexCache = {
          tournaments: tournaments.tournaments,
          players: players.players,
          maps: maps?.maps ?? [],
        };
        return indexCache;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

function buildSections(
  index: SearchIndex | null,
  query: string,
  baseId: string
): Section[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const sections: Section[] = [];

  if (index) {
    const tournaments = (
      tokens.length > 0
        ? index.tournaments.filter((tournament) =>
            matches(tournamentHaystack(tournament), tokens)
          )
        : index.tournaments
    ).slice(0, tokens.length > 0 ? TOURNAMENT_RESULT_LIMIT : 4);
    if (tournaments.length > 0) {
      sections.push({
        id: `${baseId}-tournaments`,
        label: tokens.length > 0 ? "Tournaments" : "Featured Tournaments",
        items: tournaments.map((tournament) => ({
          kind: "tournament",
          key: `tournament:${tournament.slug}`,
          href: `/tournaments/${tournament.slug}`,
          tournament,
        })),
      });
    }

    if (tokens.length > 0) {
      const players = index.players
        .filter((player) => matches(playerHaystack(player), tokens))
        .slice(0, PLAYER_RESULT_LIMIT);
      if (players.length > 0) {
        sections.push({
          id: `${baseId}-players`,
          label: "Players & Teams",
          items: players.map((player) => ({
            kind: "player",
            key: `player:${player.slug}`,
            href: `/players/${player.slug}`,
            player,
          })),
        });
      }

      const maps = index.maps
        .filter((map) => matches(mapHaystack(map), tokens))
        .slice(0, MAP_RESULT_LIMIT);
      if (maps.length > 0) {
        sections.push({
          id: `${baseId}-maps`,
          label: "Maps",
          items: maps.map((map) => ({
            kind: "map",
            key: `map:${map.slug}`,
            href: `/maps/${map.slug}`,
            map,
          })),
        });
      }
    }
  }

  const games = GAME_LIST.filter((game) =>
    matches(
      [game.name, game.shortName, game.slug, game.genre].join(" ").toLowerCase(),
      tokens
    )
  );
  if (games.length > 0) {
    sections.push({
      id: `${baseId}-games`,
      label: "Game Hubs",
      items: games.map((game) => ({
        kind: "game",
        key: `game:${game.slug}`,
        href: `/games/${game.slug}`,
        game,
      })),
    });
  }

  const actions = QUICK_ACTIONS.filter((action) =>
    matches(`${action.label} ${action.hint} ${action.href}`.toLowerCase(), tokens)
  );
  if (actions.length > 0) {
    sections.push({
      id: `${baseId}-actions`,
      label: "Quick Actions",
      items: actions.map((action) => ({
        kind: "action",
        key: `action:${action.href}`,
        href: action.href,
        label: action.label,
        hint: action.hint,
      })),
    });
  }

  return sections;
}

function ResultItem({
  result,
  active,
  onHover,
  onNavigate,
}: {
  result: Result;
  active: boolean;
  onHover: () => void;
  onNavigate: () => void;
}) {
  const className = `flex items-center gap-3 px-4 py-2.5 ${
    active ? "bg-elevated" : ""
  }`;

  switch (result.kind) {
    case "tournament": {
      const { tournament } = result;
      const game = GAMES[tournament.game];
      const isLive = tournament.status === "live";
      const prize = formatPrize(tournament.prizePoolUsd);
      const meta = [
        formatDate(tournament.startDate),
        tournament.location,
        prize,
      ].filter(Boolean);
      return (
        <a
          href={result.href}
          data-active={active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate();
          }}
          onMouseMove={onHover}
          className={className}
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: game.accent }}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-chalk">
                {tournament.name}
              </span>
              {isLive && (
                <span className="inline-flex shrink-0 items-center rounded-full border border-crimson/40 bg-crimson/15 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#ff7a80]">
                  LIVE
                </span>
              )}
            </span>
            <span className="block truncate text-xs text-meta">{meta.join(" · ")}</span>
          </span>
          <TierBadge tier={tournament.tierEvaluation.tier} compact />
        </a>
      );
    }
    case "player": {
      const { player } = result;
      const detail = [player.fullName, player.team]
        .filter((value): value is string => Boolean(value) && value !== player.name)
        .join(" · ");
      const meta = [detail, player.countryName, player.region]
        .filter(Boolean)
        .join(" · ");
      return (
        <a
          href={result.href}
          data-active={active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate();
          }}
          onMouseMove={onHover}
          className={className}
        >
          <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-elevated text-xs font-semibold text-pewter">
            {localAvatarUrl(player.avatarUrl) ? (
              <Image
                src={localAvatarUrl(player.avatarUrl) ?? ""}
                alt=""
                width={28}
                height={28}
                className="size-full object-cover object-[50%_18%]"
              />
            ) : remoteAvatarUrl(player.avatarUrl) ? (
              <img
                src={remoteAvatarUrl(player.avatarUrl) ?? ""}
                alt=""
                referrerPolicy="no-referrer"
                className="size-full object-cover object-[50%_18%]"
              />
            ) : (
              player.name.charAt(0).toUpperCase()
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <CountryFlag
                code={player.country}
                size="xs"
                title={player.countryName}
              />
              <span className="truncate text-sm font-medium text-chalk">
                {player.name}
              </span>
            </span>
            <span className="block truncate text-xs text-meta">{meta}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">
            {GAMES[player.game].shortName}
          </span>
        </a>
      );
    }
    case "map": {
      const { map } = result;
      const meta = [map.category, ...map.modes].filter(Boolean).join(" · ");
      return (
        <a
          href={result.href}
          data-active={active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate();
          }}
          onMouseMove={onHover}
          className={className}
        >
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-elevated"
            style={{ borderColor: GAMES[map.game].accent, color: GAMES[map.game].accent }}
          >
            <MapIcon className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-medium text-chalk">
                {map.name}
              </span>
              {map.custom && (
                <span className="inline-flex shrink-0 rounded-full border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-amber uppercase">
                  Custom
                </span>
              )}
            </span>
            <span className="block truncate text-xs text-meta">{meta}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">
            {GAMES[map.game].shortName}
          </span>
        </a>
      );
    }
    case "game": {
      const { game } = result;
      return (
        <a
          href={result.href}
          data-active={active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate();
          }}
          onMouseMove={onHover}
          className={className}
        >
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: game.accent }}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-chalk">
              {game.name}
            </span>
            <span className="block truncate text-xs text-meta">{game.genre}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">
            {game.shortName}
          </span>
        </a>
      );
    }
    case "action":
      return (
        <a
          href={result.href}
          data-active={active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate();
          }}
          onMouseMove={onHover}
          className={className}
        >
          <Zap className="size-4 shrink-0 text-amber" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-chalk">
            {result.label}
          </span>
          <span className="shrink-0 font-mono text-xs text-meta">{result.href}</span>
        </a>
      );
  }
}

export function CommandSearch() {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcut, setShortcut] = useState("⌘K");

  useEffect(() => {
    setMounted(true);
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("Ctrl K");
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTextEntry(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (indexCache) {
      setIndex(indexCache);
      setStatus("ready");
      return;
    }
    setStatus("loading");
    loadIndex().then(
      (data) => {
        setIndex(data);
        setStatus("ready");
      },
      () => setStatus("error")
    );
  }, [open, attempt]);

  const sections = useMemo(
    () => buildSections(index, query, baseId),
    [index, query, baseId]
  );
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(flat.length - 1, 0)));
  }, [flat]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const navigate = (href: string) => {
    close();
    router.push(href);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((current) =>
          flat.length === 0 ? 0 : (current + 1) % flat.length
        );
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((current) =>
          flat.length === 0
            ? 0
            : (current - 1 + flat.length) % flat.length
        );
        break;
      case "Enter": {
        event.preventDefault();
        const result = flat[activeIndex];
        if (result) navigate(result.href);
        break;
      }
      case "Escape":
        event.preventDefault();
        close();
        break;
    }
  };

  const hasQuery = query.trim().length > 0;
  const showEmptyState =
    status === "ready" && hasQuery && flat.length === 0;

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-label="Search OpenBracket"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setOpen(true)}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-meta transition-colors hover:border-meta hover:text-chalk xl:h-auto xl:w-auto xl:min-w-[188px] xl:gap-2 xl:px-3 xl:py-2"
    >
      <Search className="size-4" aria-hidden="true" />
      <span className="hidden text-sm xl:inline">Search…</span>
      <kbd className="ml-auto hidden rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-meta xl:inline">
        {shortcut}
      </kbd>
    </button>
  );

  if (!mounted || !open) return trigger;

  let cursor = -1;

  return (
    <>
      {trigger}
      {createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-black/70 px-4 pt-[10vh] backdrop-blur-sm sm:px-6"
          onClick={close}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search OpenBracket"
            className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 shrink-0 text-meta" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={
                  flat[activeIndex] ? `${baseId}-${activeIndex}` : undefined
                }
                aria-label="Search tournaments, players, maps and games"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Search tournaments, players, maps, games…"
                autoComplete="off"
                spellCheck={false}
                className="h-14 w-full bg-transparent text-base text-chalk outline-none placeholder:text-meta"
              />
              {status === "loading" && (
                <Loader2
                  className="size-4 shrink-0 animate-spin text-meta motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <kbd className="hidden shrink-0 rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-meta sm:inline">
                Esc
              </kbd>
            </div>

            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Search results"
              className="max-h-[60vh] overflow-y-auto py-2"
            >
              {status === "error" && (
                <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
                  <AlertTriangle className="size-5 text-crimson" aria-hidden="true" />
                  <p className="text-sm text-pewter">
                    Couldn’t load the search index.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAttempt((value) => value + 1)}
                    className="rounded-md border border-line bg-elevated px-3 py-1.5 text-sm font-medium text-chalk transition-colors hover:border-meta"
                  >
                    Try again
                  </button>
                </div>
              )}
              {status === "loading" && hasQuery && (
                <p className="px-4 py-6 text-center text-sm text-pewter">
                  Searching tournaments, players, and maps…
                </p>
              )}
              {status === "ready" && !hasQuery && (
                <p className="px-4 py-3 text-sm text-pewter">
                  Type to search tournaments, players, and maps.
                </p>
              )}
              {showEmptyState && (
                <p className="px-4 py-10 text-center text-sm text-pewter">
                  No results for “{query.trim()}”.
                </p>
              )}

              {sections.map((section) => {
                const headingId = `${section.id}-heading`;
                return (
                  <div key={section.id} role="group" aria-labelledby={headingId}>
                    <p
                      id={headingId}
                      className="px-4 pt-3 pb-1.5 font-mono text-[11px] font-semibold tracking-wider text-meta uppercase"
                    >
                      {section.label}
                    </p>
                    <ul>
                      {section.items.map((result) => {
                        cursor += 1;
                        const itemIndex = cursor;
                        const active = itemIndex === activeIndex;
                        return (
                          <li
                            key={result.key}
                            id={`${baseId}-${itemIndex}`}
                            role="option"
                            aria-selected={active}
                          >
                            <ResultItem
                              result={result}
                              active={active}
                              onHover={() => setActiveIndex(itemIndex)}
                              onNavigate={() => navigate(result.href)}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>

            <footer className="flex items-center gap-4 border-t border-line px-4 py-2 text-xs text-meta">
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  ↑↓
                </kbd>
                Navigate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  ↵
                </kbd>
                Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  Esc
                </kbd>
                Close
              </span>
            </footer>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
