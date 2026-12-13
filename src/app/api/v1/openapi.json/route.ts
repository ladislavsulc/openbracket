import { categories, reviewTypes } from "@/lib/corrections";
import requests from "@/lib/integrations/request-schemas.json";
import {
  FEED_CACHE_CONTROL,
  apiJson,
  internalErrorResponse,
  requestOrigin,
} from "@/lib/integrations/external-sync";

type Schema = Record<string, unknown>;

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });

const errorResponse = (description: string): Schema => ({
  description,
  content: { "application/json": { schema: ref("Error") } },
});

const jsonResponse = (description: string, schema: Schema): Schema => ({
  description,
  content: { "application/json": { schema } },
});

const textResponse = (description: string, contentType: string, example?: string): Schema => ({
  description,
  content: { [contentType]: example ? { example } : {} },
});

const notFound = errorResponse("Tournament not found.");

const enumOf = (values: readonly string[]): Schema => ({ type: "string", enum: [...values] });

const queryParam = (name: string, schema: Schema, description: string): Schema => ({
  name,
  in: "query",
  required: false,
  schema,
  description,
});

const SLUG_SCHEMA: Schema = {
  type: "string",
  pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
  minLength: 2,
  maxLength: 96,
};

const PLAYER_SLUG_SCHEMA: Schema = {
  type: "string",
  pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
  minLength: 1,
  maxLength: 64,
};

const ISO_DATE_SCHEMA: Schema = {
  type: "string",
  format: "date",
  pattern: "^\\d{4}-\\d{2}-\\d{2}$",
  description: "Calendar date in YYYY-MM-DD form.",
};

const slugPath: Schema = {
  name: "slug",
  in: "path",
  required: true,
  schema: SLUG_SCHEMA,
  description: "Lowercase kebab-case tournament slug.",
};

const jsonBody = (description: string, schema: Schema): Schema => ({
  required: true,
  content: { "application/json": { schema } },
  description,
});

const GAMES_ENUM = ["aoe2", "sc2", "cs2", "dota2", "valorant"];
const TIER_ENUM = ["S", "A", "B", "C", "Community"];
const STATUS_ENUM = ["upcoming", "live", "completed", "cancelled"];
const WEBHOOK_EVENT_ENUM = ["tournament.created", "tournament.updated", "match.score_updated"];

const tierCriteria: Schema = {
  type: "object",
  required: ["id", "label", "score", "maxScore", "detail"],
  properties: {
    id: { type: "string", example: "prize-pool" },
    label: { type: "string", example: "Game-Normalized Prize Pool" },
    score: { type: "number" },
    maxScore: { type: "number" },
    detail: { type: "string" },
  },
};

const schemas: Schema = {
  ...requests,
  EditView: {
    type: "object",
    required: ["tournament", "access"],
    properties: {
      tournament: {
        allOf: [
          ref("TournamentInput"),
          {
            type: "object",
            required: ["updatedAt"],
            properties: { updatedAt: { type: "string", format: "date-time" } },
          },
        ],
      },
      access: enumOf(["open", "private", "reviewer"]),
    },
  },
  Receipt: {
    type: "object",
    required: ["id", "status"],
    properties: {
      id: { type: "string", format: "uuid" },
      status: enumOf(["pending", "resolved", "declined"]),
      profile: { type: "string" },
      tournament: { type: "string" },
      page: { type: "string" },
    },
  },
  EntryReceipt: {
    type: "object",
    required: ["id", "status"],
    properties: {
      id: { type: "string", format: "uuid" },
      status: enumOf(["pending", "accepted", "declined", "withdrawn"]),
    },
  },
  Error: {
    type: "object",
    required: ["error", "message"],
    properties: {
      error: {
        type: "string",
        description: "Stable error code, such as invalid_json, validation_error, not_found, or edit_conflict.",
      },
      message: { type: "string" },
      details: {
        type: "array",
        items: {
          type: "object",
          properties: { path: { type: "string" }, message: { type: "string" } },
        },
      },
    },
  },
  TierEvaluation: {
    type: "object",
    description: "Deterministic tier score produced by the published OpenBracket formula (v2026.1).",
    required: ["tier", "totalScore", "maxScore", "thresholds", "criteria", "rationale", "formulaVersion"],
    properties: {
      tier: enumOf(TIER_ENUM),
      totalScore: { type: "number", minimum: 0, maximum: 100 },
      maxScore: { type: "number", example: 100 },
      thresholds: {
        type: "object",
        properties: Object.fromEntries(TIER_ENUM.map((t) => [t, { type: "number" }])),
      },
      criteria: { type: "array", items: tierCriteria },
      rationale: { type: "string" },
      formulaVersion: { type: "string", example: "2026.1" },
    },
  },
  VisibilityEvaluation: {
    type: "object",
    description: "Current homepage placement for the tournament.",
    required: ["placement", "visibleOnHomepage", "daysUntilStart", "windowDaysForTier", "reason", "ruleRef"],
    properties: {
      placement: { type: "string", enum: ["hero", "upcoming-feed", "calendar-only"] },
      visibleOnHomepage: { type: "boolean" },
      daysUntilStart: { type: "number" },
      windowDaysForTier: { type: "number" },
      reason: { type: "string" },
      nextTransitionAt: { type: ["string", "null"] },
      ruleRef: { type: "string", example: "/rules#homepage-visibility" },
    },
  },
  Tournament: {
    allOf: [
      ref("TournamentInput"),
      {
        type: "object",
        required: ["id", "computedTier", "tierScore", "createdAt", "updatedAt", "tierEvaluation", "visibility"],
        properties: {
          id: { type: "string" },
          computedTier: enumOf(TIER_ENUM),
          tierScore: { type: "number" },
          createdAt: { type: "string" },
          updatedAt: { type: "string" },
          tierEvaluation: ref("TierEvaluation"),
          visibility: ref("VisibilityEvaluation"),
        },
      },
    ],
  },
  StreamLink: {
    type: "object",
    required: ["kind", "label", "badge", "url"],
    properties: {
      kind: { type: "string", enum: ["twitch", "youtube", "matcherino", "discord", "website"] },
      label: { type: "string" },
      badge: { type: "string", enum: ["LIVE", "VOD", "FUND", "CHAT", "WEB"] },
      url: { type: "string" },
      handle: { type: "string" },
    },
  },
  Revision: {
    type: "object",
    required: ["id", "tournamentSlug", "actor", "action", "summary", "diff", "createdAt"],
    properties: {
      id: { type: "string" },
      tournamentSlug: { type: "string" },
      actor: { type: "string" },
      action: { type: "string", enum: ["create", "update", "import", "score-update", "delete"] },
      summary: { type: "string" },
      diff: {},
      createdAt: { type: "string" },
    },
  },
  TournamentDetail: {
    allOf: [
      ref("Tournament"),
      {
        type: "object",
        required: ["streams", "revisions"],
        properties: {
          streams: { type: "array", items: ref("StreamLink") },
          revisions: { type: "array", items: ref("Revision") },
        },
      },
    ],
  },
  Player: {
    allOf: [
      ref("PlayerInput"),
      {
        type: "object",
        required: ["createdAt", "updatedAt"],
        properties: { createdAt: { type: "string" }, updatedAt: { type: "string" } },
      },
    ],
  },
  PlayerAppearance: {
    type: "object",
    description: "One tournament the player is entered in, with every bracket match that names them.",
    required: [
      "slug",
      "name",
      "game",
      "startDate",
      "endDate",
      "status",
      "tier",
      "prizePoolUsd",
      "seed",
      "region",
      "confirmed",
      "matches",
    ],
    properties: {
      slug: SLUG_SCHEMA,
      name: { type: "string" },
      game: enumOf(GAMES_ENUM),
      startDate: ISO_DATE_SCHEMA,
      endDate: ISO_DATE_SCHEMA,
      status: { type: "string", enum: STATUS_ENUM },
      tier: enumOf(TIER_ENUM),
      prizePoolUsd: { type: "number" },
      seed: { type: ["string", "null"] },
      region: { type: ["string", "null"] },
      confirmed: { type: "boolean" },
      matches: { type: "array", items: ref("BracketMatch") },
    },
  },
  PlayerDetail: {
    type: "object",
    required: ["player", "tournaments"],
    properties: {
      player: ref("Player"),
      tournaments: { type: "array", items: ref("PlayerAppearance") },
    },
  },
  Game: {
    type: "object",
    required: [
      "slug",
      "name",
      "shortName",
      "genre",
      "prizeBenchmarksUsd",
      "homepageWindowDays",
      "tournamentCount",
    ],
    properties: {
      slug: enumOf(GAMES_ENUM),
      name: { type: "string" },
      shortName: { type: "string" },
      genre: { type: "string" },
      accent: { type: "string" },
      accentSoft: { type: "string" },
      description: { type: "string" },
      prizeBenchmarksUsd: {
        type: "object",
        properties: Object.fromEntries(
          TIER_ENUM.filter((t) => t !== "Community").map((t) => [t, { type: "number" }]),
        ),
      },
      homepageWindowDays: {
        type: "object",
        properties: Object.fromEntries(TIER_ENUM.map((t) => [t, { type: "number" }])),
      },
      officialSite: { type: "string" },
      statsProviders: {
        type: "array",
        items: { type: "object", properties: { label: { type: "string" }, url: { type: "string" } } },
      },
      tournamentCount: { type: "number" },
      liveCount: { type: "number" },
      upcomingCount: { type: "number" },
    },
  },
  RulesEvaluateRequest: {
    type: "object",
    required: ["game", "startDate", "endDate"],
    properties: {
      game: enumOf(GAMES_ENUM),
      startDate: ISO_DATE_SCHEMA,
      endDate: ISO_DATE_SCHEMA,
      status: { type: "string", enum: STATUS_ENUM, default: "upcoming" },
      prizePoolUsd: { type: "number", minimum: 0, default: 0 },
      participantCount: { type: "number", minimum: 2, maximum: 512, default: 16 },
      topRankedCount: { type: "number", minimum: 0, maximum: 64, default: 0 },
      format: { type: "string", default: "single-elimination" },
      qualificationModel: { type: "string", default: "invitational" },
      isLan: { type: "boolean", default: false },
      verifiedOrganizer: { type: "boolean", default: false },
      now: { type: "string", format: "date-time", description: "Evaluate visibility as of this instant." },
    },
  },
  RulesEvaluateResponse: {
    type: "object",
    required: ["candidate", "tierEvaluation", "visibility", "evaluatedAt"],
    properties: {
      candidate: ref("RulesEvaluateRequest"),
      tierEvaluation: ref("TierEvaluation"),
      visibility: ref("VisibilityEvaluation"),
      evaluatedAt: { type: "string" },
    },
  },
  LiquipediaImportRequest: {
    type: "object",
    description:
      "Provide either wikitext or a liquipedia.net page URL. When both are sent, the wikitext fetched from the URL is used.",
    properties: {
      wikitext: {
        type: "string",
        minLength: 1,
        maxLength: 200000,
        description: "Raw {{Infobox league}} wikitext.",
      },
      url: {
        type: "string",
        format: "uri",
        maxLength: 500,
        description:
          "liquipedia.net tournament page for ageofempires, starcraft2, counterstrike, dota2, or valorant. The page wikitext is fetched with a 10s timeout.",
      },
      gameFallback: enumOf(GAMES_ENUM),
    },
  },
  LiquipediaImportResponse: {
    type: "object",
    required: ["draft", "warnings", "detectedTemplates", "rawFieldsCount", "tierEvaluation"],
    properties: {
      draft: ref("TournamentInput"),
      warnings: { type: "array", items: { type: "string" } },
      detectedTemplates: { type: "array", items: { type: "string" } },
      rawFieldsCount: { type: "number" },
      tierEvaluation: ref("TierEvaluation"),
      wikitext: {
        type: "string",
        description: "Raw wikitext fetched from Liquipedia; only present when a url was supplied.",
      },
      sourceUrl: {
        type: "string",
        format: "uri",
        description: "Canonical liquipedia.net URL; only present when a url was supplied.",
      },
      resolvedTitle: {
        type: "string",
        description: "Liquipedia page title; only present when a url was supplied.",
      },
    },
  },
  Webhook: {
    type: "object",
    required: ["id", "url", "events", "active", "createdAt"],
    description:
      "Subscription record. GET /api/v1/webhooks redacts url to the origin with a masked path (…/••••) so bearer secrets are never exposed; POST returns the full url.",
    properties: {
      id: { type: "string" },
      url: { type: "string", description: "Full URL on registration; redacted when listed." },
      events: { type: "array", items: enumOf(WEBHOOK_EVENT_ENUM) },
      gameFilter: { type: ["string", "null"] },
      active: { type: "boolean" },
      createdAt: { type: "string" },
    },
  },
  WebhookRegisterRequest: {
    type: "object",
    required: ["url", "events"],
    properties: {
      url: {
        type: "string",
        format: "uri",
        description: "Public HTTPS endpoint. Private and localhost targets are rejected in production.",
      },
      events: { type: "array", items: enumOf(WEBHOOK_EVENT_ENUM), minItems: 1, maxItems: 10 },
      gameFilter: {
        type: ["string", "null"],
        enum: [...GAMES_ENUM, null],
        description: "Only deliver events for this game.",
      },
    },
  },
  WebhookRegisterResponse: {
    type: "object",
    required: ["webhook", "signatureHeader", "signatureEnabled", "managementKey"],
    properties: {
      webhook: ref("Webhook"),
      managementKey: {
        type: "string",
        pattern: "^[0-9a-f]{64}$",
        description: "Returned once. Keep it private for removal.",
      },
      signatureHeader: { type: "string", example: "X-OpenBracket-Signature" },
      signatureEnabled: { type: "boolean" },
    },
  },
  WebhookDelivery: {
    type: "object",
    required: ["event", "sentAt", "data"],
    description:
      "POST body sent to subscribed endpoints. When OPENBRACKET_WEBHOOK_SECRET is configured, deliveries carry `X-OpenBracket-Signature: sha256=<hex of HMAC-SHA256(secret, `${X-OpenBracket-Timestamp}.${rawBody}`)>`.",
    properties: {
      event: enumOf(WEBHOOK_EVENT_ENUM),
      sentAt: { type: "string" },
      data: { type: "object" },
    },
  },
};

const tags = [
  { name: "tournaments", description: "Tournament directory, detail, edits, and exports." },
  { name: "players", description: "Player directory, profiles, and tournament history." },
  { name: "calendar", description: "RFC 5545 iCal subscription feeds." },
  { name: "games", description: "Supported games and live tournament counts." },
  { name: "rules", description: "Tier and homepage visibility evaluation." },
  { name: "import", description: "Liquipedia wikitext conversion." },
  { name: "revisions", description: "Public audit log." },
  { name: "webhooks", description: "Webhook subscriptions and deliveries." },
  { name: "aoe2", description: "AoE2 directory, tournament archive and calendar." },
  { name: "community", description: "Evidence, receipts, version history and review." },
  { name: "scoring", description: "Time-limited scorekeeper access and live match results." },
  { name: "registrations", description: "Tournament entries and organizer decisions." },
  { name: "maps", description: "Game maps and tournament pools." },
  { name: "organizers", description: "Organizer profiles and events." },
  { name: "meta", description: "API metadata." },
];

const reviewer = { editor: [] };
const management = [{ owner: [] }, reviewer];
const entrant = { entry: [] };
const forbidden = errorResponse("The supplied key does not authorize this action.");
const stale = errorResponse("The saved version has changed. Read it again before retrying.");
const ifMatch = {
  name: "If-Match",
  in: "header",
  schema: { type: "string" },
  description: "Use the exact quoted ETag from GET to prevent overwriting a newer edit.",
};

const uuid = { type: "string", format: "uuid" };
const object = { type: "object" };
const string = { type: "string" };
const stamp = { type: "string", format: "date-time" };
const rows = (items: Schema = object) => ({ type: "array", items });
const shape = (properties: Record<string, Schema>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
});
const inputErrors = {
  400: errorResponse("Invalid or missing fields."),
  413: errorResponse("Request too large."),
  415: errorResponse("Send application/json."),
};
const reviewErrors = {
  400: inputErrors[400],
  403: forbidden,
  409: errorResponse("The record has already been reviewed or the target has changed."),
  413: inputErrors[413],
};
const awaiting = jsonResponse("Saved for review. Keep the receipt id to check progress.", ref("Receipt"));
const accessResponse = shape({
  stamp,
  access: enumOf(["open", "private", "reviewer"]),
  scorekeepers: { type: "integer" },
});
const catalogResponse = shape({
  asOf: ISO_DATE_SCHEMA,
  players: rows({
    type: "object",
    properties: {
      id: { type: "integer" },
      name: string,
      rank: { type: ["integer", "null"] },
      elo: { type: ["integer", "null"] },
      country: string,
      aliases: rows(string),
      path: string,
    },
  }),
  events: rows({
    type: "object",
    properties: {
      id: { type: "integer" },
      name: string,
      start: string,
      end: string,
      roster: rows({ type: "integer" }),
      resultsChecked: string,
      path: string,
    },
  }),
  sourceAudit: object,
  teamEvents: rows(),
  historicalTeams: rows(string),
  listings: rows(),
  countries: rows(string),
  tournamentSeries: rows(),
  civs: rows(),
  items: rows(),
  releases: rows(),
  patch: string,
  sources: object,
});
const scoreResponse = shape({
  source: string,
  columns: rows(string),
  weeklyChecked: { type: ["string", "null"] },
  weekly: rows(),
  events: rows({
    type: "object",
    properties: {
      id: { type: "integer" },
      checked: stamp,
      rows: rows({
        type: "array",
        minItems: 13,
        maxItems: 13,
        description:
          "Read by the columns array. Sides a, b and winner use tournament player IDs. Absent dates and decisions are null.",
      }),
    },
  }),
});
const passShape = shape({
  id: uuid,
  label: string,
  matchId: { type: ["string", "null"] },
  matchLabel: { type: ["string", "null"] },
  createdAt: stamp,
  expiresAt: stamp,
});
const sessionResponse = shape({
  tournament: ref("Tournament"),
  pass: { oneOf: [passShape, { type: "null" }] },
});
const scoringAuth = [{ scorer: [] }, ...management];
const extraPaths = {
  "/api/v1/aoe2/catalog": {
    get: {
      tags: ["aoe2"],
      summary: "Read the dated player, event, series and reference catalog",
      description:
        "Archive player IDs and event IDs have separate namespaces. DE account IDs are independent. Organizer records are in /aoe2/local.",
      responses: { 200: jsonResponse("Public archive and source credits.", catalogResponse) },
    },
  },
  "/api/v1/aoe2/series": {
    get: {
      tags: ["aoe2"],
      summary: "Read tournament match results and weekly ratings",
      description:
        "Use event id to join to /aoe2/catalog. A selective event may omit matches. Treat results as spoilers.",
      responses: { 200: jsonResponse("Compact result sheets with their column names.", scoreResponse) },
    },
  },
  "/api/v1/aoe2/local": {
    get: {
      tags: ["aoe2"],
      summary: "Read organizer listings, matches and stored player summaries",
      description:
        "Join fixtures to events by event href for exact starts, channels and published match states. The sourceEventId on a community submission is a proposed reference. Only eloId is a reviewed cross-link. The other group holds team series and entrants without a tournament identity. Keep their results separate from ranked singles.",
      responses: {
        200: jsonResponse(
          "Organizer data.",
          shape({ events: rows(), fixtures: rows(), matches: rows(), other: rows(), profiles: rows() }),
        ),
      },
    },
  },
  "/api/v1/aoe2/calendar.ics": {
    get: {
      tags: ["calendar", "aoe2"],
      summary: "Subscribe to the combined AoE2 calendar",
      description: "Recent and upcoming dated listings, with organizer schedules and planned match broadcasts.",
      responses: { 200: textResponse("Combined iCalendar feed.", "text/calendar") },
    },
  },
  "/api/v1/aoe2/feed/{name}": {
    parameters: [
      { in: "path", name: "name", required: true, schema: enumOf(["players", "tournaments", "scores"]) },
    ],
    get: {
      tags: ["aoe2"],
      summary: "Check the optional Cloudflare refresh feed",
      description:
        "A supplemental cache for current records only. Use the published snapshot on failure or 204. This route can return an earlier successful check.",
      parameters: [
        queryParam(
          "event",
          { type: "integer", minimum: 1 },
          "Request a known active score table on the scores feed.",
        ),
      ],
      responses: {
        200: jsonResponse("A cached source update.", { oneOf: [object, rows()] }),
        204: { description: "No feed available." },
        404: errorResponse("Unknown feed."),
      },
    },
  },
  "/api/v1/organizers": {
    get: {
      tags: ["organizers"],
      summary: "List organizers and hosted tournament summaries",
      responses: {
        200: jsonResponse("Public host directory.", shape({ organizers: rows(), tournaments: rows() })),
      },
    },
  },
  "/api/v1/maps": {
    get: {
      tags: ["maps"],
      summary: "Search maps by game or name",
      parameters: [
        queryParam("game", enumOf(GAMES_ENUM), "Game slug."),
        queryParam("q", string, "Search term."),
      ],
      responses: {
        200: jsonResponse("Map directory.", shape({ count: { type: "integer" }, maps: rows() })),
        400: inputErrors[400],
      },
    },
  },
  "/api/v1/maps/{slug}": {
    parameters: [{ in: "path", name: "slug", required: true, schema: string }],
    get: {
      tags: ["maps"],
      summary: "Get map details and appearances",
      parameters: [queryParam("format", enumOf(["markdown"]), "Return Markdown instead of JSON.")],
      responses: {
        200: {
          description: "Map details.",
          content: {
            "application/json": { schema: shape({ map: object }) },
            "text/markdown": { schema: string },
          },
        },
        404: errorResponse("Unknown map."),
      },
    },
  },
  "/api/v1/contributions/players": {
    get: {
      tags: ["community"],
      summary: "Check the current stored AoE2 profile before editing",
      parameters: [{ name: "slug", in: "query", required: true, schema: PLAYER_SLUG_SCHEMA }],
      responses: {
        200: jsonResponse(
          "Null when the address is unused.",
          shape({ profile: { oneOf: [ref("Player"), { type: "null" }] } }),
        ),
        400: inputErrors[400],
        409: errorResponse("The address belongs to another game."),
      },
    },
    post: {
      tags: ["community"],
      summary: "Propose a new player or a sourced profile edit",
      requestBody: jsonBody("Profile fields, timestamp and source link.", ref("ProfileProposal")),
      responses: {
        202: awaiting,
        ...inputErrors,
        404: errorResponse("Unknown tournament player."),
        409: errorResponse("Wrong identity or stale edit."),
      },
    },
  },
  "/api/v1/contributions/pages": {
    get: {
      tags: ["community"],
      summary: "Read a published page note or the 30 latest updates",
      parameters: [
        queryParam(
          "page",
          { type: "string" },
          "Canonical path of an AoE2 event, team, country, map, series, civilization or tech tree entry.",
        ),
      ],
      responses: {
        200: jsonResponse("Latest note or recent updates. Version 0 indicates an empty history.", {
          oneOf: [
            shape({
              page: { type: "string" },
              category: { type: "string" },
              title: { type: "string" },
              version: { type: "integer" },
              note: { oneOf: [ref("PageNote"), { type: "null" }] },
              publishedAt: { oneOf: [stamp, { type: "null" }] },
            }),
            shape({
              updates: rows(
                shape({
                  page: { type: "string" },
                  category: { type: "string" },
                  title: { type: "string" },
                  version: { type: "integer" },
                  publishedAt: stamp,
                }),
              ),
            }),
          ],
        }),
        404: notFound,
      },
    },
    post: {
      tags: ["community"],
      summary: "Submit a sourced note, revision or removal for review",
      requestBody: jsonBody("Note, page, version, private reason and consent.", ref("PageProposal")),
      responses: {
        202: awaiting,
        ...inputErrors,
        404: notFound,
        409: errorResponse("Page note changed before submission."),
      },
    },
  },
  "/api/v1/corrections": {
    get: {
      tags: ["community"],
      summary: "Look up a receipt or review the pending inbox",
      description:
        "Anyone holding a receipt can read its status. The pending queue requires reviewer authorization and returns up to 50 items.",
      parameters: [
        queryParam(
          "receipt",
          uuid,
          "Opaque id from an earlier submission. All other parameters are for reviewers only.",
        ),
        queryParam("kind", { type: "string", enum: Object.keys(reviewTypes) }, "Type of change to review."),
        queryParam("category", { type: "string", enum: [...categories] }, "Subject category."),
        queryParam("q", { type: "string", maxLength: 160 }, "Literal part of the subject or receipt ID."),
        queryParam("after", string, "The next cursor from the previous page. Keep all filters unchanged."),
        queryParam(
          "limit",
          { type: "integer", minimum: 1, maximum: 50, default: 50 },
          "Maximum number of items.",
        ),
      ],
      security: [{}, reviewer],
      responses: {
        200: jsonResponse(
          "One receipt or the private inbox, oldest first. A null next cursor means there are no more pending items.",
          { oneOf: [ref("Receipt"), shape({ items: rows(), next: { type: ["string", "null"] } })] },
        ),
        400: errorResponse("Invalid inbox filters or cursor."),
        403: forbidden,
        404: errorResponse("Unknown receipt."),
      },
    },
    post: {
      tags: ["community"],
      summary: "Report missing or incorrect information",
      requestBody: jsonBody("Describe the correction and cite a public source.", ref("Correction")),
      responses: { 202: awaiting, ...inputErrors },
    },
    patch: {
      tags: ["community"],
      summary: "Resolve a report, publish a profile or reference note, or decline a submission",
      security: [reviewer],
      description:
        "Resolving a profile requires publishProfile=true. Publishing a page note or removal requires publishNote=true. Approve tournament changes through their own suggestions path.",
      requestBody: jsonBody("Reviewer decision.", ref("CorrectionDecision")),
      responses: { 200: jsonResponse("Decision saved.", ref("Receipt")), ...reviewErrors },
    },
  },
  "/api/v1/tournaments/{slug}/versions": {
    parameters: [slugPath],
    get: {
      tags: ["community"],
      summary: "Read up to 20 private versions or a specific snapshot",
      security: management,
      parameters: [queryParam("id", string, "Revision id from the versions list.")],
      responses: {
        200: jsonResponse("A saved snapshot or recent changes.", {
          oneOf: [shape({ versions: rows() }), shape({ tournament: ref("TournamentInput") })],
        }),
        403: forbidden,
        404: notFound,
      },
    },
  },
  "/api/v1/tournaments/{slug}/suggestions": {
    parameters: [slugPath],
    get: {
      tags: ["community"],
      summary: "Read pending edits or compare one change",
      security: management,
      parameters: [queryParam("id", uuid, "Suggestion id to compare with the current page.")],
      responses: {
        200: jsonResponse("Pending edits or the selected comparison.", {
          oneOf: [
            shape({ items: rows(), stamp }),
            shape({ item: object, current: ref("TournamentInput"), stamp }),
          ],
        }),
        403: forbidden,
        404: notFound,
        409: reviewErrors[409],
      },
    },
    post: {
      tags: ["community"],
      summary: "Propose a sourced tournament patch for review",
      requestBody: jsonBody("Proposed fields and the tournament updatedAt stamp.", ref("TournamentSuggestion")),
      responses: { 202: awaiting, ...inputErrors, 403: forbidden, 404: notFound, 412: stale },
    },
    patch: {
      tags: ["community"],
      summary: "Publish or decline an edit",
      security: management,
      requestBody: jsonBody("Approval requires the current stamp and publish=true.", ref("SuggestionDecision")),
      responses: {
        200: jsonResponse("Decision saved.", ref("Receipt")),
        ...reviewErrors,
        404: notFound,
        412: stale,
      },
    },
  },
  "/api/v1/tournaments/{slug}/access": {
    parameters: [slugPath],
    get: {
      tags: ["community"],
      summary: "Check authority to replace an event key",
      security: management,
      responses: {
        200: jsonResponse("Access type, version and active scorekeeper count.", accessResponse),
        403: forbidden,
        404: notFound,
      },
    },
    patch: {
      tags: ["community"],
      summary: "Assign or replace a private tournament key and revoke scorekeeper access",
      description:
        "Only reviewers can assign the first owner. Back up the new key separately and send it as X-OpenBracket-New-Edit-Key. Check with GET and the new key if the response is lost.",
      security: [
        { owner: [], replacement: [] },
        { editor: [], replacement: [] },
      ],
      requestBody: jsonBody("Latest stamp and confirmation.", ref("EditAccessRequest")),
      responses: {
        200: jsonResponse("Key updated.", accessResponse),
        400: inputErrors[400],
        403: forbidden,
        404: notFound,
        409: errorResponse("The supplied key is already active."),
        412: stale,
        413: inputErrors[413],
      },
    },
  },
  "/api/v1/tournaments/{slug}/scorekeepers": {
    parameters: [slugPath],
    get: {
      tags: ["scoring"],
      summary: "List active scorekeepers without exposing keys",
      security: management,
      responses: {
        200: jsonResponse(
          "Public labels and access windows for this event.",
          shape({ passes: rows(passShape), stamp }),
        ),
        403: forbidden,
        404: notFound,
      },
    },
    post: {
      tags: ["scoring"],
      summary: "Issue a scorekeeper key",
      security: management,
      requestBody: jsonBody(
        "Use updatedAt as stamp. Match ID is optional. The public label identifies the scorer on each saved revision. Valid for up to 72 hours.",
        ref("ScorekeeperRequest"),
      ),
      responses: {
        201: jsonResponse("One-time key and scope.", shape({ pass: passShape, key: string })),
        ...reviewErrors,
        404: notFound,
        412: stale,
      },
    },
    delete: {
      tags: ["scoring"],
      summary: "Revoke a scorekeeper key immediately",
      security: management,
      requestBody: jsonBody("Send the grant ID.", ref("ScorekeeperRevoke")),
      responses: {
        200: jsonResponse("Key revoked.", shape({ revoked: { type: "boolean" } })),
        400: inputErrors[400],
        403: forbidden,
        404: notFound,
        413: inputErrors[413],
      },
    },
  },
  "/api/v1/tournaments/{slug}/scores": {
    parameters: [slugPath],
    get: {
      tags: ["scoring"],
      summary: "Read the current draw and your scoring scope",
      security: scoringAuth,
      responses: {
        200: jsonResponse("Current record and optional scorekeeper scope.", sessionResponse),
        403: forbidden,
        404: notFound,
      },
    },
    post: {
      tags: ["scoring"],
      summary: "Publish a live score or a final result",
      security: scoringAuth,
      requestBody: jsonBody(
        "Supply both scores, match ID, status and updatedAt as stamp. Include the complete log when a match has games. Final results can only be changed through Studio or a full tournament edit.",
        ref("ScoreRequest"),
      ),
      responses: {
        200: jsonResponse("Updated draw with the winner advanced as needed.", sessionResponse),
        ...reviewErrors,
        404: notFound,
        412: stale,
      },
    },
  },
  "/api/v1/tournaments/{slug}/registrations": {
    parameters: [slugPath],
    get: {
      tags: ["registrations"],
      summary: "Check one entry or read the organizer queue",
      security: [entrant, ...management],
      description:
        "Use an entry key to see your receipt. Use only a management key to read up to 50 pending applications.",
      parameters: [
        queryParam(
          "offset",
          { type: "integer", minimum: 0, maximum: 1024 },
          "Number of pending entries to skip.",
        ),
      ],
      responses: {
        200: jsonResponse("Individual receipt or private entries.", {
          oneOf: [ref("EntryReceipt"), shape({ items: rows(), pending: { type: "integer" }, stamp })],
        }),
        400: inputErrors[400],
        403: forbidden,
        404: notFound,
      },
    },
    post: {
      tags: ["registrations"],
      summary: "Register a player or team with a fresh entry key",
      security: [entrant],
      requestBody: jsonBody(
        "Current tournament stamp, exact roster and explicit consent for publication on acceptance.",
        ref("RegistrationRequest"),
      ),
      responses: {
        200: jsonResponse("Previous entry for this key.", ref("EntryReceipt")),
        202: jsonResponse("Entry submitted.", ref("EntryReceipt")),
        ...inputErrors,
        404: notFound,
        409: errorResponse("Registration closed, capacity reached or duplicate entry."),
        412: stale,
      },
    },
    delete: {
      tags: ["registrations"],
      summary: "Withdraw a pending entry",
      security: [entrant],
      responses: {
        200: jsonResponse("Entry withdrawn.", ref("EntryReceipt")),
        400: inputErrors[400],
        404: notFound,
        409: errorResponse("No pending entry."),
      },
    },
    patch: {
      tags: ["registrations"],
      summary: "Accept or decline up to 32 entries together",
      security: management,
      requestBody: jsonBody(
        "Approval adds participants to the public roster. Existing matches stay in place.",
        ref("RegistrationDecision"),
      ),
      responses: {
        200: jsonResponse("Decision saved.", shape({ ids: rows(uuid), status: string, stamp })),
        ...reviewErrors,
        404: notFound,
        412: stale,
      },
    },
  },
};

const paths: Record<string, Record<string, unknown>> = {
  ...extraPaths,
  "/api/v1/tournaments": {
    get: {
      tags: ["tournaments"],
      summary: "List tournaments",
      description:
        "Returns every tournament with its computed tier evaluation and homepage visibility. Sorted by start date descending.",
      parameters: [
        queryParam("game", enumOf(GAMES_ENUM), "Filter by game slug."),
        queryParam("tier", enumOf(TIER_ENUM), "Filter by computed tier."),
        queryParam("status", enumOf(STATUS_ENUM), "Filter by status."),
        queryParam("q", { type: "string" }, "Search name, summary, organizers, and participants."),
      ],
      responses: {
        200: jsonResponse("A page of tournaments.", {
          type: "object",
          required: ["count", "tournaments"],
          properties: { count: { type: "number" }, tournaments: { type: "array", items: ref("Tournament") } },
        }),
        400: errorResponse("Unknown filter value."),
      },
    },
    post: {
      tags: ["tournaments"],
      summary: "Create a tournament",
      security: [{}, ...management],
      description:
        "Use X-OpenBracket-Edit-Key on creation to protect later edits. Generate 32 random bytes as lowercase hex and keep the key private. Omitting it leaves an unverified page open to edits. Direct sign-ups require a private or verified page. Only reviewers can set verifiedOrganizer.",
      requestBody: jsonBody("Tournament payload.", ref("TournamentCreateRequest")),
      responses: {
        200: jsonResponse(
          "An identical retry using the original key returned the earlier publication.",
          ref("Tournament"),
        ),
        403: forbidden,
        201: jsonResponse("Created. Location header points at the new resource.", ref("Tournament")),
        400: errorResponse("Validation failed or JSON is malformed."),
        409: errorResponse("A tournament with the same slug already exists."),
        413: errorResponse("Request body exceeds 1 MB."),
      },
    },
  },
  "/api/v1/tournaments/{slug}": {
    parameters: [slugPath],
    get: {
      tags: ["tournaments"],
      summary: "Get a tournament",
      description:
        "Returns the tournament with tier evaluation, visibility, normalized stream links, and its full revision history. Send `Accept: text/markdown` to receive an agent-friendly Markdown document instead of JSON.",
      parameters: [
        queryParam("editing", enumOf(["1"]), "Return the Studio editing view and access type."),
        {
          name: "Accept",
          in: "header",
          required: false,
          schema: { type: "string", enum: ["application/json", "text/markdown"] },
          description: "Content negotiation. Responses carry `Vary: Accept`.",
        },
      ],
      responses: {
        200: {
          description: "Tournament detail as JSON, the editing view, or Markdown when requested.",
          headers: {
            ETag: {
              schema: { type: "string" },
              description: "Quoted updatedAt. Pass this as If-Match when editing.",
            },
          },
          content: {
            "application/json": { schema: { oneOf: [ref("TournamentDetail"), ref("EditView")] } },
            "text/markdown": { example: "# King of Europe 2027\n" },
          },
        },
        404: notFound,
      },
    },
    patch: {
      tags: ["tournaments"],
      summary: "Partially update a tournament",
      parameters: [ifMatch],
      security: [{}, ...management],
      description:
        "Use the owner or reviewer key for protected pages. Changes recalculate the tier and create a public revision. A changed bracket fires match.score_updated. Identical retries create no extra revision.",
      requestBody: jsonBody("Partial tournament payload.", ref("TournamentPatchRequest")),
      responses: {
        403: forbidden,
        412: stale,
        200: jsonResponse("Updated tournament.", ref("Tournament")),
        400: errorResponse("Validation failed, unknown field, or slug change attempted."),
        404: notFound,
        413: errorResponse("Request body exceeds 1 MB."),
      },
    },
    delete: {
      tags: ["tournaments"],
      summary: "Delete a tournament",
      description:
        "Protected pages require an owner or reviewer key. Only reviewers can delete verified events.",
      parameters: [ifMatch],
      security: [{}, ...management],
      responses: {
        403: forbidden,
        412: stale,
        200: jsonResponse("Deleted.", {
          type: "object",
          properties: { deleted: { type: "boolean" }, slug: { type: "string" } },
        }),
        404: notFound,
      },
    },
  },
  "/api/v1/tournaments/{slug}/ical": {
    parameters: [slugPath],
    get: {
      tags: ["calendar"],
      summary: "Single-tournament iCal feed",
      responses: {
        200: textResponse("RFC 5545 calendar for one tournament.", "text/calendar"),
        404: notFound,
      },
    },
  },
  "/api/v1/tournaments/{slug}/export": {
    parameters: [
      slugPath,
      queryParam("format", enumOf(["json", "yaml", "markdown", "ical"]), "Export format. Defaults to json."),
    ],
    get: {
      tags: ["tournaments"],
      summary: "Download a tournament export",
      description: "Returns the tournament as an attachment with `Content-Disposition`.",
      responses: {
        200: {
          description: "File download.",
          content: {
            "application/json": {},
            "application/yaml": {},
            "text/markdown": {},
            "text/calendar": {},
          },
        },
        400: errorResponse("Unknown format."),
        404: notFound,
      },
    },
  },
  "/api/v1/players": {
    get: {
      tags: ["players"],
      summary: "List players",
      description: "Every player profile sorted by name.",
      parameters: [
        queryParam("game", enumOf(GAMES_ENUM), "Filter by game slug."),
        queryParam(
          "region",
          { type: "string" },
          "Exact region match, case-insensitive (e.g. Europe, The World).",
        ),
        queryParam("q", { type: "string" }, "Search name, slug, and full name."),
      ],
      responses: {
        200: jsonResponse("Players.", {
          type: "object",
          required: ["count", "players"],
          properties: { count: { type: "number" }, players: { type: "array", items: ref("Player") } },
        }),
        400: errorResponse("Unknown filter value."),
      },
    },
    post: {
      tags: ["players"],
      summary: "Create or update a player",
      security: [reviewer],
      description:
        "Upserts the profile by slug: 201 with a Location header when the slug is new, 200 when an existing profile was replaced.",
      requestBody: jsonBody("Player profile.", ref("PlayerInput")),
      responses: {
        403: forbidden,
        200: jsonResponse("Existing profile updated.", ref("Player")),
        201: jsonResponse("Profile created.", ref("Player")),
        400: errorResponse("Validation failed or JSON is malformed."),
        413: errorResponse("Request body exceeds 1 MB."),
      },
    },
  },
  "/api/v1/players/{slug}": {
    parameters: [
      {
        name: "slug",
        in: "path",
        required: true,
        schema: PLAYER_SLUG_SCHEMA,
        description: "Lowercase kebab-case player slug.",
      },
    ],
    get: {
      tags: ["players"],
      summary: "Get a player",
      description:
        "Returns the profile with its tournament appearances and matches. Send `Accept: text/markdown` or `?format=markdown` to receive an agent-friendly Markdown dossier instead of JSON.",
      parameters: [
        {
          name: "Accept",
          in: "header",
          required: false,
          schema: { type: "string", enum: ["application/json", "text/markdown"] },
          description: "Content negotiation. Responses carry `Vary: Accept`.",
        },
        queryParam(
          "format",
          enumOf(["markdown"]),
          "Force the Markdown dossier, e.g. for a plain browser link.",
        ),
      ],
      responses: {
        200: {
          description: "Player detail as JSON, or Markdown when requested.",
          content: {
            "application/json": { schema: ref("PlayerDetail") },
            "text/markdown": { example: "# TheViper (AoE2)\n" },
          },
        },
        404: notFound,
      },
    },
  },
  "/api/v1/calendar.ics": {
    get: {
      tags: ["calendar"],
      summary: "Global iCal subscription feed",
      description:
        "Subscribe from Google Calendar, Apple Calendar, or Outlook. Optional `game` and `tier` filters produce per-game and per-tier feeds.",
      parameters: [
        queryParam("game", enumOf(GAMES_ENUM), "Only this game."),
        queryParam("tier", enumOf(TIER_ENUM), "Only this tier."),
      ],
      responses: {
        200: textResponse("RFC 5545 calendar containing every matching tournament.", "text/calendar"),
        400: errorResponse("Unknown filter value."),
      },
    },
  },
  "/api/v1/games": {
    get: {
      tags: ["games"],
      summary: "List supported games",
      description:
        "Game configurations with published prize benchmarks, homepage windows, and live tournament counts.",
      responses: {
        200: jsonResponse("Games.", {
          type: "object",
          properties: { count: { type: "number" }, games: { type: "array", items: ref("Game") } },
        }),
      },
    },
  },
  "/api/v1/rules/evaluate": {
    post: {
      tags: ["rules"],
      summary: "Evaluate tier and homepage visibility",
      description:
        "Runs the published tier formula and homepage visibility rules against a candidate tournament without saving anything.",
      requestBody: jsonBody("Candidate tournament fields.", ref("RulesEvaluateRequest")),
      responses: {
        200: jsonResponse("Evaluation result.", ref("RulesEvaluateResponse")),
        400: errorResponse("Validation failed."),
      },
    },
  },
  "/api/v1/import/liquipedia": {
    post: {
      tags: ["import"],
      summary: "Convert Liquipedia wikitext",
      description:
        "Parses `{{Infobox league}}` wikitext into a structured tournament draft and previews its tier score. Nothing is saved. Send `wikitext` directly, or a `url` on liquipedia.net to have the page wikitext fetched (10s timeout) and returned alongside the draft.",
      requestBody: jsonBody("Wikitext or page URL.", ref("LiquipediaImportRequest")),
      responses: {
        200: jsonResponse("Parsed draft.", ref("LiquipediaImportResponse")),
        400: errorResponse("Validation failed or the url is not a supported liquipedia.net page."),
        404: errorResponse("The Liquipedia page does not exist."),
        413: errorResponse("Request body exceeds 1 MB."),
        422: errorResponse("The page exists but returned no wikitext."),
        502: errorResponse("Liquipedia returned an error or an unreadable response."),
        503: errorResponse("Liquipedia is rate-limiting or cooling down."),
        504: errorResponse("Liquipedia did not respond within 10 seconds."),
      },
    },
  },
  "/api/v1/revisions": {
    get: {
      tags: ["revisions"],
      summary: "Browse the public audit log",
      parameters: [
        queryParam("slug", { type: "string" }, "Limit to one tournament."),
        queryParam(
          "limit",
          { type: "number", minimum: 1, maximum: 200, default: 50 },
          "Maximum entries, newest first.",
        ),
      ],
      responses: {
        200: jsonResponse("Revisions.", {
          type: "object",
          properties: { count: { type: "number" }, revisions: { type: "array", items: ref("Revision") } },
        }),
        400: errorResponse("Invalid limit."),
      },
    },
  },
  "/api/v1/webhooks": {
    get: {
      tags: ["webhooks"],
      summary: "List webhook subscriptions",
      description:
        "Returns every subscription with its url redacted to the origin with a masked path (…/••••). Register a webhook to receive the full url.",
      responses: {
        200: jsonResponse("Subscriptions.", {
          type: "object",
          properties: { count: { type: "number" }, webhooks: { type: "array", items: ref("Webhook") } },
        }),
      },
    },
    post: {
      tags: ["webhooks"],
      summary: "Register a webhook",
      description:
        "Registers an HTTPS endpoint for one or more events. Deliveries POST a WebhookDelivery body with a 3s timeout and are not retried.",
      requestBody: jsonBody("Subscription request.", ref("WebhookRegisterRequest")),
      responses: {
        409: errorResponse("There are already 24 active subscriptions."),
        201: jsonResponse(
          "Registered. Both the full URL and management key are returned once.",
          ref("WebhookRegisterResponse"),
        ),
        400: errorResponse("Validation failed or URL is not an allowed public HTTPS endpoint."),
        413: errorResponse("Request body exceeds 1 MB."),
      },
    },
  },
  "/api/v1/webhooks/{id}": {
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        schema: { type: "string" },
        description: "Webhook id returned by POST /api/v1/webhooks.",
      },
    ],
    delete: {
      tags: ["webhooks"],
      summary: "Delete a webhook subscription",
      description: "Use the subscription management key as X-OpenBracket-Edit-Key or supply a reviewer key.",
      security: management,
      responses: {
        403: forbidden,
        200: jsonResponse("Deleted.", {
          type: "object",
          required: ["deleted", "id"],
          properties: { deleted: { type: "boolean" }, id: { type: "string" } },
        }),
        404: errorResponse("Webhook not found."),
      },
    },
  },
  "/api/v1/openapi.json": {
    get: {
      tags: ["meta"],
      summary: "This document",
      responses: { 200: jsonResponse("OpenAPI 3.1 specification.", { type: "object" }) },
    },
  },
};

const WEBHOOK_SIGNATURE_NOTE =
  'Outbound deliveries are signed with HMAC-SHA256 when OPENBRACKET_WEBHOOK_SECRET is configured: `X-OpenBracket-Signature: sha256=<hex of HMAC(secret, X-OpenBracket-Timestamp + "." + rawBody)>`.';

function buildSpec(origin: string): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "OpenBracket Public API",
      version: "2026.1",
      description:
        "REST API for OpenBracket. The MIT license covers the software. Refer to the linked sources for third-party data terms. Every tier and homepage placement is computed by the published formula v2026.1. Send `Accept: text/markdown` to tournament endpoints for agent-friendly Markdown, subscribe to `/api/v1/calendar.ics`, and read `/llms.txt` for a machine-readable overview.",
      license: { name: "MIT", identifier: "MIT" },
      contact: { name: "OpenBracket", url: `${origin}/api-docs` },
    },
    servers: [{ url: origin, description: "This OpenBracket instance" }],
    tags,
    paths,
    components: {
      schemas,
      securitySchemes: {
        editor: {
          type: "http",
          scheme: "bearer",
          description: "Private operator credential. Never expose this to a public client.",
        },
        owner: {
          type: "apiKey",
          in: "header",
          name: "X-OpenBracket-Edit-Key",
          description: "A private tournament or subscription key. 64 lowercase hexadecimal characters.",
        },
        replacement: {
          type: "apiKey",
          in: "header",
          name: "X-OpenBracket-New-Edit-Key",
          description: "A fresh 32-byte edit key as lowercase hex. Store privately before replacing access.",
        },
        scorer: {
          type: "apiKey",
          in: "header",
          name: "X-OpenBracket-Score-Key",
          description: "Time-limited scorekeeper key. Never send it in a URL.",
        },
        entry: {
          type: "apiKey",
          in: "header",
          name: "X-OpenBracket-Entry-Key",
          description: "32 random bytes as lowercase hex per application, distinct from the edit key.",
        },
      },
    },
    webhooks: {
      "tournament.created": {
        post: {
          summary: "A tournament was created",
          description: WEBHOOK_SIGNATURE_NOTE,
          requestBody: jsonBody("Delivery payload.", ref("WebhookDelivery")),
          responses: { 200: { description: "Acknowledged." } },
        },
      },
      "tournament.updated": {
        post: {
          summary: "Tournament details changed (no bracket in the patch)",
          requestBody: jsonBody("Delivery payload.", ref("WebhookDelivery")),
          responses: { 200: { description: "Acknowledged." } },
        },
      },
      "match.score_updated": {
        post: {
          summary: "Bracket scores were updated",
          requestBody: jsonBody("Delivery payload including `matches`.", ref("WebhookDelivery")),
          responses: { 200: { description: "Acknowledged." } },
        },
      },
    },
  };
}

export async function GET(request: Request) {
  try {
    return apiJson(buildSpec(requestOrigin(request)), { cache: FEED_CACHE_CONTROL });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
