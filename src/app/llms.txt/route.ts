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
    "> OpenBracket is a tournament calendar, results archive and editor. The published formula calculates the tier and homepage placement of each organizer event.",
    "",
    "## Coverage",
    `- The MIT license covers the software. See [data sources and reuse terms](${origin}/games/aoe2/coverage) for third-party data.`,
    `- [Age of Empires II](${origin}/games/aoe2) includes a historical tournament archive, organizer pages, official announcements, community listings and ranked DE accounts.`,
    "- A tournament player ID, a ranked DE profile ID and an OpenBracket page slug identify different records. Never join them by display name alone.",
    "- Inspect each source date and state. A selective archive can omit matches. An announcement does not confirm a live broadcast.",
    `- Tier formula: v${TIER_FORMULA_VERSION}. Thresholds out of 100: ${TIERS.map((tier) => `${tier} ≥ ${TIER_SCORE_THRESHOLDS[tier]}`).join(", ")}.`,
    `- Homepage lead-time windows before start date: ${TIERS.map((tier) => `${tier} ${GAME_LIST[0].homepageWindowDays[tier]}d`).join(", ")}. Live events always take the hero slot.`,
    `- Supported games: ${GAME_LIST.map((game) => `${game.slug} (${game.shortName})`).join(", ")}.`,
    `- Human docs: ${origin}/api-docs · OpenAPI 3.1: ${api}/openapi.json`,
    "",
    "## API conventions",
    `- Base URL: ${api}`,
    "- Public reads need no credentials. Respect Cache-Control and retain the last successful snapshot when a supplemental feed is unavailable.",
    "- Common errors include invalid input (400), permission denied (403), missing resource (404), conflict (409), stale version (412) and oversized request (413).",
    "- Create an event with X-OpenBracket-Edit-Key using 32 random bytes as lowercase hex. Retain the key privately. Omitting it leaves an unverified event open for edits.",
    "- Read ?editing=1 to see access and updatedAt. Use the quoted ETag as If-Match for PATCH and DELETE. On 412 read the latest version and review the differences.",
    "- Entry keys, scorekeeper keys, edit keys and reviewer credentials must stay out of public links, payloads, logs and examples. A verified organizer change requires reviewer access.",
    "- Content negotiation: send `Accept: text/markdown` to `/api/v1/tournaments/{slug}` or `/api/v1/players/{slug}` (or `?format=markdown` on players) to receive a Markdown document instead of JSON. Responses carry `Vary: Accept`.",
    "- Tournament mutations (`POST /api/v1/tournaments`, `PATCH /api/v1/tournaments/{slug}`) accept an optional `actor` string (default `\"Organizer\"`) that is recorded in the public audit log. Endpoints that accept POST, PATCH, or DELETE answer CORS preflight.",
    "",
    "## REST endpoints",
    `- [GET ${api}/aoe2/catalog](${api}/aoe2/catalog) lists source IDs, event rosters, players, civilizations, announcements, series, countries, updates and source dates.`,
    `- [GET ${api}/aoe2/series](${api}/aoe2/series) provides compact match rows and weekly ratings. Read the columns array and join to the catalog using event and player IDs.`,
    `- [GET ${api}/aoe2/local](${api}/aoe2/local) lists OpenBracket events, scheduled matches, community profiles and series. Match fixtures join events by href. Team and unlinked results are separate.`,
    `- [GET ${api}/aoe2/calendar.ics](${api}/aoe2/calendar.ics) combines dated announcements, archive events and organizer schedules.`,
    `- GET ${api}/aoe2/feed/{name} can refresh players, tournaments or active scores. A 204 leaves the dated snapshot in effect.`,
    `- [GET ${api}/maps](${api}/maps) supports game and q. GET ${api}/maps/{slug} returns map details and appearances.`,
    `- [GET ${api}/organizers](${api}/organizers) lists host profiles and hosted tournament summaries.`,
    `- GET ${api}/contributions/pages?page={encoded-path} reads the current sourced note and version. Omit page for recent updates. POST a PageProposal for review. Only reviewers can confirm it with publishNote=true.`,
    `- [AoE2 practice draft](${origin}/games/aoe2/draft) supports map and civilization picks and bans. A shared link is a snapshot. Match-specific drafts start from the tournament player guide.`,
    `- POST ${api}/contributions/players sends a sourced AoE2 profile for review. Read GET with ?slug= first for an existing profile stamp.`,
    `- POST ${api}/corrections submits a sourced report. GET with ?receipt= returns its status. The inbox and decisions require a reviewer key.`,
    `- POST ${api}/tournaments/{slug}/suggestions proposes a sourced change against a stamp. Owners and reviewers can read and decide pending edits.`,
    `- GET ${api}/tournaments/{slug}/versions lists up to 20 private snapshots for hosts and reviewers. Use ?id= to inspect one.`,
    `- GET ${api}/tournaments/{slug}/access checks private owner or reviewer access. PATCH requires a new key header, latest stamp and explicit revocation of existing scorekeeper keys. Only reviewers can assign the first owner.`,
    `- GET, POST and DELETE ${api}/tournaments/{slug}/scorekeepers manage temporary scoring keys. Owners and reviewers can assign one pairing or all open matches.`,
    `- GET ${api}/tournaments/{slug}/scores reads the draw. POST sends a versioned result. Authenticate with X-OpenBracket-Score-Key, the event key or a reviewer credential.`,
    `- POST ${api}/tournaments/{slug}/registrations submits a roster with consent and a new X-OpenBracket-Entry-Key. Use the same key to check or withdraw it. Organizer approval adds public entrants.`,
    `- [GET ${api}/tournaments](${api}/tournaments): list organizer tournaments with computed \`tierEvaluation\` and \`visibility\`. Query: \`?game=aoe2&tier=S&status=upcoming&q=king\`.`,
    `- [POST ${api}/tournaments](${api}/tournaments): create a tournament. Body is a full tournament payload plus optional \`actor\` and \`action\` ("create" | "import"). Returns 201, or 409 when the slug exists.`,
    `- [GET ${api}/tournaments/{slug}](${api}/tournaments/king-of-europe-2027): one tournament with tier evaluation, visibility, normalized stream links, and full revision history. Supports \`Accept: text/markdown\`.`,
    `- PATCH ${api}/tournaments/{slug}: partial update. Send only changed fields. Arrays replace whole arrays. Unknown fields and slug changes are rejected.`,
    `- DELETE ${api}/tournaments/{slug}: remove a tournament. Verified events require reviewer access.`,
    `- [GET ${api}/tournaments/{slug}/ical](${api}/tournaments/king-of-europe-2027/ical): RFC 5545 calendar for one tournament.`,
    `- [GET ${api}/tournaments/{slug}/export](${api}/tournaments/king-of-europe-2027/export?format=markdown): downloadable export. \`?format=json|yaml|markdown|ical\` (default json).`,
    `- [GET ${api}/players](${api}/players): stored profiles and local tournament entrants. Query: \`?game=aoe2&region=Europe&q=viper\`.`,
    `- POST ${api}/players: reviewers can create or replace a player profile by slug (201 new, 200 updated). Body: \`{ slug, name, game, country, countryName, region, bio, achievements?, team?, role?, earningsUsd?, avatarUrl?, links? }\`.`,
    `- [GET ${api}/players/{slug}](${api}/players/theviper): one player with every tournament appearance and match. Supports \`Accept: text/markdown\` and \`?format=markdown\`.`,
    `- [GET ${api}/calendar.ics](${api}/calendar.ics): multi-tournament iCal subscription feed. Optional \`?game=\` and \`?tier=\` filters.`,
    `- [GET ${api}/games](${api}/games): supported games with published prize benchmarks, homepage windows, and live tournament counts.`,
    `- POST ${api}/rules/evaluate: evaluate \`tierEvaluation\` and \`visibility\` for a candidate tournament without saving. Body: \`{ game, startDate, endDate, status?, prizePoolUsd?, participantCount?, topRankedCount?, format?, qualificationModel?, isLan?, verifiedOrganizer?, now? }\`.`,
    `- POST ${api}/import/liquipedia: convert permitted Liquipedia \`{{Infobox league}}\` wikitext into a structured draft with a tier preview. Body: \`{ wikitext, gameFallback? }\`, or \`{ url: "https://liquipedia.net/ageofempires/...", gameFallback? }\` to fetch the page first (10s timeout); the response then also carries \`wikitext\`, \`sourceUrl\`, and \`resolvedTitle\`.`,
    `- [GET ${api}/revisions](${api}/revisions): public audit log of every create, update, score update, import, and delete. Query: \`?slug=&limit=50\`.`,
    `- [GET ${api}/webhooks](${api}/webhooks) lists subscriptions with masked paths and query strings.`,
    `- POST ${api}/webhooks registers a public HTTPS subscription. Keep the one-time managementKey and inspect signatureEnabled.`,
    `- DELETE ${api}/webhooks/{id} requires that management key in X-OpenBracket-Edit-Key or a reviewer credential.`,
    `- [GET ${api}/openapi.json](${api}/openapi.json): complete OpenAPI 3.1 specification.`,
    "",
    "## iCal subscriptions",
    `Subscribe from Google Calendar, Apple Calendar, or Outlook using a URL: [global feed](${api}/calendar.ics), per game (\`${api}/calendar.ics?game=aoe2\`), per tier (\`${api}/calendar.ics?game=aoe2&tier=S\`), or per tournament (\`${api}/tournaments/{slug}/ical\`).`,
    "",
    "## Webhook events",
    "- `tournament.created`: fired after POST /api/v1/tournaments. `data.tournament` is the created record.",
    "- `tournament.updated`: fires when tournament details change. `data.changedKeys` lists the edited fields.",
    "- `match.score_updated`: fires when the bracket changes. `data.matches` contains every match with scores and round titles.",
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
    `- [AoE2 player directory](${origin}/games/aoe2/players)`,
    `- [Event archive](${origin}/games/aoe2/tournaments)`,
    `- [Ranked DE accounts](${origin}/games/aoe2/ladder)`,
    `- [Ranked match statistics](${origin}/games/aoe2/stats)`,
    `- [Game builds](${origin}/games/aoe2/updates)`,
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
