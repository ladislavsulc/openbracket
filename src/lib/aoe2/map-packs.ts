import { getCatalogMapBySlug, mapSlugFromName } from "../maps";
import type { TournamentInput } from "../types";
import { asPoolItem } from "./map-pool";

// Order, terrain and sample layouts from king-of-europe/src/lib/map-pool.ts.
// The pack is specific to this edition, including its versions of the DE maps.
const winterMaps = new Map([
  ["vitkov-ridge", "Open land · Ridge fortress"],
  ["arabian-desert", "Open desert"],
  ["basmo", "Closed · Twin fortresses"],
  ["double-meadow", "Open · Dual Town Centers"],
  ["drumlin", "Closed · Hilltop fort"],
  ["le-grand-fosse", "Closed · Divided village"],
  ["mauerfall", "Open · Divided road"],
  ["shorelines", "Water · Bay and island"],
  ["thames", "Water · River crossing"],
]);

export const kingOfEuropeMapPool = Array.from(winterMaps, ([slug, note]) => {
  const map = getCatalogMapBySlug(slug);
  if (map?.game !== "aoe2") throw new Error("Missing King of Europe map: " + slug);
  return { ...asPoolItem(map), note };
});

export function tournamentMapPack(t: Pick<TournamentInput, "game" | "slug" | "mapPool">) {
  if (t.game !== "aoe2" || t.slug !== "king-of-europe-2027") return;
  if (!t.mapPool.length || !t.mapPool.every((map) => winterMaps.has(mapSlugFromName(map.name)))) return;
  return {
    name: "King of Europe Maps by TWest6709",
    url: "https://www.ageofempires.com/mods/details/615693/",
    preview: (name: string) => `/images/tournaments/king-of-europe-2027/${mapSlugFromName(name)}.png`,
  };
}
