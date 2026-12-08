import { listTournaments } from "@/db/repository";
import { GAMES, GAME_LIST } from "@/lib/games";
import {
  FEED_CACHE_CONTROL,
  apiText,
  internalErrorResponse,
  requestOrigin,
  toPublicTournament,
} from "@/lib/integrations/external-sync";
import {
  TIER_SCORE_THRESHOLDS,
  TIER_FORMULA_VERSION,
} from "@/lib/rules/tier-calculator";
import { TIERS } from "@/lib/types";
import type { TournamentRecord } from "@/lib/types";

function renderLlmsTxt(origin: string, tournaments: TournamentRecord[]): string {
  const api = `${origin}/api/v1`;
  const lines = [
    "# OpenBracket",
    "",
    "> OpenBracket is the open-source esports encyclopedia, tournament calendar, and bracket platform. "
      + "Every S/A/B/C/Community tier is computed by a published, deterministic formula, every homepage placement follows "
      + "documented rules, and the entire dataset is available through a free MIT-licensed REST API with zero scraping required.",
    "",
    "Key facts:",
    `- License: MIT open source. Self-hostable; this instance runs at ${origin}.`,
    `- Tier formula: v${TIER_FORMULA_VERSION}. Thresholds out of 100: ${TIERS.map((tier) => `${tier} ≥ ${TIER_SCORE_THRESHOLDS[tier]}`).join(", ")}.`,
    `- Homepage lead-time windows before start date: ${TIERS.map((tier) => `${tier} ${GAME_LIST[0].homepageWindowDays[tier]}d`).join(", ")}. Live events always take the hero slot.`,
    `- Supported games: ${GAME_LIST.map((game) => `${game.slug} (${game.shortName})`).join(", ")}.`,
    `- Human docs: ${origin}/api-docs · OpenAPI 3.1: ${api}/openapi.json`,
    "",
    "## API conventions",
    `- Base URL: ${api}`,
    "- Public GET responses send `Access-Control-Allow-Origin: *` and `Cache-Control: public, max-age=60, stale-while-revalidate=300`. iCal feeds (`/calendar.ics`, `/tournaments/{slug}/ical`), `openapi.json`, and this file cache for 5 minutes (`max-age=300, stale-while-revalidate=900`); exports and JSON endpoints cache for 60 seconds.",
    "- Errors are JSON: `{ \"error\": \"<code>\", \"message\": \"<details>\" }` with HTTP 400 (invalid input), 404 (not found), 409 (slug conflict), 413 (body over 1 MB), 500 (unexpected).",
    "- Content negotiation: send `Accept: text/markdown` to `/api/v1/tournaments/{slug}` or `/api/v1/players/{slug}` (or `?format=markdown` on players) to receive a Markdown document instead of JSON. Responses carry `Vary: Accept`.",
    "- Tournament mutations (`POST /api/v1/tournaments`, `PATCH /api/v1/tournaments/{slug}`) accept an optional `actor` string (default `\"Organizer\"`) that is recorded in the public audit log. Endpoints that accept POST, PATCH, or DELETE answer CORS preflight.",
    "",
    "## REST endpoints",
    `- [GET ${api}/tournaments](${api}/tournaments): list every tournament with computed \`tierEvaluation\` and \`visibility\`. Query: \`?game=aoe2&tier=S&status=upcoming&q=king\`.`,
    `- [POST ${api}/tournaments](${api}/tournaments): create a tournament. Body is a full tournament payload plus optional \`actor\` and \`action\` ("create" | "import"). Returns 201, or 409 when the slug exists.`,
    `- [GET ${api}/tournaments/{slug}](${api}/tournaments/king-of-europe-2027): one tournament with tier evaluation, visibility, normalized stream links, and full revision history. Supports \`Accept: text/markdown\`.`,
    `- PATCH ${api}/tournaments/{slug}: partial update. Unknown fields are rejected and slugs are immutable. Fires \`tournament.updated\` (or \`match.score_updated\` when \`bracket\` is sent).`,
    `- DELETE ${api}/tournaments/{slug}: remove a tournament.`,
    `- [GET ${api}/tournaments/{slug}/ical](${api}/tournaments/king-of-europe-2027/ical): RFC 5545 calendar for one tournament.`,
    `- [GET ${api}/tournaments/{slug}/export](${api}/tournaments/king-of-europe-2027/export?format=markdown): downloadable export. \`?format=json|yaml|markdown|ical\` (default json).`,
    `- [GET ${api}/players](${api}/players): every player profile sorted by name. Query: \`?game=aoe2&region=Europe&q=viper\`.`,
    `- POST ${api}/players: create or replace a player profile by slug (201 new, 200 updated). Body: \`{ slug, name, game, country, countryName, region, bio, achievements?, team?, role?, earningsUsd?, avatarUrl?, links? }\`.`,
    `- [GET ${api}/players/{slug}](${api}/players/theviper): one player with every tournament appearance and match. Supports \`Accept: text/markdown\` and \`?format=markdown\`.`,
    `- [GET ${api}/calendar.ics](${api}/calendar.ics): multi-tournament iCal subscription feed. Optional \`?game=\` and \`?tier=\` filters.`,
    `- [GET ${api}/games](${api}/games): supported games with published prize benchmarks, homepage windows, and live tournament counts.`,
    `- POST ${api}/rules/evaluate: evaluate \`tierEvaluation\` and \`visibility\` for a candidate tournament without saving. Body: \`{ game, startDate, endDate, status?, prizePoolUsd?, participantCount?, topRankedCount?, format?, qualificationModel?, isLan?, verifiedOrganizer?, now? }\`.`,
    `- POST ${api}/import/liquipedia: convert Liquipedia \`{{Infobox league}}\` wikitext into a structured draft with a tier preview. Body: \`{ wikitext, gameFallback? }\`, or \`{ url: "https://liquipedia.net/ageofempires/...", gameFallback? }\` to fetch the page first (10s timeout); the response then also carries \`wikitext\`, \`sourceUrl\`, and \`resolvedTitle\`.`,
    `- [GET ${api}/revisions](${api}/revisions): public audit log of every create, update, score update, import, and delete. Query: \`?slug=&limit=50\`.`,
    `- [GET ${api}/webhooks](${api}/webhooks): list webhook subscriptions. URLs are redacted to the origin plus first path segment (\`…/••••\`) so bearer secrets are never exposed; the full URL is returned once, by POST.`,
    `- POST ${api}/webhooks: register a subscription. Body: \`{ url: "https://...", events: ["tournament.created"], gameFilter?: "aoe2" | null }\`. HTTPS only; private and localhost targets are rejected in production.`,
    `- DELETE ${api}/webhooks/{id}: remove a subscription. Returns 404 for an unknown id.`,
    `- [GET ${api}/openapi.json](${api}/openapi.json): complete OpenAPI 3.1 specification.`,
    "",
    "## iCal subscriptions",
    `Subscribe from Google Calendar, Apple Calendar, or Outlook using a URL: [global feed](${api}/calendar.ics), per game (\`${api}/calendar.ics?game=aoe2\`), per tier (\`${api}/calendar.ics?game=aoe2&tier=S\`), or per tournament (\`${api}/tournaments/{slug}/ical\`).`,
    "",
    "## Webhook events",
    "- `tournament.created`: fired after POST /api/v1/tournaments. `data.tournament` is the created record.",
    "- `tournament.updated`: fired after PATCH without `bracket`. `data.changedKeys` lists the edited fields.",
    "- `match.score_updated`: fired after PATCH with `bracket`. `data.matches` contains every match with scores and round titles.",
    "- Deliveries POST `{ event, sentAt, data }` with a 3s timeout and are not retried. Set `OPENBRACKET_WEBHOOK_SECRET` to receive `X-OpenBracket-Signature: sha256=<HMAC-SHA256(secret, timestamp + \".\" + rawBody)>`; verify with the `X-OpenBracket-Timestamp` header.",
    "",
    "## Tournament directory",
    ...tournaments.map((t) => {
      const game = GAMES[t.game];
      const evaluation = toPublicTournament(t);
      return `- [${t.name}](${origin}/tournaments/${t.slug}) — ${game.shortName} · ${t.computedTier}-Tier (${t.tierScore}/100) · ${t.status} · ${t.startDate} to ${t.endDate} · US$${t.prizePoolUsd.toLocaleString("en-US")} · ${t.location} · ${evaluation.visibility.placement} · ${t.summary}`;
    }),
    "",
    "## Optional",
    `- [Tier & visibility rules explained](${origin}/rules)`,
    `- [Developer & agent API docs](${origin}/api-docs)`,
    `- [Machine-readable OpenAPI 3.1 schema](${api}/openapi.json)`,
    "",
  ];
  return lines.join("\n");
}

export async function GET(request: Request) {
  try {
    const tournaments = await listTournaments();
    return apiText(renderLlmsTxt(requestOrigin(request), tournaments), {
      contentType: "text/plain; charset=utf-8",
      cache: FEED_CACHE_CONTROL,
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
