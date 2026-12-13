import { eventFixtures, type Fixture } from "./fixture-index";
import { isTeam } from "../lineups";
import { asNative, type CalendarEntry } from "./calendar";
import { reviewedEloId, eloBySlug, entrantSlug, playerKey, profilePath, rankedId } from "./identity";
import type { PublicProfile } from "../profile-contribution";
import type { TournamentRecord } from "@/lib/types";

export interface LocalMatch {
  event: string;
  a: number;
  b: number;
  scoreA: number;
  scoreB: number;
  winner?: number;
  round: string;
  bestOf?: number;
  playAll?: boolean;
  decision?: "admin" | "forfeit";
  matchId?: string;
  unscored?: boolean;
  day?: string;
}
export interface OtherMatch extends Omit<LocalMatch, "a" | "b" | "winner"> {
  left: { id?: number; name: string; href: string };
  right: { id?: number; name: string; href: string };
  winner?: "left" | "right";
}
export interface LocalIndex {
  events: CalendarEntry[];
  fixtures?: Fixture[];
  matches: LocalMatch[];
  other?: OtherMatch[];
  profiles?: PublicProfile[];
}

export type StoredProfile = {
  slug: string;
  name: string;
  country: string;
  team: string | null;
  linksJson: string;
};
export function publicProfiles(records: StoredProfile[]): PublicProfile[] {
  return records.map(({ slug, name, country, team, linksJson }) => {
    let links: { lineupIds?: string[]; rankedId?: number; sourceUrl?: string } = {};
    try {
      links = JSON.parse(linksJson) || {};
    } catch {
      /* Older records may have no links. */
    }
    return {
      slug,
      name,
      country,
      team: team ?? undefined,
      archiveId: reviewedEloId(slug),
      lineupIds: links.lineupIds,
      rankedId: links.rankedId,
      reviewed: links.sourceUrl ? true : undefined,
    };
  });
}

// Only ID-linked or reviewed competitors are eligible for player-vs-player records.
export function localIndex(tournaments: TournamentRecord[], stored?: StoredProfile[]): LocalIndex {
  const events: CalendarEntry[] = [];
  const fixtures: Fixture[] = [];
  const matches: LocalMatch[] = [];
  const other: OtherMatch[] = [];
  for (const t of tournaments) {
    if (t.game !== "aoe2") continue;
    const event = asNative(t);
    events.push(event);
    fixtures.push(...eventFixtures(t, event));
    const ids = new Map<string, number>();
    const teams = isTeam(t);
    const profiles = new Map(t.participants.map((p) => [playerKey(p.name, t.game), p.profileUrl]));
    const separate = new Set<string>();
    for (const p of teams ? [] : t.participants) {
      if (p.eventOnly || rankedId(p.profileUrl)) {
        separate.add(playerKey(p.name, "aoe2"));
        continue;
      }
      const explicit = Number(p.profileUrl?.match(/^\/games\/aoe2\/players\/(\d+)$/)?.[1]);
      const id = explicit || eloBySlug.get(entrantSlug(p.name, "aoe2"));
      if (id) ids.set(playerKey(p.name, "aoe2"), id);
    }
    const resolve = (label: string) => {
      const key = playerKey(label, "aoe2");
      return teams || separate.has(key) ? undefined : ids.get(key) || eloBySlug.get(entrantSlug(label, "aoe2"));
    };
    for (const round of t.bracket) {
      for (const match of round.matches) {
        const { entrantA, entrantB } = match;
        const a = resolve(entrantA.label);
        const b = resolve(entrantB.label);
        if (
          match.status !== "completed" ||
          (!match.ruling && (entrantA.score == null || entrantB.score == null)) ||
          !entrantA.label ||
          !entrantB.label ||
          (a && a === b)
        )
          continue;
        const timestamp = Date.parse(match.scheduledAt ?? "");
        const info = {
          event: event.href,
          scoreA: entrantA.score ?? 0,
          scoreB: entrantB.score ?? 0,
          round: round.title,
          matchId: match.id,
          playAll: match.playAll,
          decision: match.ruling?.type,
          unscored: entrantA.score == null ? true : undefined,
          bestOf: match.bestOf,
          day:
            match.playedOn ??
            (Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : undefined),
        };
        if (a && b) {
          matches.push({ ...info, a, b, winner: entrantA.winner ? a : entrantB.winner ? b : undefined });
        } else {
          const side = (name: string, id?: number) => {
            const profile = teams ? undefined : profiles.get(playerKey(name, t.game));
            return {
              id,
              name,
              href: id
                ? "/games/aoe2/players/" + id
                : rankedId(profile)
                  ? profilePath(name, t.game, profile)
                  : event.href + "#participants",
            };
          };
          other.push({
            ...info,
            left: side(entrantA.label, a),
            right: side(entrantB.label, b),
            winner: entrantA.winner ? "left" : entrantB.winner ? "right" : undefined,
          });
        }
      }
    }
  }
  return { events, fixtures, matches, other, ...(stored ? { profiles: publicProfiles(stored) } : {}) };
}
