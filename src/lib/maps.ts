import { maps as additionalMaps, terrains } from "./aoe2/maps";
import { GAMES } from "./games";
import type { GameSlug } from "@/lib/types";

export interface MapCatalogEntry {
  slug: string;
  name: string;
  game: GameSlug;
  defaultMode: string;
  category: string;
  description: string;
  custom?: boolean;
}

/**
 * Canonical URL slug for a map name (`"Vítkov Ridge"` → `"vitkov-ridge"`).
 */
export function mapSlugFromName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const RAW_CATALOG: readonly Omit<MapCatalogEntry, "slug">[] = [
  // ─── Age of Empires II ───
  {
    name: "Arabia",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    description:
      "The cornerstone open land map of competitive Age of Empires II. Sparse forests, exposed gold and stone hills, and short rush distances reward early Feudal aggression, tight walling, and map control.",
  },
  {
    name: "Arena",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Closed land",
    description:
      "Each player begins safely inside a ring of stone walls, shifting the focus toward Fast Castle builds, relic control in the center, siege pushes, and booming late-game compositions.",
  },
  {
    name: "Acropolis",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    description:
      "Players spawn atop rocky plateaus with limited woodlines while extra gold and stone lie in the lowlands below, rewarding hill control and forward military pressure.",
  },
  {
    name: "African Clearing",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Nomad / Hybrid",
    description:
      "A nomadic desert start scattered with fertile ponds full of shore fish and huntable wildlife, creating chaotic Dark Age scouting, dock timings, and scrappy Castle Age skirmishes.",
  },
  {
    name: "Arabian Desert",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    description:
      "An arid, fast-paced open land battleground with thin woodlines and wide flanking lanes that favor mobile cavalry, archers, and relentless raiding.",
  },
  {
    name: "Black Forest",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Closed land",
    description:
      "Dense impassable woods split the map into narrow choke points, encouraging early villager fights for wall placement followed by massive Imperial Age siege and trade wars.",
  },
  {
    name: "Enclosed",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Semi-closed land",
    description:
      "Players start nestled inside a horseshoe of dense trees with a single narrow exit into an open center rich with extra gold and relics.",
  },
  {
    name: "Fortress",
    game: "aoe2",
    defaultMode: "Regicide",
    category: "Closed land",
    description:
      "A fortified starting base complete with stone walls, towers, houses, and a starting Castle in Regicide play, enabling rapid economic scaling and unique-unit strategies.",
  },
  {
    name: "Four Lakes",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Hybrid",
    description:
      "Four corner lakes provide high-value fish economies alongside an open land center, testing multitasking across early dock battles and Feudal land raids.",
  },
  {
    name: "Gold Rush",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Center-resource land",
    description:
      "A massive gold deposit dominates the center of the map, creating intense mid-game races to fortify the hill and starve the opponent of late-game gold.",
  },
  {
    name: "Hideout",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Semi-closed land",
    description:
      "Palisade walls and tight forest corridors shelter each base early on, inviting aggressive Feudal tower rushes, Castle drops, or greedy fast booms.",
  },
  {
    name: "Lombardia",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    description:
      "Rolling hills and compact forward resources define this classic tournament map, often played with clustered starts that spark rapid early engagements.",
  },
  {
    name: "Mediterranean",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Hybrid",
    description:
      "A central inland sea divides the battlefield with land bridges on both flanks, balancing galley control and fishing booms against land counter-attacks.",
  },
  {
    name: "Migration",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Water / Hybrid",
    description:
      "Starting islands quickly run dry of wood and gold, forcing players to win water and transport villagers onto the resource-rich central mainland.",
  },
  {
    name: "Rampart",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Semi-closed land",
    description:
      "Elevated ridges and natural chokepoints frame a contested middle ground, rewarding map control, siege positioning, and disciplined transitions.",
  },
  {
    name: "Steppe",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Nomad / Open",
    description:
      "A nomadic open plains start abundant in deer and horses, rewarding fast Town Center placement, mobile scout/cavalry play, and wide-angle raids.",
  },
  {
    name: "Vítkov Ridge",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Custom tournament map",
    custom: true,
    description:
      "Capture Žižka’s hilltop fortress for vision and a steady supply of gold. The two Fortified Outposts speed up friendly units nearby, including villagers working the mines.",
  },
  {
    name: "Basmo",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Closed land",
    custom: true,
    description:
      "Two stone compounds flank a wooded hill. One protects your Town Center, while the other secures a forest and eight tiles of stone.",
  },
  {
    name: "Double Meadow",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    custom: true,
    description:
      "Each player starts with two hilltop Town Centers. Five relics sit in the central pond, and villagers can fish in the corners.",
  },
  {
    name: "Drumlin",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Closed land",
    custom: true,
    description:
      "Fortified palisades shelter four starting farms on a hill. Cross the shallow stream to reach the pine forest, or fish along the way.",
  },
  {
    name: "Le Grand Fosse",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Closed land",
    custom: true,
    description:
      "A rocky ditch divides the palisaded village. Villagers can fish along its banks, but docks cannot be built there. Four Roman camps guard gold and relics.",
  },
  {
    name: "Mauerfall",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Open land",
    custom: true,
    description:
      "Gaps in the central wall open routes into each player’s base. Every stone mine lies along the divide, so securing a crossing also protects your stone supply.",
  },
  {
    name: "Shorelines",
    game: "aoe2",
    defaultMode: "Random Map",
    category: "Water",
    custom: true,
    description:
      "Both players get an accelerated start on the bay. Protect your fishing fleet and watch the island shallows for raiders.",
  },

  ...additionalMaps.map(([name, layout, description]) => ({
    name, game: "aoe2" as const, defaultMode: "Random Map", category: terrains[layout], description,
  })),

  // ─── Counter-Strike 2 ───
  {
    name: "Ancient",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "Mesoamerican ruins anchored by fast mid fights, deep cave splits into B, and structured utility battles around Donut and A Main.",
  },
  {
    name: "Anubis",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "A canal-linked T-leaning defusal map built around tight Mid-to-B Connector control and explosive A site executes.",
  },
  {
    name: "Dust2",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "Counter-Strike's most iconic arena, defined by Long A duels, Catwalk splits, Mid doors AWPing, and rapid B site retakes.",
  },
  {
    name: "Inferno",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "Tight corridors around Banana, Apartments, and Brackets make utility conservation and late-round executes decisive on both bombsites.",
  },
  {
    name: "Mirage",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "The quintessential balanced three-lane Counter-Strike map where Mid control unlocks rapid Connector splits, Palace hits, and crisp A retakes.",
  },
  {
    name: "Nuke",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "A vertically stacked nuclear facility featuring Outside smoke walls, Secret lurks, Ramp control, and fast Heaven/Vent rotations.",
  },
  {
    name: "Overpass",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "Sprawling elevation changes from Connector and Bathrooms to Monster and Water reward proactive CT info plays and layered T fakes.",
  },
  {
    name: "Train",
    game: "cs2",
    defaultMode: "Active Duty",
    category: "Bomb defusal",
    description:
      "Long A yard sightlines, tight Ivy lurks, and explosive B Upper/Lower hits make Train a premier showcase for AWPers and coordinated utility.",
  },

  // ─── VALORANT ───
  {
    name: "Abyss",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "A cliffside tactical map with zero boundary walls, vertical jump-ups, and hazardous drop zones rewarding movement agents and mid control.",
  },
  {
    name: "Ascent",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "An open Italian courtyard centered on Mid Market and Tree control, with destructible site doors that shape post-plant holds.",
  },
  {
    name: "Bind",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "No traditional Mid lane — instead, two one-way teleporters let teams chain rapid fakes and flank rotations between Showers, Hookah, and Lamps.",
  },
  {
    name: "Corrode",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "Layered industrial lanes and tight mid connectors reward double-controller utility, disciplined defaults, and fast site retakes.",
  },
  {
    name: "Haven",
    game: "valorant",
    defaultMode: "Competitive",
    category: "3-site map",
    description:
      "VALORANT's signature three-site battlefield (A, B, C) stretching defenders thin across Garage, Long C, and Sewers.",
  },
  {
    name: "Lotus",
    game: "valorant",
    defaultMode: "Competitive",
    category: "3-site map",
    description:
      "Three bombsites linked by rotating stone doors and a breakable A-to-B wall, rewarding fast A Rubble control and late-round pivots.",
  },
  {
    name: "Pearl",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "An underwater three-lane map featuring long B Ramp duels and a tangled Art/Mid Connector network suited to methodical defaults.",
  },
  {
    name: "Split",
    game: "valorant",
    defaultMode: "Competitive",
    category: "2-site map",
    description:
      "Elevated Ropes, B Heaven, and tight A Ramps create claustrophobic vertical fights where Mid control dictates every round.",
  },

  // ─── Dota 2 ───
  {
    name: "Captains Mode",
    game: "dota2",
    defaultMode: "5v5 Competitive",
    category: "Tournament format",
    description:
      "The standard competitive Dota 2 draft and battlefield mode featuring alternating hero picks and bans on the three-lane Ancient map.",
  },
];

export const MAP_CATALOG: readonly MapCatalogEntry[] = RAW_CATALOG.map((entry) => ({
  ...entry,
  slug: mapSlugFromName(entry.name),
}));

const CATALOG_BY_SLUG = new Map<string, MapCatalogEntry>(
  MAP_CATALOG.map((entry) => [entry.slug, entry])
);

export function getCatalogMapBySlug(slug: string): MapCatalogEntry | null {
  return CATALOG_BY_SLUG.get(slug.trim().toLowerCase()) ?? null;
}

export function fallbackMapDescription(
  name: string,
  game: GameSlug,
  mode?: string,
  custom?: boolean
): string {
  const gameName = GAMES[game].name;
  const kind = custom ? "custom tournament map" : "competitive map";
  const modeClause = mode ? ` played in ${mode}` : "";
  return `${name} is a ${kind} in ${gameName}${modeClause}, tracked across OpenBracket tournament map pools.`;
}
