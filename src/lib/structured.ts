import { GAMES } from "./games";
import { buildProfileLinks, safeHttpUrl } from "./profile-links";
import type { PlayerRecord, TournamentRecord } from "./types";
import { origin, siteTitle } from "./social";

export type Subject = {
  type: "Person" | "SportsEvent" | "SportsTeam" | "EventSeries" | "DefinedTerm" | "AdministrativeArea";
  name: string;
  path: string;
  source?: string | string[];
  metadata?: Record<string, unknown>;
  aliases?: string[];
  start?: string;
  end?: string;
  cancelled?: boolean;
  description?: string;
};
const game = "/games/aoe2";
const sections: Record<string, string> = {
  players: "Players",
  teams: "Teams",
  tournaments: "Tournaments",
  countries: "Countries",
  civilizations: "Civilizations",
  "tech-tree": "Tech tree",
  maps: "Maps",
};
const home = {
  "@type": "WebSite",
  "@id": origin + "/#site",
  name: "OpenBracket",
  url: origin + "/",
  description: siteTitle,
};
export function structuredPage(subject?: Subject) {
  if (!subject) return { "@context": "https://schema.org", ...home };
  const { path, type, name, start, end, cancelled, aliases, source, description } = subject;
  const url = origin + path;
  const trail = [["OpenBracket", "/"]];
  const aoe = path.startsWith(game + "/");
  if (aoe) trail.push(["Age of Empires II", game]);
  const section = path.slice(aoe ? game.length : 0).split("/")[1];
  if (section && sections[section] && (aoe || section !== "tournaments")) {
    trail.push([sections[section], (aoe ? game : "") + "/" + section]);
  }
  if (path.includes("/tournaments/series/")) trail.push(["Tournament series", game + "/tournaments/series"]);
  trail.push([name, path]);
  const event = type === "SportsEvent";
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": url + "#page",
    url,
    name,
    inLanguage: "en",
    isPartOf: home,
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: trail.map(([name, href], i) => ({
        "@type": "ListItem",
        position: i + 1,
        name,
        item: origin + href,
      })),
    },
    mainEntity: {
      "@type": type,
      "@id": url + "#subject",
      name,
      url,
      ...(source && { sameAs: source }),
      ...(description && { description }),
      ...(aliases?.length && { alternateName: aliases }),
      ...(event && {
        sport: "Esports",
        ...(start?.length === 10 && { startDate: start }),
        ...(end?.length === 10 && { endDate: end }),
        ...(cancelled && { eventStatus: "https://schema.org/EventCancelled" }),
      }),
      ...subject.metadata,
    },
  };
}

export function tournamentSubject(t: TournamentRecord): Subject {
  const path = "/tournaments/" + t.slug;
  return {
    type: "SportsEvent",
    name: t.name,
    path,
    start: t.startDate,
    end: t.endDate,
    cancelled: t.status === "cancelled",
    description: t.summary,
    metadata: {
      sport: GAMES[t.game].name,
      organizer: t.organizers.map((name) => ({ "@type": "Organization", name })),
      eventAttendanceMode: "https://schema.org/" + (t.isLan ? "Offline" : "Online") + "EventAttendanceMode",
      location: t.isLan
        ? { "@type": "Place", name: t.location }
        : { "@type": "VirtualLocation", url: origin + path },
      ...(t.status === "upcoming" && { eventStatus: "https://schema.org/EventScheduled" }),
    },
  };
}

export function playerSubject(p: PlayerRecord): Subject {
  const image = p.avatarUrl?.startsWith("/images/") ? origin + p.avatarUrl : safeHttpUrl(p.avatarUrl);
  const links = buildProfileLinks(p.game, p.links).filter((l) => l.badge !== "STATS" || p.links.statsUrl);
  return {
    type: "Person",
    name: p.name,
    path: "/players/" + p.slug,
    description: p.bio,
    aliases: p.fullName && p.name !== p.fullName ? [p.fullName] : undefined,
    source: links.length ? links.map((l) => l.url) : undefined,
    metadata: {
      ...(image && { image }),
      jobTitle: p.role,
      knowsAbout: [GAMES[p.game].name],
      ...(p.team && { affiliation: { "@type": "SportsTeam", name: p.team } }),
      ...(p.achievements.length && { award: p.achievements }),
    },
  };
}

// The result is inserted in a raw-text script element on both render paths.
export function structuredText(subject?: Subject) {
  return JSON.stringify(structuredPage(subject)).replaceAll("<", "\\u003c");
}
