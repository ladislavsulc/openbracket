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

const queryParam = (
  name: string,
  schema: Schema,
  description: string
): Schema => ({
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

const tournamentInputProperties: Schema = {
  slug: SLUG_SCHEMA,
  name: { type: "string", minLength: 2, maxLength: 140 },
  shortName: { type: "string", maxLength: 64 },
  game: enumOf(GAMES_ENUM),
  gameVersion: { type: "string", maxLength: 80 },
  summary: { type: "string", minLength: 10, maxLength: 1000 },
  location: { type: "string", default: "Online" },
  isLan: { type: "boolean", default: false },
  organizerSlug: { type: "string" },
  organizers: { type: "array", items: { type: "string" }, minItems: 1 },
  casters: { type: "array", items: { type: "string" }, default: [] },
  admins: { type: "array", items: { type: "string" }, default: [] },
  logoSvg: { type: "string" },
  logoUrl: { type: "string" },
  accentColor: { type: "string" },
  startDate: { type: "string", minLength: 8 },
  endDate: { type: "string", minLength: 8 },
  status: { type: "string", enum: STATUS_ENUM, default: "upcoming" },
  format: {
    type: "string",
    enum: ["single-elimination", "double-elimination", "swiss-playoffs", "round-robin", "groups-playoffs"],
    default: "single-elimination",
  },
  qualificationModel: {
    type: "string",
    enum: ["open-qualifier", "mixed", "invitational"],
    default: "invitational",
  },
  participantCount: { type: "number", minimum: 2, maximum: 512, default: 16 },
  topRankedCount: { type: "number", minimum: 0, maximum: 64, default: 0 },
  prizePoolUsd: { type: "number", minimum: 0, default: 0 },
  crowdfundingEnabled: { type: "boolean", default: false },
  crowdfundingGoalUsd: { type: "number", minimum: 0 },
  participants: { type: "array", items: ref("Participant"), default: [] },
  bracket: { type: "array", items: ref("BracketRound"), default: [] },
  schedule: { type: "array", items: ref("ScheduleSlot"), default: [] },
  mapPool: { type: "array", items: ref("MapPoolItem"), default: [] },
  prizeDistribution: { type: "array", items: ref("PrizeDistributionRow"), default: [] },
  specialRules: { type: "array", items: { type: "string" }, default: [] },
  links: ref("ExternalLinks"),
  verifiedOrganizer: { type: "boolean", default: false },
};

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
  Error: {
    type: "object",
    required: ["error", "message"],
    properties: {
      error: {
        type: "string",
        enum: [
          "invalid_json",
          "validation_error",
          "immutable_slug",
          "invalid_webhook_url",
          "not_found",
          "conflict",
          "internal_error",
        ],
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
    description:
      "Deterministic tier score produced by the published OpenBracket formula (v2026.1).",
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
  Participant: {
    type: "object",
    required: ["id", "name"],
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      seed: { type: "string" },
      region: { type: "string" },
      country: { type: "string" },
      team: { type: "string" },
      avatarUrl: { type: "string" },
      profileUrl: { type: "string" },
      confirmed: { type: "boolean" },
    },
  },
  BracketMatch: {
    type: "object",
    required: ["id", "roundId", "order", "entrantA", "entrantB"],
    properties: {
      id: { type: "string" },
      roundId: { type: "string" },
      order: { type: "number" },
      bestOf: { type: "number" },
      scheduledAt: { type: "string" },
      status: { type: "string", enum: ["pending", "live", "completed"] },
      entrantA: ref("Entrant"),
      entrantB: ref("Entrant"),
      nextMatchId: { type: "string" },
      streamUrl: { type: "string" },
      note: { type: "string" },
    },
  },
  Entrant: {
    type: "object",
    required: ["label"],
    properties: {
      label: { type: "string" },
      seed: { type: "string" },
      country: { type: "string" },
      score: { type: ["number", "null"] },
      winner: { type: "boolean" },
    },
  },
  BracketRound: {
    type: "object",
    required: ["id", "title", "matches"],
    properties: {
      id: { type: "string" },
      title: { type: "string" },
      dateLabel: { type: "string" },
      bestOf: { type: "number" },
      matches: { type: "array", items: ref("BracketMatch") },
    },
  },
  ScheduleSlot: {
    type: "object",
    required: ["id", "dayLabel", "startsAt", "title"],
    properties: {
      id: { type: "string" },
      dayLabel: { type: "string" },
      startsAt: { type: "string" },
      endsAt: { type: "string" },
      title: { type: "string" },
      stage: { type: "string" },
      bestOf: { type: "string" },
      streamChannel: { type: "string" },
    },
  },
  MapPoolItem: {
    type: "object",
    required: ["name"],
    properties: {
      name: { type: "string" },
      mode: { type: "string" },
      note: { type: "string" },
      custom: { type: "boolean" },
    },
  },
  PrizeDistributionRow: {
    type: "object",
    required: ["placement", "players", "amountUsd"],
    properties: {
      placement: { type: "string" },
      players: { type: "number" },
      amountUsd: { type: "number" },
      sharePercent: { type: "number" },
    },
  },
  ExternalLinks: {
    type: "object",
    properties: {
      website: { type: "string" },
      matcherinoId: { type: "string" },
      matcherinoUrl: { type: "string" },
      twitch: { type: "string" },
      youtube: { type: "string" },
      discord: { type: "string" },
      liquipediaUrl: { type: "string" },
      rulebookUrl: { type: "string" },
    },
  },
  TournamentInput: {
    type: "object",
    required: ["slug", "name", "game", "summary", "organizerSlug", "organizers", "startDate", "endDate"],
    properties: tournamentInputProperties,
  },
  TournamentCreateRequest: {
    allOf: [
      ref("TournamentInput"),
      {
        type: "object",
        properties: {
          actor: { type: "string", default: "Organizer", description: "Name recorded in the public audit log." },
          action: { type: "string", enum: ["create", "import"], default: "create" },
        },
      },
    ],
  },
  TournamentPatchRequest: {
    type: "object",
    description: "Any subset of TournamentInput fields. Unknown fields are rejected; slug is immutable.",
    properties: {
      ...tournamentInputProperties,
      slug: { ...SLUG_SCHEMA, description: "Immutable; must match the path slug if present." },
      actor: { type: "string", default: "Organizer" },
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
  Game: {
    type: "object",
    required: ["slug", "name", "shortName", "genre", "prizeBenchmarksUsd", "homepageWindowDays", "tournamentCount"],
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
        properties: Object.fromEntries(TIER_ENUM.filter((t) => t !== "Community").map((t) => [t, { type: "number" }])),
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
      startDate: { type: "string", minLength: 8 },
      endDate: { type: "string", minLength: 8 },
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
    required: ["wikitext"],
    properties: {
      wikitext: { type: "string", minLength: 1, maxLength: 200000 },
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
    },
  },
  Webhook: {
    type: "object",
    required: ["id", "url", "events", "active", "createdAt"],
    properties: {
      id: { type: "string" },
      url: { type: "string" },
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
      url: { type: "string", format: "uri", description: "Public HTTPS endpoint. Private and localhost targets are rejected in production." },
      events: { type: "array", items: enumOf(WEBHOOK_EVENT_ENUM), minItems: 1, maxItems: 10 },
      gameFilter: { type: ["string", "null"], enum: [...GAMES_ENUM, null], description: "Only deliver events for this game." },
    },
  },
  WebhookRegisterResponse: {
    type: "object",
    required: ["webhook", "signatureHeader", "signatureEnabled"],
    properties: {
      webhook: ref("Webhook"),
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
  { name: "calendar", description: "RFC 5545 iCal subscription feeds." },
  { name: "games", description: "Supported games and live tournament counts." },
  { name: "rules", description: "Tier and homepage visibility evaluation." },
  { name: "import", description: "Liquipedia wikitext conversion." },
  { name: "revisions", description: "Public audit log." },
  { name: "webhooks", description: "Webhook subscriptions and deliveries." },
  { name: "meta", description: "API metadata." },
];

const paths: Record<string, Record<string, unknown>> = {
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
      description:
        "Creates a tournament, records a revision in the public audit log, and fires the `tournament.created` webhook.",
      requestBody: jsonBody("Tournament payload.", ref("TournamentCreateRequest")),
      responses: {
        201: jsonResponse("Created. Location header points at the new resource.", ref("Tournament")),
        400: errorResponse("Validation failed or JSON is malformed."),
        409: errorResponse("A tournament with the same slug already exists."),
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
          description: "Tournament detail as JSON, or Markdown when requested.",
          content: {
            "application/json": { schema: ref("TournamentDetail") },
            "text/markdown": { example: "# King of Europe 2027\n" },
          },
        },
        404: notFound,
      },
    },
    patch: {
      tags: ["tournaments"],
      summary: "Partially update a tournament",
      description:
        "Merges the provided fields, recalculates the tier, appends a revision, and fires `tournament.updated` (or `match.score_updated` when `bracket` is included).",
      requestBody: jsonBody("Partial tournament payload.", ref("TournamentPatchRequest")),
      responses: {
        200: jsonResponse("Updated tournament.", ref("Tournament")),
        400: errorResponse("Validation failed, unknown field, or slug change attempted."),
        404: notFound,
      },
    },
    delete: {
      tags: ["tournaments"],
      summary: "Delete a tournament",
      responses: {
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
      description: "Game configurations with published prize benchmarks, homepage windows, and live tournament counts.",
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
        "Parses `{{Infobox league}}` wikitext into a structured tournament draft and previews its tier score. Nothing is saved.",
      requestBody: jsonBody("Wikitext payload.", ref("LiquipediaImportRequest")),
      responses: {
        200: jsonResponse("Parsed draft.", ref("LiquipediaImportResponse")),
        400: errorResponse("Validation failed."),
      },
    },
  },
  "/api/v1/revisions": {
    get: {
      tags: ["revisions"],
      summary: "Browse the public audit log",
      parameters: [
        queryParam("slug", { type: "string" }, "Limit to one tournament."),
        queryParam("limit", { type: "number", minimum: 1, maximum: 200, default: 50 }, "Maximum entries, newest first."),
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
        201: jsonResponse("Registered.", ref("WebhookRegisterResponse")),
        400: errorResponse("Validation failed or URL is not an allowed public HTTPS endpoint."),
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
  "Outbound deliveries are signed with HMAC-SHA256 when OPENBRACKET_WEBHOOK_SECRET is configured: `X-OpenBracket-Signature: sha256=<hex of HMAC(secret, X-OpenBracket-Timestamp + \".\" + rawBody)>`.";

function buildSpec(origin: string): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "OpenBracket Public API",
      version: "2026.1",
      description:
        "Free, MIT-licensed REST API for the open-source esports encyclopedia, tournament calendar, and bracket platform. Every tier and homepage placement is computed by the published formula v2026.1. Send `Accept: text/markdown` to tournament endpoints for agent-friendly Markdown, subscribe to `/api/v1/calendar.ics`, and read `/llms.txt` for a machine-readable overview.",
      license: { name: "MIT", identifier: "MIT" },
      contact: { name: "OpenBracket", url: `${origin}/api-docs` },
    },
    servers: [{ url: origin, description: "This OpenBracket instance" }],
    tags,
    paths,
    components: { schemas },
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
