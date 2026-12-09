import {
  MAP_CATALOG,
  fallbackMapDescription,
  getCatalogMapBySlug,
  mapSlugFromName,
} from "@/lib/maps";
import type { GameSlug, Tier, TournamentRecord, TournamentStatus } from "@/lib/types";
import { listTournaments } from "./repository";

export interface MapTournamentAppearance {
  slug: string;
  name: string;
  game: GameSlug;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  tier: Tier;
  prizePoolUsd: number;
  location: string;
  isLan: boolean;
  mode?: string;
  note?: string;
  custom: boolean;
}

export interface MapRecord {
  slug: string;
  name: string;
  game: GameSlug;
  modes: string[];
  category: string;
  description: string;
  custom: boolean;
  notes: string[];
  tournamentCount: number;
  activeTournamentCount: number;
  sTierCount: number;
  totalPrizePoolUsd: number;
  tournaments: MapTournamentAppearance[];
}

const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};

function compareAppearances(a: MapTournamentAppearance, b: MapTournamentAppearance): number {
  const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (rank !== 0) return rank;
  const delta = a.startDate.localeCompare(b.startDate);
  return a.status === "upcoming" ? delta : -delta;
}

function aggregateMaps(tournaments: readonly TournamentRecord[]): MapRecord[] {
  interface Builder {
    slug: string;
    name: string;
    game: GameSlug;
    modes: Set<string>;
    notes: Set<string>;
    custom: boolean;
    tournaments: MapTournamentAppearance[];
  }

  const builders = new Map<string, Builder>();

  for (const tournament of tournaments) {
    for (const item of tournament.mapPool) {
      const cleanName = item.name.trim();
      if (!cleanName) continue;
      const slug = mapSlugFromName(cleanName);
      if (!slug) continue;

      const appearance: MapTournamentAppearance = {
        slug: tournament.slug,
        name: tournament.name,
        game: tournament.game,
        startDate: tournament.startDate,
        endDate: tournament.endDate,
        status: tournament.status,
        tier: tournament.computedTier,
        prizePoolUsd: tournament.prizePoolUsd,
        location: tournament.location,
        isLan: tournament.isLan,
        mode: item.mode,
        note: item.note,
        custom: Boolean(item.custom),
      };

      const existing = builders.get(slug);
      if (!existing) {
        builders.set(slug, {
          slug,
          name: cleanName,
          game: tournament.game,
          modes: new Set(item.mode ? [item.mode] : []),
          notes: new Set(item.note ? [item.note] : []),
          custom: Boolean(item.custom),
          tournaments: [appearance],
        });
      } else {
        if (item.mode) existing.modes.add(item.mode);
        if (item.note) existing.notes.add(item.note);
        if (item.custom) existing.custom = true;
        if (!existing.tournaments.some((entry) => entry.slug === tournament.slug)) {
          existing.tournaments.push(appearance);
        }
      }
    }
  }

  // Ensure curated catalog maps also exist even if no active tournament currently lists them.
  for (const catalog of MAP_CATALOG) {
    if (builders.has(catalog.slug)) continue;
    builders.set(catalog.slug, {
      slug: catalog.slug,
      name: catalog.name,
      game: catalog.game,
      modes: new Set([catalog.defaultMode]),
      notes: new Set(),
      custom: Boolean(catalog.custom),
      tournaments: [],
    });
  }

  const records: MapRecord[] = [];
  for (const builder of builders.values()) {
    const catalog = getCatalogMapBySlug(builder.slug);
    const orderedTournaments = [...builder.tournaments].sort(compareAppearances);
    const modes = [...builder.modes];
    if (modes.length === 0 && catalog?.defaultMode) {
      modes.push(catalog.defaultMode);
    }
    const custom = builder.custom || Boolean(catalog?.custom);
    const active = orderedTournaments.filter((entry) => entry.status !== "cancelled");

    records.push({
      slug: builder.slug,
      name: catalog?.name ?? builder.name,
      game: builder.game,
      modes,
      category: catalog?.category ?? (custom ? "Custom map" : modes[0] ?? "Competitive map"),
      description:
        catalog?.description ??
        fallbackMapDescription(builder.name, builder.game, modes[0], custom),
      custom,
      notes: [...builder.notes],
      tournamentCount: orderedTournaments.length,
      activeTournamentCount: orderedTournaments.filter(
        (entry) => entry.status === "live" || entry.status === "upcoming"
      ).length,
      sTierCount: active.filter((entry) => entry.tier === "S").length,
      totalPrizePoolUsd: active.reduce((sum, entry) => sum + entry.prizePoolUsd, 0),
      tournaments: orderedTournaments,
    });
  }

  return records.sort(
    (a, b) =>
      b.tournamentCount - a.tournamentCount ||
      a.name.localeCompare(b.name)
  );
}

export async function listMaps(filters?: {
  game?: GameSlug;
  search?: string;
}): Promise<MapRecord[]> {
  const tournaments = await listTournaments();
  let list = aggregateMaps(tournaments);

  if (filters?.game) {
    list = list.filter((entry) => entry.game === filters.game);
  }
  if (filters?.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (entry) =>
          entry.name.toLowerCase().includes(q) ||
          entry.slug.includes(q) ||
          entry.category.toLowerCase().includes(q) ||
          entry.modes.some((mode) => mode.toLowerCase().includes(q)) ||
          entry.tournaments.some((t) => t.name.toLowerCase().includes(q))
      );
    }
  }
  return list;
}

export async function getMapBySlug(slug: string): Promise<MapRecord | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  const tournaments = await listTournaments();
  return aggregateMaps(tournaments).find((entry) => entry.slug === normalized) ?? null;
}
