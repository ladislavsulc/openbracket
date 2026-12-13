import { getCatalogMapBySlug, mapSlugFromName, type MapCatalogEntry } from "@/lib/maps";
import type { MapPoolItem } from "@/lib/types";

export const maxPoolSize = 64;
export const mapDirectory = "/games/aoe2/maps";

export function readMapPool(value: string): MapCatalogEntry[] {
  const maps: MapCatalogEntry[] = [];
  const seen = new Set<string>();
  for (const slug of value.slice(0, 1600).split(",")) {
    const map = getCatalogMapBySlug(slug);
    if (!map || map.game !== "aoe2" || seen.has(map.slug)) continue;
    seen.add(map.slug);
    maps.push(map);
    if (maps.length === maxPoolSize) break;
  }
  return maps;
}
export function asPoolItem(map: MapCatalogEntry): MapPoolItem {
  return { name: map.name, mode: map.defaultMode, custom: map.custom };
}
export const poolParam = (maps: MapCatalogEntry[]) => maps.map((m) => m.slug).join(",");
export const poolLink = (maps: MapCatalogEntry[]) => mapDirectory + "?pool=" + poolParam(maps);
export const createWithPool = (maps: MapCatalogEntry[]) => "/studio?new=1&game=aoe2&pool=" + poolParam(maps);

// Treat a shared link as data. Never load a URL or overwrite hosts’ notes.
export function previewPool(text: string, current: MapPoolItem[]) {
  const value = text.trim();
  let incoming: string[];
  if (/^(?:\w+:|\/)/i.test(value)) {
    const link = URL.canParse(value, "https://openbrackets.org")
      ? new URL(value, "https://openbrackets.org")
      : null;
    const valid =
      link && ["http:", "https:"].includes(link.protocol) && link.pathname.replace(/\/$/, "") === mapDirectory;
    incoming = valid ? (link.searchParams.get("pool") ?? "").split(",") : [value];
  } else incoming = value.split(/[\n,;]+/);
  const known = new Set(current.map((m) => mapSlugFromName(m.name)));
  const add: MapPoolItem[] = [],
    unknown: string[] = [];
  let duplicate = 0;
  for (const raw of incoming) {
    if (!raw.trim()) continue;
    const slug = mapSlugFromName(raw);
    const map = getCatalogMapBySlug(slug);
    if (!map || map.game !== "aoe2") unknown.push(raw.trim());
    else if (known.has(slug)) duplicate++;
    else {
      known.add(slug);
      add.push(asPoolItem(map));
    }
  }
  return { add, unknown, duplicate, over: current.length + add.length > maxPoolSize };
}
