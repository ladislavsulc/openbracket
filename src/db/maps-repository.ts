import { listTournaments } from "./repository";
import { mapList, aggregateMaps, type MapFilters, type MapRecord } from "./map-record";
export type { MapRecord, MapTournamentAppearance } from "./map-record";

export async function listMaps(filters?: MapFilters): Promise<MapRecord[]> {
  return mapList(await listTournaments(), filters);
}

export async function getMapBySlug(slug: string): Promise<MapRecord | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  const tournaments = await listTournaments();
  return aggregateMaps(tournaments).find((entry) => entry.slug === normalized) ?? null;
}
