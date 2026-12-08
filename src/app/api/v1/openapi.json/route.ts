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

const PLAYER_SLUG_SCHEMA: Schema = {
  type: "string",
  pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
  minLength: 1,
  maxLength: 64,
};

const ID_SCHEMA: Schema = {
  type: "string",
  pattern: "^[A-Za-z0-9._-]+$",
  minLength: 1,
  maxLength: 80,
};

const ISO_DATE_SCHEMA: Schema = {
  type: "string",
  format: "date",
  pattern: "^\\d{4}-\\d{2}-\\d{2}$",
  description: "Calendar date in YYYY-MM-DD form.",
};

const URL_SCHEMA = { type: "string", maxLength: 2000 };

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
  location: { type: "string", maxLength: 160, default: "Online" },
  isLan: { type: "boolean", default: false },
  organizerSlug: { type: "string" },
  organizers: { type: "array", items: { type: "string" }, minItems: 1 },
  casters: { type: "array", items: { type: "string" }, default: [] },
  admins: { type: "array", items: { type: "string" }, default: [] },
  logoSvg: {
    type: "string",
    maxLength: 200000,
    description:
      "Inline SVG logo. Must be a single <svg> document built only from svg, g, path, circle, ellipse, rect, line, polyline, polygon, defs, linearGradient, radialGradient, stop, clipPath, mask, title, and desc. Scripts, styles, event handlers, external references, and active content are rejected.",
  },
  logoUrl: URL_SCHEMA,
  accentColor: { type: "string", maxLength: 32 },
  startDate: ISO_DATE_SCHEMA,
  endDate: { ...ISO_DATE_SCHEMA, description: "Must be on or after startDate." },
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
  participants: { type: "array", items: ref("Participant"), maxItems: 512, default: [] },
  bracket: { type: "array", items: ref("BracketRound"), maxItems: 16, default: [] },
  schedule: { type: "array", items: ref("ScheduleSlot"), maxItems: 256, default: [] },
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
          "payload_too_large",
          "invalid_liquipedia_url",
          "empty_wikitext",
          "upstream_error",
          "upstream_rate_limited",
          "upstream_unavailable",
          "upstream_timeout",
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
      id: ID_SCHEMA,
      roundId: ID_SCHEMA,
      order: { type: "number" },
      bestOf: { type: "number" },
      scheduledAt: { type: "string" },
      status: { type: "string", enum: ["pending", "live", "completed"] },
      entrantA: ref("Entrant"),
      entrantB: ref("Entrant"),
      nextMatchId: ID_SCHEMA,
      streamUrl: URL_SCHEMA,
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
      id: ID_SCHEMA,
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
      id: ID_SCHEMA,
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
      website: URL_SCHEMA,
      matcherinoId: { type: "string", maxLength: 64 },
      matcherinoUrl: URL_SCHEMA,
      twitch: { type: "string", maxLength: 200 },
      youtube: URL_SCHEMA,
      discord: URL_SCHEMA,
      liquipediaUrl: URL_SCHEMA,
      rulebookUrl: URL_SCHEMA,
    },
  },
  TournamentInput: {
    type: "object",
    description: "Full tournament payload. endDate must be on or after startDate.",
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
  PlayerLinks: {
    type: "object",
    properties: {
      website: URL_SCHEMA,
      twitch: { type: "string", maxLength: 200, description: "Handle or full URL." },
      youtube: URL_SCHEMA,
      x: URL_SCHEMA,
      statsUrl: URL_SCHEMA,
      statsLabel: { type: "string", maxLength: 80 },
    },
  },
  PlayerInput: {
    type: "object",
    description: "Player profile. Unknown fields are ignored.",
    required: ["slug", "name", "game", "country", "countryName", "region", "bio"],
    properties: {
      slug: PLAYER_SLUG_SCHEMA,
      name: { type: "string", minLength: 1, maxLength: 80 },
      fullName: { type: "string", maxLength: 120 },
      game: enumOf(GAMES_ENUM),
      country: { type: "string", minLength: 2, maxLength: 4, description: "ISO 3166-1 alpha-2 or similar short code." },
      countryName: { type: "string", minLength: 2, maxLength: 80 },
      region: { type: "string", minLength: 2, maxLength: 60 },
      team: { type: "string", maxLength: 80 },
      role: { type: "string", maxLength: 80 },
      bio: { type: "string", minLength: 10, maxLength: 1000 },
      achievements: { type: "array", items: { type: "string", maxLength: 300 }, maxItems: 50, default: [] },
      earningsUsd: { type: "number", minimum: 0 },
      avatarUrl: URL_SCHEMA,
      links: { ...ref("PlayerLinks"), description: "External profile links." },
    },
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
    required: ["slug", "name", "game", "startDate", "endDate", "status", "tier", "prizePoolUsd", "seed", "region", "confirmed", "matches"],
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
      wikitext: { type: "string", minLength: 1, maxLength: 200000, description: "Raw {{Infobox league}} wikitext." },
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
      wikitext: { type: "string", description: "Raw wikitext fetched from Liquipedia; only present when a url was supplied." },
      sourceUrl: { type: "string", format: "uri", description: "Canonical liquipedia.net URL; only present when a url was supplied." },
      resolvedTitle: { type: "string", description: "Liquipedia page title; only present when a url was supplied." },
    },
  },
  Webhook: {
    type: "object",
    required: ["id", "url", "events", "active", "createdAt"],
    description:
      "Subscription record. GET /api/v1/webhooks redacts url to the origin plus first path segment (…/••••) so bearer secrets are never exposed; POST returns the full url.",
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
  { name: "players", description: "Player directory, profiles, and tournament history." },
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
        413: errorResponse("Request body exceeds 1 MB."),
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
  "/api/v1/players": {
    get: {
      tags: ["players"],
      summary: "List players",
      description: "Every player profile sorted by name.",
      parameters: [
        queryParam("game", enumOf(GAMES_ENUM), "Filter by game slug."),
        queryParam("region", { type: "string" }, "Exact region match, case-insensitive (e.g. Europe, The World)."),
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
      description:
        "Upserts the profile by slug: 201 with a Location header when the slug is new, 200 when an existing profile was replaced.",
      requestBody: jsonBody("Player profile.", ref("PlayerInput")),
      responses: {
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
        queryParam("format", enumOf(["markdown"]), "Force the Markdown dossier, e.g. for a plain browser link."),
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
      description:
        "Returns every subscription with its url redacted to the origin plus first path segment (…/••••). Register a webhook to receive the full url.",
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
        201: jsonResponse("Registered. The full url is returned once, here.", ref("WebhookRegisterResponse")),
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
      description: "Unregisters the endpoint. No further deliveries are attempted.",
      responses: {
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
