import { evaluateHomepageVisibility } from "../rules/homepage-visibility";
import { calculateTier } from "../rules/tier-calculator";
import type {
  ExternalLinks,
  RevisionRecord,
  TierEvaluation,
  TournamentRecord,
  VisibilityEvaluation,
} from "../types";

export interface PublicTournament extends TournamentRecord {
  tierEvaluation: TierEvaluation;
  visibility: VisibilityEvaluation;
}

export function toPublicTournament(record: TournamentRecord): PublicTournament {
  const tierEvaluation = calculateTier(record);
  return {
    ...record,
    tierEvaluation,
    visibility: evaluateHomepageVisibility({
      game: record.game,
      tier: tierEvaluation.tier,
      startDate: record.startDate,
      endDate: record.endDate,
      status: record.status,
    }),
  };
}

export interface PublicRevision extends Omit<RevisionRecord, "diffJson"> {
  diff: unknown;
}

export function toPublicRevision(revision: RevisionRecord): PublicRevision {
  const { diffJson, ...rest } = revision;
  let diff: unknown = {};
  try {
    diff = JSON.parse(diffJson);
  } catch {
    diff = { raw: diffJson };
  }
  return { ...rest, diff };
}

// ---------------------------------------------------------------------------
// Stream & external link badges
// ---------------------------------------------------------------------------

export type StreamLinkKind = "twitch" | "youtube" | "matcherino" | "discord" | "website";

export interface StreamLink {
  kind: StreamLinkKind;
  label: string;
  badge: string;
  url: string;
  handle?: string;
}

function normalizeHttpUrl(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function buildTwitchLink(raw: string): StreamLink | null {
  const match = raw.match(/^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([^/?#]+)/i);
  const channel = match?.[1] ?? (/^[a-z0-9_]{3,25}$/i.test(raw) ? raw : null);
  if (!channel) return null;
  return {
    kind: "twitch",
    label: channel,
    badge: "LIVE",
    url: `https://twitch.tv/${channel}`,
    handle: channel,
  };
}

function buildYoutubeLink(raw: string): StreamLink | null {
  if (/^@[\w.-]{2,100}$/.test(raw)) {
    return {
      kind: "youtube",
      label: raw,
      badge: "VOD",
      url: `https://youtube.com/${raw}`,
      handle: raw,
    };
  }
  const url = normalizeHttpUrl(raw);
  if (!url) return null;
  const parsed = new URL(url);
  if (!/(^|\.)youtube\.com$/.test(parsed.hostname)) return null;
  const channel = parsed.pathname.match(/^\/(@[\w.-]+|channel\/[\w-]+|c\/[\w.-]+)/)?.[1];
  return {
    kind: "youtube",
    label: channel?.startsWith("@") ? channel : "YouTube",
    badge: "VOD",
    url: channel ? `https://youtube.com/${channel}` : url,
    ...(channel?.startsWith("@") ? { handle: channel } : {}),
  };
}

function buildMatcherinoLink(links: ExternalLinks): StreamLink | null {
  const id = links.matcherinoId?.trim();
  if (links.matcherinoUrl) {
    const url = normalizeHttpUrl(links.matcherinoUrl);
    if (url) {
      return {
        kind: "matcherino",
        label: id ? `Matcherino #${id}` : "Matcherino",
        badge: "FUND",
        url,
        ...(id ? { handle: id } : {}),
      };
    }
  }
  if (!id) return null;
  return {
    kind: "matcherino",
    label: `Matcherino #${id}`,
    badge: "FUND",
    url: `https://matcherino.com/tournaments/${encodeURIComponent(id)}/overview`,
    handle: id,
  };
}

function buildDiscordLink(raw: string): StreamLink | null {
  if (/^[a-z0-9-]{2,32}$/i.test(raw)) {
    return {
      kind: "discord",
      label: "Discord",
      badge: "CHAT",
      url: `https://discord.gg/${raw}`,
      handle: raw,
    };
  }
  const url = normalizeHttpUrl(raw);
  if (!url) return null;
  if (!/(^|\.)discord\.(gg|com)$/.test(new URL(url).hostname)) return null;
  return { kind: "discord", label: "Discord", badge: "CHAT", url };
}

function buildWebsiteLink(raw: string): StreamLink | null {
  const url = normalizeHttpUrl(raw);
  if (!url) return null;
  const host = new URL(url).hostname.replace(/^www\./, "");
  return { kind: "website", label: host, badge: "WEB", url };
}

export function buildStreamLinks(links: ExternalLinks): StreamLink[] {
  const streamLinks: StreamLink[] = [];
  if (links.twitch) {
    const link = buildTwitchLink(links.twitch);
    if (link) streamLinks.push(link);
  }
  if (links.youtube) {
    const link = buildYoutubeLink(links.youtube);
    if (link) streamLinks.push(link);
  }
  const matcherino = buildMatcherinoLink(links);
  if (matcherino) streamLinks.push(matcherino);
  if (links.discord) {
    const link = buildDiscordLink(links.discord);
    if (link) streamLinks.push(link);
  }
  if (links.website) {
    const link = buildWebsiteLink(links.website);
    if (link) streamLinks.push(link);
  }
  return streamLinks;
}
