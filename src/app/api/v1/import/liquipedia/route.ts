import { z } from "zod";
import { parseLiquipediaWikitext } from "@/lib/importers/liquipedia-wikitext";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { GAME_SLUGS } from "@/lib/types";
import type { GameSlug } from "@/lib/types";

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
      resolvedTitle = fetched.title;
    }

    const result = parseLiquipediaWikitext(wikitext, {
      gameFallback,
    });
    return apiJson({
      ...result,
      wikitext: sourceUrl ? wikitext : undefined,
      sourceUrl,
      resolvedTitle,
      tierEvaluation: calculateTier(result.draft),
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("POST, OPTIONS");
}
