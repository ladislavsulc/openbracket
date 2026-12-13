import type { PlayerRecord } from "@/lib/types";
import { getCountryName, regionFromCountryCode } from "@/lib/countries";
import { combineCalendar, EO, period, searchText, type CalendarEntry } from "./calendar";
import type { Competitor } from "./catalog";
import { playerSearch, type Catalog } from "./client";
import { archiveProfile, reviewedEloId, identities } from "./identity";

export type DirectoryProfile = Pick<
  PlayerRecord,
  | "slug"
  | "game"
  | "name"
  | "country"
  | "countryName"
  | "region"
  | "achievements"
  | "fullName"
  | "avatarUrl"
  | "role"
  | "team"
>;

export type DirectoryPlayer = {
  player: DirectoryProfile;
  activeTournamentCount: number;
  tournamentCount: number;
  archive?: Competitor;
};

export function profileHref({ player, archive }: DirectoryPlayer) {
  if (!archive) return "/players/" + player.slug;
  return archive.sourceOnly ? EO + archive.path : archiveProfile(archive.id);
}

export function searchProfile({ player, archive }: DirectoryPlayer) {
  return [
    player.name,
    player.fullName,
    player.team,
    player.country,
    player.countryName,
    player.region,
    player.slug,
    archive && playerSearch(archive),
  ]
    .filter(Boolean)
    .map((value) => searchText(value!))
    .join(" ");
}

export function mergeDirectory(
  native: DirectoryPlayer[],
  catalog: Catalog,
  local: CalendarEntry[],
  today: string,
): DirectoryPlayer[] {
  const localById = new Map<number, DirectoryPlayer>();
  const known = new Set(catalog.players.map((p) => p.id));
  const result = native.filter((entry) => {
    const id = entry.player.game === "aoe2" && reviewedEloId(entry.player.slug);
    if (!id || !known.has(id)) return true;
    localById.set(id, entry);
    return false;
  });
  const counts = new Map<number, { activeTournamentCount: number; tournamentCount: number }>();
  for (const event of combineCalendar(catalog.events, local)) {
    const status = period(event, today);
    for (const id of new Set(event.entrants)) {
      const row = counts.get(id) ?? { activeTournamentCount: 0, tournamentCount: 0 };
      row.tournamentCount++;
      if (status === "current" || status === "upcoming") row.activeTournamentCount++;
      counts.set(id, row);
    }
  }
  for (const archive of catalog.players) {
    const local = localById.get(archive.id)?.player;
    const link = identities[archive.id];
    const country = archive.country ?? link?.country ?? local?.country ?? "";
    result.push({
      archive,
      player: {
        ...local,
        name: archive.name,
        slug: local?.slug ?? "aoe2-elo-" + archive.id,
        game: "aoe2",
        country,
        countryName: getCountryName(country) ?? local?.countryName ?? "",
        region: local?.region ?? (country ? regionFromCountryCode(country) : ""),
        team: archive.team ?? undefined,
        achievements: local?.achievements ?? [],
        avatarUrl: link?.portrait ? "/images/players/" + link.portrait : local?.avatarUrl,
      },
      ...(counts.get(archive.id) ?? { activeTournamentCount: 0, tournamentCount: 0 }),
    });
  }
  return result;
}
