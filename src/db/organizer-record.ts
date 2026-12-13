import type { GameSlug, OrganizerRecord, TournamentRecord } from "../lib/types";
import { parseJson } from "./tournament-record";
import type { organizers } from "./schema";

type HostRow = typeof organizers.$inferSelect;
export function toOrganizer(row: HostRow): OrganizerRecord {
  return {
    slug: row.slug,
    name: row.name,
    handle: row.handle,
    role: row.role,
    bio: row.bio,
    verified: !!row.verified,
    verifiedReason: row.verifiedReason,
    website: row.website ?? undefined,
    discord: row.discord ?? undefined,
    twitch: row.twitch ?? undefined,
    x: row.x ?? undefined,
    games: parseJson<GameSlug[]>(row.gamesJson, []),
    createdAt: row.createdAt,
  };
}

export type HostedEvent = Pick<
  TournamentRecord,
  | "slug"
  | "game"
  | "name"
  | "organizerSlug"
  | "verifiedOrganizer"
  | "startDate"
  | "endDate"
  | "status"
  | "participantCount"
  | "updatedAt"
> & { entrants: number; scheduleSlots: number; rounds: number };
export type OrganizerDirectory = { organizers: OrganizerRecord[]; tournaments: HostedEvent[] };

export function organizerDirectory(people: HostRow[], events: HostedEvent[]): OrganizerDirectory {
  return {
    organizers: people.map(toOrganizer),
    tournaments: events.map((row) => ({ ...row, verifiedOrganizer: !!row.verifiedOrganizer })),
  };
}
