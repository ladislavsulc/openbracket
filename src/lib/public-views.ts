import type { ExplorerItem } from "./home-items";
import type { GameSlug, PlayerRecord, RevisionRecord, TournamentRecord } from "./types";
import type { MapRecord } from "../db/map-record";
import type { PlayerTournamentAppearance } from "../db/player-record";
import type { CalendarEntry } from "./aoe2/calendar";
import type { directoryData } from "./player-directory";

// On Cloudflare these props can also be supplied by a small read-only Worker
// between an organizer edit and the next prerender of the public pages.
export type PublicViews = {
  tournament: {
    tournament: TournamentRecord;
    revisions: RevisionRecord[];
    coverage?: { id: number; recorded?: number };
  };
  embed: { tournament: TournamentRecord; query: { theme?: string; hideHeader?: string } };
  player: { player: PlayerRecord; history: PlayerTournamentAppearance[]; allPlayers: PlayerRecord[] };
  map: { map: MapRecord; related: MapRecord[] };
  maps: { maps: MapRecord[] };
  players: ReturnType<typeof directoryData>;
  game: { tournaments: TournamentRecord[]; slug: GameSlug };
  home: { items: ExplorerItem[] };
  aoe2: { local: CalendarEntry[] };
};

export type ViewName = keyof PublicViews;

export type PageData<K extends ViewName> = {
  view: K;
  today: string;
  title?: string;
  description?: string;
  canonical?: string;
  image?: { url: string; alt: string };
  props: PublicViews[K];
};

export const RELATED_MAP_LIMIT = 8;
