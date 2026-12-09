import { z } from "zod";
import { listPlayers } from "@/db/players-repository";
import { resolveCountryCode } from "@/lib/countries";
import { parseLiquipediaWikitext } from "@/lib/importers/liquipedia-wikitext";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { PLACEHOLDER_LABEL } from "@/lib/player-stats";
import { calculateTier } from "@/lib/rules/tier-calculator";
import {
  enrichTournamentEntrants,
  type EntrantMetadata,
} from "@/lib/tournament-enrichment";
import { GAME_SLUGS } from "@/lib/types";
import type { GameSlug, TournamentInput } from "@/lib/types";

const WIKI_TO_GAME: Record<string, GameSlug> = {
  ageofempires: "aoe2",
  starcraft2: "sc2",
  counterstrike: "cs2",
  dota2: "dota2",
  valorant: "valorant",
};

const LIQUIPEDIA_UA =
  "OpenBracket/1.0 (https://openbrackets.org; contact@openbrackets.org)";
const LIQUIPEDIA_TIMEOUT_MS = 10_000;

const importBodySchema = z
  .object({
    wikitext: z.string().trim().min(1).max(200_000).optional(),
    url: z.string().trim().url().max(500).optional(),
    gameFallback: z.enum(GAME_SLUGS).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.wikitext || data.url), {
    message: "Provide either wikitext or a liquipedia.net page URL.",
  });

function parseLiquipediaUrl(
  rawUrl: string
): { wiki: string; page: string; game: GameSlug; canonicalUrl: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "liquipedia.net" && host !== "www.liquipedia.net") {
    return null;
  }
  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return null;
  }
  const wiki = segments[0]?.toLowerCase() ?? "";
  const game = WIKI_TO_GAME[wiki];
  if (!game) {
    return null;
  }
  let page: string;
  try {
    page = decodeURIComponent(segments.slice(1).join("/")).replace(/ /g, "_");
  } catch {
    // Malformed percent-encoding (e.g. "/ageofempires/100%") must not 500.
    return null;
  }
  if (!page || page.includes("..")) {
    return null;
  }
  return {
    wiki,
    page,
    game,
    canonicalUrl: `https://liquipedia.net/${wiki}/${page}`,
  };
}

interface MediaWikiQueryResponse {
  query?: {
    normalized?: Array<{ from: string; to: string }>;
    redirects?: Array<{ from: string; to: string }>;
    pages?: Record<
      string,
      {
        title?: string;
        missing?: string;
        revisions?: Array<{
          slots?: {
            main?: {
              "*"?: string;
            };
          };
        }>;
      }
    >;
  };
}

const PLAYER_BATCH_SIZE = 50;
const PLAYER_LOOKUP_MAX_BATCHES = 2;
const PLAYER_LOOKUP_TIMEOUT_MS = 6_000;

function extractPageField(wikitext: string, fieldNames: readonly string[]): string | undefined {
  for (const name of fieldNames) {
    const match = wikitext.match(new RegExp(`\\|\\s*${name}\\s*=\\s*([^\\n|}]+)`, "i"));
    const raw = match?.[1]?.trim();
    if (!raw) continue;
    const cleaned = raw
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1")
      .replace(/\{\{\s*flag\/(?:[^|}]*\|)?\s*([^|}]+?)\s*\}\}/gi, "$1")
      .replace(/\{\{[^}]*\}\}/g, "")
      .trim();
    if (cleaned) return cleaned;
  }
  return undefined;
}

function pageTitleFromProfileUrl(url: string | undefined, wiki: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!/liquipedia\.net$/i.test(parsed.hostname)) return null;
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments[0]?.toLowerCase() !== wiki || segments.length < 2) return null;
    return decodeURIComponent(segments.slice(1).join("/")).replace(/_/g, " ");
  } catch {
    return null;
  }
}

/**
 * Best-effort batch lookup of missing player/team flags on Liquipedia.
 * Modern Liquipedia tournaments omit inline flags because Lua templates resolve
 * them from each entrant's wiki page. One MediaWiki `titles=` query fetches up
 * to 50 entrant pages at once.
 */
async function fetchLiquipediaEntrantMetadata(
  wiki: string,
  draft: TournamentInput
): Promise<Map<string, EntrantMetadata>> {
  const result = new Map<string, EntrantMetadata>();
  const titleToNames = new Map<string, Set<string>>();

  const registerMissing = (name: string, profileUrl?: string) => {
    const trimmed = name.trim();
    if (!trimmed || PLACEHOLDER_LABEL.test(trimmed)) return;
    const title = pageTitleFromProfileUrl(profileUrl, wiki) ?? trimmed;
    const key = title.trim();
    if (!key) return;
    const names = titleToNames.get(key) ?? new Set<string>();
    names.add(trimmed);
    titleToNames.set(key, names);
  };

  for (const participant of draft.participants) {
    if (!participant.country) {
      registerMissing(participant.name, participant.profileUrl);
    }
  }
  for (const round of draft.bracket) {
    for (const match of round.matches) {
      if (!match.entrantA.country) registerMissing(match.entrantA.label);
      if (!match.entrantB.country) registerMissing(match.entrantB.label);
    }
  }

  const titles = [...titleToNames.keys()].slice(
    0,
    PLAYER_BATCH_SIZE * PLAYER_LOOKUP_MAX_BATCHES
  );
  if (titles.length === 0) return result;

  for (let offset = 0; offset < titles.length; offset += PLAYER_BATCH_SIZE) {
    const batch = titles.slice(offset, offset + PLAYER_BATCH_SIZE);
    const apiUrl = `https://liquipedia.net/${wiki}/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&titles=${encodeURIComponent(batch.join("|"))}`;
    let response: Response;
    try {
      response = await fetch(apiUrl, {
        headers: {
          "User-Agent": LIQUIPEDIA_UA,
          Accept: "application/json",
          "Accept-Encoding": "gzip",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(PLAYER_LOOKUP_TIMEOUT_MS),
      });
    } catch {
      break;
    }
    if (!response.ok) break;
    if (!(response.headers.get("content-type") ?? "").includes("json")) break;

    let data: MediaWikiQueryResponse;
    try {
      data = (await response.json()) as MediaWikiQueryResponse;
    } catch {
      break;
    }

    const normalizedMap = new Map<string, string>();
    for (const item of data.query?.normalized ?? []) {
      normalizedMap.set(item.from, item.to);
    }
    const redirectMap = new Map<string, string>();
    for (const item of data.query?.redirects ?? []) {
      redirectMap.set(item.from, item.to);
    }

    // Reverse-map final resolved page titles back to all original requested titles.
    const resolvedTitleToOriginals = new Map<string, string[]>();
    for (const original of batch) {
      let current = normalizedMap.get(original) ?? original;
      const seen = new Set<string>([current]);
      while (redirectMap.has(current)) {
        const next = redirectMap.get(current)!;
        if (seen.has(next)) break;
        seen.add(next);
        current = next;
      }
      const list = resolvedTitleToOriginals.get(current) ?? [];
      list.push(original);
      resolvedTitleToOriginals.set(current, list);
    }

    for (const page of Object.values(data.query?.pages ?? {})) {
      if (!page.title || page.missing !== undefined) continue;
      const wt = page.revisions?.[0]?.slots?.main?.["*"] ?? "";
      if (!wt) continue;
      const rawCountry = extractPageField(wt, [
        "country",
        "nationality",
        "country1",
        "location",
      ]);
      const country = resolveCountryCode(rawCountry) ?? undefined;
      const team = extractPageField(wt, ["team"]);
      if (!country && !team) continue;

      const meta: EntrantMetadata = {
        ...(country ? { country } : {}),
        ...(team ? { team } : {}),
      };
      result.set(page.title.toLowerCase(), meta);
      for (const original of resolvedTitleToOriginals.get(page.title) ?? []) {
        result.set(original.toLowerCase(), meta);
        for (const name of titleToNames.get(original) ?? []) {
          result.set(name.toLowerCase(), meta);
        }
      }
    }
  }

  return result;
}

interface UpstreamFailure {
  ok: false;
  status: number;
  code: string;
  message: string;
}

async function fetchLiquipediaWikitext(
  wiki: string,
  page: string
): Promise<
  | { ok: true; title: string; wikitext: string }
  | UpstreamFailure
> {
  const apiUrl = `https://liquipedia.net/${wiki}/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&titles=${encodeURIComponent(page)}`;
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      headers: {
        "User-Agent": LIQUIPEDIA_UA,
        Accept: "application/json",
        "Accept-Encoding": "gzip",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(LIQUIPEDIA_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return timedOut
      ? {
          ok: false,
          status: 504,
          code: "upstream_timeout",
          message: `Liquipedia did not respond within ${LIQUIPEDIA_TIMEOUT_MS / 1000} seconds. Try again shortly or paste the page's wikitext directly.`,
        }
      : {
          ok: false,
          status: 502,
          code: "upstream_error",
          message: "Could not reach liquipedia.net. Paste the page's wikitext directly instead.",
        };
  }

  if (response.status === 429) {
    return {
      ok: false,
      status: 503,
      code: "upstream_rate_limited",
      message:
        "Liquipedia's MediaWiki API is temporarily rate-limiting requests. Wait a minute or paste the page's Edit source wikitext directly.",
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      status: 502,
      code: "upstream_error",
      message: `Liquipedia returned HTTP ${response.status}. You can paste the page wikitext directly instead.`,
    };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    return {
      ok: false,
      status: 503,
      code: "upstream_unavailable",
      message:
        "Liquipedia returned a non-JSON response (temporary cooldown). Paste the page's wikitext directly instead.",
    };
  }

  let data: MediaWikiQueryResponse;
  try {
    data = (await response.json()) as MediaWikiQueryResponse;
  } catch {
    return {
      ok: false,
      status: 502,
      code: "upstream_error",
      message: "Liquipedia returned an unreadable response. Paste the page's wikitext directly instead.",
    };
  }
  const pages = Object.values(data.query?.pages ?? {});
  const entry = pages[0];
  if (!entry || entry.missing !== undefined) {
    return {
      ok: false,
      status: 404,
      code: "not_found",
      message: `Page "${page}" was not found on liquipedia.net/${wiki}.`,
    };
  }

  const wikitext = entry.revisions?.[0]?.slots?.main?.["*"] ?? "";
  if (!wikitext.trim()) {
    return {
      ok: false,
      status: 422,
      code: "empty_wikitext",
      message: `Page "${entry.title ?? page}" did not return wikitext content.`,
    };
  }

  return { ok: true, title: entry.title ?? page, wikitext };
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = importBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    let wikitext = parsed.data.wikitext ?? "";
    let gameFallback = parsed.data.gameFallback;
    let sourceUrl: string | undefined;
    let resolvedTitle: string | undefined;

    let sourceWiki: string | undefined;

    if (parsed.data.url) {
      const target = parseLiquipediaUrl(parsed.data.url);
      if (!target) {
        return apiError(
          400,
          "invalid_liquipedia_url",
          "Enter a valid liquipedia.net tournament URL for ageofempires, starcraft2, counterstrike, dota2, or valorant."
        );
      }

      const fetched = await fetchLiquipediaWikitext(target.wiki, target.page);
      if (!fetched.ok) {
        return apiError(fetched.status, fetched.code, fetched.message);
      }
      wikitext = fetched.wikitext;
      gameFallback = gameFallback ?? target.game;
      sourceUrl = target.canonicalUrl;
      sourceWiki = target.wiki;
      resolvedTitle = fetched.title;
    }

    const result = parseLiquipediaWikitext(wikitext, {
      gameFallback,
    });

    // 1. Enrich missing flags/teams from OpenBracket's same-game player directory.
    let dbPlayers: Awaited<ReturnType<typeof listPlayers>> = [];
    try {
      dbPlayers = await listPlayers({ game: result.draft.game });
    } catch {
      dbPlayers = [];
    }
    let draft = enrichTournamentEntrants(result.draft, dbPlayers);

    // 2. For URL imports, batch-fetch remaining missing entrant flags from Liquipedia.
    if (sourceWiki) {
      const liquipediaMeta = await fetchLiquipediaEntrantMetadata(sourceWiki, draft);
      if (liquipediaMeta.size > 0) {
        draft = enrichTournamentEntrants(draft, dbPlayers, liquipediaMeta);
      }
    }

    return apiJson({
      ...result,
      draft,
      wikitext: sourceUrl ? wikitext : undefined,
      sourceUrl,
      resolvedTitle,
      tierEvaluation: calculateTier(draft),
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("POST, OPTIONS");
}
