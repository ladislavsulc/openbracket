import type { GameSlug } from "../types";

// Explicitly reviewed links between local player pages and AoE Tournament Elo.
// Matching a display name alone is not enough to assign a country or an ID.
type Identity = {
  slug: string;
  country?: string;
  portrait?: string;
  aliases?: string[];
};

export const identities: Readonly<Record<number, Identity>> = {
  1: { slug: "daut", country: "RS", portrait: "daut.jpg" },
  12: { slug: "sitaux", country: "FR", portrait: "sitaux.png" },
  14: { slug: "accm", country: "VN", portrait: "accm.jpg" },
  19: { slug: "mr-yo", country: "CN", aliases: ["Mr_Yo", "Mr Yo", "MrYo"] },
  24: { slug: "mbl", country: "NO", portrait: "mbl.png" },
  25: { slug: "liereyy", country: "AT", portrait: "liereyy.jpg" },
  26: { slug: "hearttt", country: "PE", portrait: "hearttt.jpg" },
  27: { slug: "nicov", country: "AR", portrait: "nicov.jpg" },
  28: { slug: "hera", country: "CA", portrait: "hera.jpg" },
  29: { slug: "theviper", country: "NO", portrait: "theviper.jpg" },
  31: { slug: "tatoh", country: "ES", portrait: "tatoh.jpg" },
  55: { slug: "vinchester", country: "RU", portrait: "vinchester.jpg" },
  79: { slug: "barles", country: "PL" },
  99: { slug: "classicpro", country: "UA" },
  199: { slug: "overtaken", country: "EE" },
  445: { slug: "sora-kuma", country: "TW", portrait: "sora-kuma.png", aliases: ["Sora Kuma"] },
  635: { slug: "freakinandy", country: "AT", portrait: "freakinandy.png" },
  642: { slug: "stonepleaseaoe", country: "DE" },
  752: { slug: "aoe2-dark" },
  853: { slug: "valas", country: "FI" },
  878: { slug: "mihai06", country: "RO" },
  936: { slug: "sebastian", country: "UY", portrait: "sebastian.webp" },
  976: { slug: "kingstone", country: "MX" },
  1205: { slug: "ciskhan", country: "FR" },
  1332: { slug: "lucho", country: "AR", portrait: "lucho.jpg" },
  1342: { slug: "lewis", country: "GB", portrait: "lewis.png" },
  1725: { slug: "neozz", country: "FR" },
};

type PublicIdentity = { id: number; country?: string; aliases?: string[] };

export function countryOf(player: PublicIdentity) {
  return player.country ?? identities[player.id]?.country;
}

export function aliasesOf(player: PublicIdentity) {
  return [...new Set([...(player.aliases ?? []), ...(identities[player.id]?.aliases ?? [])])];
}

export const eloBySlug = new Map(
  Object.entries(identities).map(([id, identity]) => [identity.slug, Number(id)]),
);

// Only editor-approved contributions can create a reserved numeric address.
// A shared handle alone never establishes this link.
export function reviewedEloId(slug: string) {
  return eloBySlug.get(slug) ?? (Number(slug.match(/^aoe2-elo-([1-9]\d{0,9})$/)?.[1]) || undefined);
}

export function playerKey(label: string, game?: GameSlug): string {
  const name = label.trim().toLowerCase();
  if (game === "aoe2") {
    if (/^(?:mr[ _-]?)?yo$/.test(name)) return "mr_yo";
    if (/^sora[ _-]kuma$/.test(name)) return "sora_kuma";
  }
  return name;
}

export function entrantSlug(label: string, game?: GameSlug): string {
  const name = playerKey(label, game);
  // These existing unqualified addresses belong to SC2 players.
  if (game === "aoe2" && (name === "dark" || name === "hero")) return "aoe2-" + name;
  return slugifyName(name);
}

export function slugifyName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const archiveProfile = (id: number) => "/games/aoe2/players/" + id;
export const archiveEvent = (id: number) => "/games/aoe2/tournaments/" + id;
export const teamPath = (team: string) => "/games/aoe2/teams/" + slugifyName(team);
export const civPath = (civ: string) => "/games/aoe2/civilizations/" + slugifyName(civ);

export function rankedId(path?: string) {
  const match = path?.match(
    /^\/games\/aoe2\/ladder\?mode=(?:rm|ew|dm)_(?:1v1|team)(?:_console)?&profile=([1-9]\d{0,9})$/,
  );
  return match ? Number(match[1]) : undefined;
}

export function profilePath(label: string, game?: GameSlug, profileUrl?: string): string {
  if (
    game === "aoe2" &&
    profileUrl &&
    (rankedId(profileUrl) || /^\/games\/aoe2\/players\/[1-9]\d*$/.test(profileUrl))
  ) {
    return profileUrl;
  }
  const slug = entrantSlug(label, game);
  return slug ? "/players/" + slug : game === "aoe2" ? "/games/aoe2/players" : "/players";
}
