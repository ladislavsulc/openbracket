import { isTeam } from "./lineups";
import { entrantSlug, playerKey, rankedId } from "./aoe2/identity";
import { resolveCountryCode } from "./countries";
import { PLACEHOLDER_LABEL } from "./player-stats";
import {
  type BracketRound,
  type GameSlug,
  type Participant,
  type PlayerRecord,
} from "./types";

export interface EntrantMetadata {
  country?: string;
  team?: string;
  avatarUrl?: string;
}

type EnrichableTournament = {
  teamSize?: number;
  game: GameSlug;
  participants: Participant[];
  bracket: BracketRound[];
};

const normalizeName = (value: string): string => value.trim().toLowerCase();

function toCountryCode(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return resolveCountryCode(value) ?? value.trim().toUpperCase().slice(0, 8);
}

/**
 * Builds a lookup table from player name / slug / full name -> metadata
 * using players in the same game only.
 */
export function buildEntrantMetadataMap(
  game: GameSlug,
  players: readonly Pick<PlayerRecord, "slug" | "name" | "fullName" | "game" | "country" | "team" | "avatarUrl">[],
  extra?: ReadonlyMap<string, EntrantMetadata>
): Map<string, EntrantMetadata> {
  const map = new Map<string, EntrantMetadata>();

  const upsert = (key: string, meta: EntrantMetadata, overwrite: boolean) => {
    if (!key) return;
    const current = map.get(key);
    if (!current) {
      map.set(key, { ...meta });
      return;
    }
    map.set(key, {
      country: overwrite ? (meta.country ?? current.country) : (current.country ?? meta.country),
      team: overwrite ? (meta.team ?? current.team) : (current.team ?? meta.team),
      avatarUrl: overwrite ? (meta.avatarUrl ?? current.avatarUrl) : (current.avatarUrl ?? meta.avatarUrl),
    });
  };

  // Same-game players only so cross-game handle collisions (e.g. AoE2 Dark vs SC2 Dark)
  // never assign the wrong nationality.
  for (const player of players) {
    if (player.game !== game) continue;
    const meta: EntrantMetadata = {
      country: toCountryCode(player.country),
      team: player.team,
      avatarUrl: player.avatarUrl,
    };
    upsert(playerKey(player.name, game), meta, false);
    upsert(player.slug.toLowerCase(), meta, false);
    if (player.fullName) upsert(normalizeName(player.fullName), meta, false);
  }

  if (extra) {
    for (const [key, meta] of extra) {
      upsert(normalizeName(key), {
        country: toCountryCode(meta.country),
        team: meta.team,
        avatarUrl: meta.avatarUrl,
      }, false);
    }
  }

  return map;
}

/**
 * Fills missing `country` (and `team`/`avatarUrl` on participants) across a
 * tournament's participants and bracket entrants by:
 * 1. Normalizing existing country values (e.g. "Poland" -> "PL")
 * 2. Propagating countries between participants and bracket matches
 * 3. Looking up missing values from same-game OpenBracket players + optional extra map
 */
export function enrichTournamentEntrants<T extends EnrichableTournament>(
  tournament: T,
  players: readonly Pick<PlayerRecord, "slug" | "name" | "fullName" | "game" | "country" | "team" | "avatarUrl">[] = [],
  extra?: ReadonlyMap<string, EntrantMetadata>
): T {
  const lookup = isTeam(tournament) ? new Map<string, EntrantMetadata>() : buildEntrantMetadataMap(tournament.game, players, extra);

  const registerLocal = (label: string, country: string | undefined, team?: string) => {
    const clean = playerKey(label, tournament.game);
    if (!clean || PLACEHOLDER_LABEL.test(label)) return;
    const normalizedCountry = toCountryCode(country);
    if (!normalizedCountry && !team) return;
    const current = lookup.get(clean) ?? {};
    const merged: EntrantMetadata = {
      country: current.country ?? normalizedCountry,
      team: current.team ?? team,
      avatarUrl: current.avatarUrl,
    };
    lookup.set(clean, merged);
    const slug = entrantSlug(label, tournament.game);
    if (slug && !lookup.has(slug)) lookup.set(slug, merged);
  };

  for (const participant of tournament.participants) {
    if (participant.eventOnly || tournament.game === "aoe2" && rankedId(participant.profileUrl)) {
      // A local handle or ladder account must never inherit a professional player’s
      // image, team, or flag because the two handles happen to match.
      lookup.set(playerKey(participant.name, tournament.game), {});
    }
    registerLocal(participant.name, participant.country, participant.team);
  }
  for (const round of tournament.bracket) {
    for (const match of round.matches) {
      registerLocal(match.entrantA.label, match.entrantA.country);
      registerLocal(match.entrantB.label, match.entrantB.country);
    }
  }

  const resolve = (label: string): EntrantMetadata | undefined => {
    if (!label.trim() || PLACEHOLDER_LABEL.test(label)) return undefined;
    return lookup.get(playerKey(label, tournament.game)) ?? lookup.get(entrantSlug(label, tournament.game));
  };

  const participants = tournament.participants.map((participant) => {
    const found = resolve(participant.name);
    const country = toCountryCode(participant.country) ?? found?.country;
    const team = participant.team ?? found?.team;
    const avatarUrl = participant.avatarUrl ?? found?.avatarUrl;
    if (
      country === participant.country &&
      team === participant.team &&
      avatarUrl === participant.avatarUrl
    ) {
      return participant;
    }
    return {
      ...participant,
      ...(country ? { country } : {}),
      ...(team ? { team } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
    };
  });

  const bracket = tournament.bracket.map((round) => ({
    ...round,
    matches: round.matches.map((match) => {
      const aFound = resolve(match.entrantA.label);
      const bFound = resolve(match.entrantB.label);
      const aCountry = toCountryCode(match.entrantA.country) ?? aFound?.country;
      const bCountry = toCountryCode(match.entrantB.country) ?? bFound?.country;
      if (
        aCountry === match.entrantA.country &&
        bCountry === match.entrantB.country
      ) {
        return match;
      }
      return {
        ...match,
        entrantA: {
          ...match.entrantA,
          ...(aCountry ? { country: aCountry } : {}),
        },
        entrantB: {
          ...match.entrantB,
          ...(bCountry ? { country: bCountry } : {}),
        },
      };
    }),
  }));

  return {
    ...tournament,
    participants,
    bracket,
  };
}
