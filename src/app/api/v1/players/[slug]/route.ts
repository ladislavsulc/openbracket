import {
  getPlayerBySlug,
  getPlayerTournamentHistory,
} from "@/db/players-repository";
import type { PlayerTournamentAppearance } from "@/db/players-repository";
import { GAMES } from "@/lib/games";
import {
  PUBLIC_CACHE_CONTROL,
  acceptsMarkdown,
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  requestOrigin,
} from "@/lib/integrations/external-sync";
import type {
  BracketMatch,
  GameSlug,
  PlayerLinks,
  PlayerRecord,
  TournamentStatus,
} from "@/lib/types";

type RouteContext = { params: Promise<{ slug: string }> };

const SITE_URL = "https://openbrackets.org";

const STATUS_LABEL: Record<TournamentStatus, string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};

const MATCH_STATUS_LABEL: Record<BracketMatch["status"], string> = {
  pending: "Scheduled",
  live: "Live",
  completed: "Final",
};

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const TWITCH_CHANNEL = /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([a-z0-9_]{3,25})/i;
const TWITCH_HANDLE = /^[a-z0-9_]{3,25}$/i;
const YOUTUBE_HANDLE = /^@[\w.-]{2,100}$/;
const X_HANDLE = /^@?([a-z0-9_]{1,15})$/i;

export function safeHttpUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
    );
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    if (/liquipedia/i.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

export interface PlayerExternalLink {
  badge: string;
  label: string;
  url: string;
}

export function buildPlayerLinks(
  game: GameSlug,
  links: PlayerLinks
): PlayerExternalLink[] {
  const result: PlayerExternalLink[] = [];
  const add = (badge: string, label: string, url: string | null) => {
    if (url) result.push({ badge, label, url });
  };

  const twitch = links.twitch?.trim() ?? "";
  const twitchChannel =
    twitch.match(TWITCH_CHANNEL)?.[1] ??
    (TWITCH_HANDLE.test(twitch) ? twitch : null);
  add("TWITCH", twitchChannel ?? "Twitch", twitchChannel ? `https://twitch.tv/${twitchChannel}` : safeHttpUrl(twitch));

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

export interface PublicPlayerAppearance {
  slug: string;
  name: string;
  game: GameSlug;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  tier: PlayerTournamentAppearance["tournament"]["computedTier"];
  prizePoolUsd: number;
  seed: string | null;
  region: string | null;
  confirmed: boolean;
  matches: BracketMatch[];
}

function toPublicAppearance(
  appearance: PlayerTournamentAppearance
): PublicPlayerAppearance {
  return {
    slug: appearance.tournament.slug,
    name: appearance.tournament.name,
    game: appearance.tournament.game,
    startDate: appearance.tournament.startDate,
    endDate: appearance.tournament.endDate,
    status: appearance.tournament.status,
    tier: appearance.tournament.computedTier,
    prizePoolUsd: appearance.tournament.prizePoolUsd,
    seed: appearance.seed ?? null,
    region: appearance.region ?? null,
    confirmed: appearance.confirmed,
    matches: appearance.matches,
  };
}

function formatUsd(amount: number): string {
  return `US$${amount.toLocaleString("en-US")}`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DAY_MONTH_YEAR.format(date);
}

function formatDateRange(start: string, end: string): string {
  return start === end
    ? formatDate(start)
    : `${formatDate(start)} – ${formatDate(end)}`;
}

function mdCell(value: unknown): string {
  return String(value ?? "")
    .replaceAll("|", "\\|")
    .replace(/\r?\n/g, " ");
}

function roundLabel(roundId: string): string {
  return roundId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function isListedMatch(match: BracketMatch): boolean {
  return match.status !== "pending" || Boolean(match.scheduledAt);
}

export function renderPlayerMarkdown(
  player: PlayerRecord,
  appearances: PublicPlayerAppearance[],
  baseUrl: string = SITE_URL
): string {
  const game = GAMES[player.game];
  const lines: string[] = [
    `# ${player.name} (${game.shortName})`,
    "",
    `${player.fullName ?? player.name} · ${player.countryName} (${player.country}) · ${player.region}${
      player.team ? ` · ${player.team}` : ""
    }${player.role ? ` · ${player.role}` : ""}`,
    "",
    player.bio,
    "",
    "## Profile",
    "",
    `- Handle: ${mdCell(player.name)}`,
    ...(player.fullName ? [`- Full name: ${mdCell(player.fullName)}`] : []),
    `- Game: ${game.name}`,
    `- Country: ${mdCell(player.countryName)} (${mdCell(player.country)})`,
    `- Region: ${mdCell(player.region)}`,
    `- Team: ${mdCell(player.team) || "Free agent"}`,
    `- Role: ${mdCell(player.role) || "—"}`,
    `- Earnings: ${
      player.earningsUsd !== undefined ? formatUsd(player.earningsUsd) : "undisclosed"
    }`,
    `- Profile: ${baseUrl}/players/${player.slug}`,
    `- JSON: ${baseUrl}/api/v1/players/${player.slug}`,
    "",
    "## Achievements & Highlights",
    "",
    ...(player.achievements.length > 0
      ? player.achievements.map((item, index) => `${index + 1}. ${mdCell(item)}`)
      : ["_No achievements recorded yet._"]),
    "",
  ];

  const links = buildPlayerLinks(player.game, player.links);
  if (links.length > 0) {
    lines.push("## Links", "");
    for (const link of links) {
      lines.push(`- ${link.badge}: [${mdCell(link.label)}](${link.url})`);
    }
    lines.push("");
  }

  lines.push("## OpenBracket Tournaments & Schedule", "");
  if (appearances.length === 0) {
    lines.push("_No OpenBracket tournament entries yet._", "");
  } else {
    lines.push(
      "| Tournament | Tier | Dates | Status | Seed | Prize pool |",
      "| --- | --- | --- | --- | --- | --- |"
    );
    for (const appearance of appearances) {
      lines.push(
        `| [${mdCell(appearance.name)}](${baseUrl}/tournaments/${appearance.slug}) | ${appearance.tier} | ${mdCell(formatDateRange(appearance.startDate, appearance.endDate))} | ${STATUS_LABEL[appearance.status]} | ${mdCell(appearance.seed) || "—"} | ${
          appearance.prizePoolUsd > 0 ? formatUsd(appearance.prizePoolUsd) : "None"
        } |`
      );
    }
    for (const appearance of appearances) {
      const matches = appearance.matches.filter(isListedMatch);
      if (matches.length === 0) continue;
      lines.push(
        "",
        `### ${appearance.name} — matches`,
        "",
        "| Date | Round | Match | Format | Score | Status |",
        "| --- | --- | --- | --- | --- | --- |"
      );
      for (const match of matches) {
        const score =
          match.status === "pending"
            ? "—"
            : `${match.entrantA.score ?? "?"}–${match.entrantB.score ?? "?"}`;
        const when = match.scheduledAt ?? appearance.startDate;
        lines.push(
          `| ${mdCell(formatDate(when))} | ${mdCell(roundLabel(match.roundId))} | ${mdCell(match.entrantA.label)} vs ${mdCell(match.entrantB.label)} | Bo${match.bestOf} | ${score} | ${MATCH_STATUS_LABEL[match.status]} |`
        );
      }
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const player = await getPlayerBySlug(slug);
    if (!player) {
      return apiError(404, "not_found", `No player with slug "${slug}".`);
    }
    const appearances = (await getPlayerTournamentHistory(player)).map(
      toPublicAppearance
    );

    // ?format=markdown lets plain browser links reach the dossier; curl and
    // API clients still negotiate it through the Accept header.
    if (
      acceptsMarkdown(request) ||
      new URL(request.url).searchParams.get("format") === "markdown"
    ) {
      return new Response(
        renderPlayerMarkdown(player, appearances, requestOrigin(request)),
        {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": PUBLIC_CACHE_CONTROL,
            "Content-Disposition": `inline; filename="${slug}.md"`,
            "Content-Type": "text/markdown; charset=utf-8",
            Vary: "Accept",
          },
        }
      );
    }

    return apiJson(
      { player, tournaments: appearances },
      { cache: PUBLIC_CACHE_CONTROL, headers: { Vary: "Accept" } }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, OPTIONS");
}
