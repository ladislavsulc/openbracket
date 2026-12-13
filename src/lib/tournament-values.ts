export const GAME_SLUGS = ["aoe2", "sc2", "cs2", "dota2", "valorant"] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

export const TIERS = ["S", "A", "B", "C", "Community"] as const;
export type Tier = (typeof TIERS)[number];

export const TOURNAMENT_FORMATS = [
  "single-elimination",
  "double-elimination",
  "swiss-playoffs",
  "round-robin",
  "groups-playoffs",
] as const;
export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number];

export const QUALIFICATION_MODELS = ["open-qualifier", "mixed", "invitational"] as const;
export type QualificationModel = (typeof QUALIFICATION_MODELS)[number];

export const TOURNAMENT_STATUSES = ["upcoming", "live", "completed", "cancelled"] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
