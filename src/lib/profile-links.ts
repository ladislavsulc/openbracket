import { GAMES } from "./games";
import type { GameSlug, PlayerLinks } from "./types";

const TWITCH_CHANNEL = /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([a-z0-9_]{3,25})/i;
const TWITCH_HANDLE = /^[a-z0-9_]{3,25}$/i;
const YOUTUBE_HANDLE = /^@[\w.-]{2,100}$/;
const X_HANDLE = /^@?([a-z0-9_]{1,15})$/i;

export function safeHttpUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

interface ProfileLink {
  badge: string;
  label: string;
  url: string;
}

export function buildProfileLinks(game: GameSlug, links: PlayerLinks): ProfileLink[] {
  const result: ProfileLink[] = [];
  const add = (badge: string, label: string, url: string | null) => {
    if (url) result.push({ badge, label, url });
  };

  const twitch = links.twitch?.trim() ?? "";
  const twitchChannel = twitch.match(TWITCH_CHANNEL)?.[1] ?? (TWITCH_HANDLE.test(twitch) ? twitch : null);
  add(
    "TWITCH",
    twitchChannel ?? "Twitch",
    twitchChannel ? `https://twitch.tv/${twitchChannel}` : safeHttpUrl(twitch),
  );

  const youtube = links.youtube?.trim() ?? "";
  if (YOUTUBE_HANDLE.test(youtube)) {
    add("YOUTUBE", youtube, `https://youtube.com/${youtube}`);
  } else {
    const url = safeHttpUrl(youtube);
    add("YOUTUBE", url ? hostOf(url) : "YouTube", url);
  }

  const website = safeHttpUrl(links.website);
  add("WEB", website ? hostOf(website) : "Website", website);

  const x = links.x?.trim() ?? "";
  const xHandle = x.match(X_HANDLE)?.[1];
  if (xHandle) {
    add("X", `@${xHandle}`, `https://x.com/${xHandle}`);
  } else {
    const url = safeHttpUrl(x);
    add("X", url ? hostOf(url) : "X", url);
  }

  const ownStats = safeHttpUrl(links.statsUrl);
  if (ownStats) {
    add("STATS", links.statsLabel?.trim() || hostOf(ownStats), ownStats);
  } else {
    const fallback = GAMES[game].statsProviders[0];
    const url = fallback ? safeHttpUrl(fallback.url) : null;
    if (fallback && url) add("STATS", fallback.label, url);
  }

  return result;
}
