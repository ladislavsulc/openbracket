"use client";

import type { RankedHit } from "@/lib/aoe2/ranked-search";
import { loadCatalog, searchCatalog, type Catalog } from "@/lib/aoe2/client";
import { archiveProfile, archiveEvent, reviewedEloId } from "@/lib/aoe2/identity";
import { reviewedEventId } from "@/lib/aoe2/calendar";
import { CountryFlag } from "@/components/ui/country-flag";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { TierBadge } from "@/components/ui/tier-badge";
import type { MapRecord } from "@/db/maps-repository";
import { GAMES, GAME_LIST, type GameConfig } from "@/lib/games";
import type { PublicTournament } from "@/lib/integrations/external-sync";
import type { PlayerRecord } from "@/lib/types";
import { ArrowRight, BookOpen, Castle, Shield, Trophy, UserRound, UsersRound } from "lucide-react";
import Image from "next/image";
const TOURNAMENT_RESULT_LIMIT = 8;
const PLAYER_RESULT_LIMIT = 8;
const MAP_RESULT_LIMIT = 8;

const QUICK_ACTIONS = [
  { href: "/games/aoe2/players", label: "AoE2 tournament rankings", hint: "Players" },
  { href: "/games/aoe2/ladder", label: "AoE2 ranked ladders", hint: "Matchmaking" },
  { href: "/games/aoe2/stats/teams", label: "AoE2 team game stats", hint: "2v2, 3v3 & 4v4" },
  { href: "/games/aoe2/stats", label: "AoE2 ranked statistics", hint: "Win rates & matchups" },
  { href: "/games/aoe2/tournaments/series", label: "AoE2 tournament series", hint: "Champions & editions" },
  { href: "/games/aoe2/tournaments", label: "AoE2 tournament archive", hint: "Calendar" },
  { href: "/games/aoe2/civilizations/compare", label: "Compare civilizations", hint: "AoE2" },
  { href: "/games/aoe2/draft", label: "Draft maps and civilizations", hint: "AoE2 picks and bans" },
  { href: "/games/aoe2/tech-tree/compare", label: "Compare units, upgrades & costs", hint: "AoE2" },
  { href: "/games/aoe2/tech-tree", label: "Tech tree, units & buildings", hint: "AoE2" },
  { href: "/games/aoe2/players/compare", label: "Compare players", hint: "AoE2" },
  { href: "/games/aoe2/schedule", label: "AoE2 match schedule", hint: "Start times & streams" },
  { href: "/games/aoe2/results", label: "AoE2 series results", hint: "Scores" },
  { href: "/games/aoe2/following", label: "Following · Saved players & events", hint: "AoE2" },
  { href: "/games/aoe2/countries", label: "AoE2 countries and regions", hint: "Players & rankings" },
  {
    href: "/games/aoe2/teams/history",
    label: "AoE2 team event archive",
    hint: "Team results and historical rosters",
  },
  { href: "/games/aoe2/teams", label: "AoE2 teams", hint: "Rosters" },
  { href: "/games/aoe2/coverage", label: "Suggest a correction", hint: "AoE2" },
  { href: "/games/aoe2/updates", label: "Patch notes and updates", hint: "AoE2" },
  { href: "/studio", label: "Create a tournament", hint: "Studio" },
  { href: "/studio/players/new", label: "Add or edit a player", hint: "Studio" },
  { href: "/studio/community/edits", label: "My contributions", hint: "Studio" },
  { href: "/import", label: "Import a tournament", hint: "Import" },
  { href: "/rules", label: "Tier & visibility rules", hint: "Rules" },
  { href: "/organizers#directory", label: "Browse organizers", hint: "Organizers" },
  { href: "/organizers", label: "My tournaments and drafts", hint: "Studio" },
  { href: "/api-docs", label: "API reference", hint: "API Docs" },
] as const;

export interface SearchIndex {
  tournaments: PublicTournament[];
  players: PlayerRecord[];
  maps: MapRecord[];
  aoe2: Catalog | null;
  partial: boolean;
}

type Result =
  | { kind: "ranked"; key: string; href: string; account: RankedHit }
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
  return [map.name, map.slug, map.category, ...map.modes, map.game, GAMES[map.game].name]
    .join(" ")
    .toLowerCase();
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error(`Request to ${url} failed with status ${response.status}.`);
  }
  return (await response.json()) as T;
}

export function loadIndex(): Promise<SearchIndex> {
  if (indexCache) return Promise.resolve(indexCache);
  if (!inflight) {
    inflight = Promise.all([
      loadCatalog().catch(() => null),
      fetchJson<{ tournaments: PublicTournament[] }>("/api/v1/tournaments").catch(() => null),
      fetchJson<{ players: PlayerRecord[] }>("/api/v1/players").catch(() => null),
      fetchJson<{ maps: MapRecord[] }>("/api/v1/maps").catch(() => null),
    ])
      .then(([aoe2, tournaments, players, maps]) => {
        if (!aoe2 && !tournaments && !players && !maps) throw new Error("Search is temporarily unavailable");
        const result = {
          aoe2,
          tournaments: tournaments?.tournaments ?? [],
          players: players?.players ?? [],
          maps: maps?.maps ?? [],
          partial: !aoe2 || !tournaments || !players || !maps,
        };
        // Reopening search retries a failed index, while keeping the rest usable.
        if (!result.partial) indexCache = result;
        return result;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function buildSections(
  index: SearchIndex | null,
  query: string,
  baseId: string,
  ranked?: RankedHit[],
): Section[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const sections: Section[] = [];

  if (index) {
    const tournaments = (
      tokens.length > 0
        ? index.tournaments.filter((tournament) => matches(tournamentHaystack(tournament), tokens))
        : index.tournaments
    ).slice(0, tokens.length > 0 ? TOURNAMENT_RESULT_LIMIT : 4);
    const linked = new Set<string>();
    for (const tournament of tournaments) {
      const id = tournament.game === "aoe2" && reviewedEventId(tournament);
      if (id) linked.add(archiveEvent(id));
    }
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
      const playerHref = (player: PlayerRecord) => {
        const id = player.game === "aoe2" && reviewedEloId(player.slug);
        return id ? archiveProfile(id) : "/players/" + player.slug;
      };
      for (const player of players) linked.add(playerHref(player));
      if (players.length > 0) {
        sections.push({
          id: `${baseId}-players`,
          label: "Players & Teams",
          items: players.map((player) => ({
            kind: "player",
            key: `player:${player.slug}`,
            href: playerHref(player),
            player,
          })),
        });
      }

      if (index.aoe2) {
        const hits = searchCatalog(index.aoe2, query, 16)
          .filter((hit) => !linked.has(hit.href))
          .slice(0, 8);
        if (hits.length) {
          sections.push({
            id: baseId + "-aoe2",
            label: "Age of Empires II",
            items: hits.map((hit) => ({
              kind: "action",
              key: "archive:" + hit.href,
              ...hit,
            })),
          });
        }
      }

      const maps = index.maps.filter((map) => matches(mapHaystack(map), tokens)).slice(0, MAP_RESULT_LIMIT);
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
    matches([game.name, game.shortName, game.slug, game.genre].join(" ").toLowerCase(), tokens),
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
    matches(`${action.label} ${action.hint} ${action.href}`.toLowerCase(), tokens),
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

  if (ranked?.length && tokens.length) {
    const shown = new Set(sections.flatMap((section) => section.items.map((item) => item.href)));
    const items = ranked.filter((account) => !shown.has(account.href));
    if (items.length)
      sections.push({
        id: baseId + "-ranked",
        label: "DE accounts · All ladders",
        items: items.map((account) => ({
          kind: "ranked",
          key: "ranked:" + account.id,
          href: account.href,
          account,
        })),
      });
  }
  if (query.trim() && tokens.length && !actions.some((action) => action.href === "/games/aoe2/ladder")) {
    sections.push({
      id: baseId + "-ladder",
      label: "Ranked matchmaking",
      items: [
        {
          kind: "action",
          key: "ladder-search",
          href: "/games/aoe2/ladder?q=" + encodeURIComponent(query.trim().slice(0, 100)),
          label: "Search the AoE2 ladder",
          hint: "Handle or ID",
        },
      ],
    });
  }
  return sections;
}

export function ResultItem({
  result,
  optionId,
  active,
  onHover,
  onNavigate,
}: {
  result: Result;
  optionId: string;
  active: boolean;
  onHover: () => void;
  onNavigate: () => void;
}) {
  const className = `flex items-center gap-3 px-4 py-2.5 ${active ? "bg-elevated" : ""}`;

  const option = {
    role: "option",
    id: optionId,
    "aria-selected": active,
    tabIndex: -1,
    onClick(event: React.MouseEvent<HTMLAnchorElement>) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      onNavigate();
    },
  };
  switch (result.kind) {
    case "ranked": {
      const account = result.account;
      const { board, rank } = account.ranks[0];
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
          <span className="grid size-8 shrink-0 place-items-center rounded border border-line bg-ground">
            {account.country ? (
              <CountryFlag code={account.country} decorative={false} />
            ) : (
              <UserRound size={15} aria-hidden />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <bdi className="block truncate text-sm font-medium text-chalk">{account.handle}</bdi>
            <span className="block truncate text-xs text-pewter">
              {board.label} · #{rank}
              {account.ranks.length > 1 ? " +" + (account.ranks.length - 1) : ""}
            </span>
          </span>
          <span className="shrink-0 text-xs tabular-nums text-pewter">DE #{account.id}</span>
        </a>
      );
    }
    case "tournament": {
      const { tournament } = result;
      const game = GAMES[tournament.game];
      const isLive = tournament.status === "live";
      const prize = formatPrize(tournament.prizePoolUsd);
      const meta = [formatDate(tournament.startDate), tournament.location, prize].filter(Boolean);
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: game.accent }}
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-chalk">{tournament.name}</span>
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
      const meta = [detail, player.countryName, player.region].filter(Boolean).join(" · ");
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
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
              <CountryFlag code={player.country} size="xs" title={player.countryName} />
              <span className="truncate text-sm font-medium text-chalk">{player.name}</span>
            </span>
            <span className="block truncate text-xs text-meta">{meta}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">{GAMES[player.game].shortName}</span>
        </a>
      );
    }
    case "map": {
      const { map } = result;
      const meta = [map.category, ...map.modes].filter(Boolean).join(" · ");
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
          <MapThumbnail slug={map.slug} name={map.name} game={map.game} custom={map.custom} variant="thumb" />
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-medium text-chalk">{map.name}</span>
              {map.custom && (
                <span className="inline-flex shrink-0 rounded-full border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-amber uppercase">
                  Custom
                </span>
              )}
            </span>
            <span className="block truncate text-xs text-meta">{meta}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">{GAMES[map.game].shortName}</span>
        </a>
      );
    }
    case "game": {
      const { game } = result;
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: game.accent }}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-chalk">{game.name}</span>
            <span className="block truncate text-xs text-meta">{game.genre}</span>
          </span>
          <span className="shrink-0 font-mono text-xs text-pewter">{game.shortName}</span>
        </a>
      );
    }
    case "action": {
      const Icon = result.hint.startsWith("Player")
        ? UserRound
        : result.hint === "Team"
          ? UsersRound
          : result.hint.endsWith("tournament")
            ? Trophy
            : result.hint === "Civilization"
              ? Shield
              : result.hint === "Building"
                ? Castle
                : ["Technology", "Unit"].includes(result.hint)
                  ? BookOpen
                  : ArrowRight;
      return (
        <a href={result.href} data-active={active} {...option} onMouseMove={onHover} className={className}>
          <Icon className="size-4 shrink-0 text-amber" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-chalk">{result.label}</span>
          <span className="shrink-0 font-mono text-xs text-pewter">{result.hint}</span>
        </a>
      );
    }
  }
}
