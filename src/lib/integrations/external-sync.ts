import crypto from "node:crypto";
import type { ZodError } from "zod";
import { listWebhooks } from "@/db/repository";
import { exportTournamentMarkdown } from "@/lib/exporters/tournament-export";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { calculateTier } from "@/lib/rules/tier-calculator";
import type {
  ExternalLinks,
  RevisionRecord,
  TierEvaluation,
  TournamentRecord,
  VisibilityEvaluation,
  WebhookRecord,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Public API response helpers shared by /api/v1 routes
// ---------------------------------------------------------------------------

export const PUBLIC_CACHE_CONTROL =
  "public, max-age=60, stale-while-revalidate=300";
export const FEED_CACHE_CONTROL =
  "public, max-age=300, stale-while-revalidate=900";

export function apiJson(
  data: unknown,
  options: { status?: number; cache?: string; headers?: Record<string, string> } = {}
): Response {
  return Response.json(data, {
    status: options.status ?? 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": options.cache ?? "no-store",
      ...options.headers,
    },
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown[]
): Response {
  return apiJson(
    details ? { error: code, message, details } : { error: code, message },
    { status }
  );
}

export function apiText(
  body: string,
  options: {
    contentType: string;
    cache?: string;
    headers?: Record<string, string>;
  }
): Response {
  return new Response(body, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": options.cache ?? "no-store",
      "Content-Type": options.contentType,
      ...options.headers,
    },
  });
}

export function readQuery(request: Request): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams) {
    if (value !== "" && !(key in query)) query[key] = value;
  }
  return query;
}

export function requestOrigin(request: Request): string {
  return new URL(request.url).origin;
}

export function acceptsMarkdown(request: Request): boolean {
  return Boolean(request.headers.get("accept")?.includes("text/markdown"));
}

export function optionsResponse(methods: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": methods,
      "Access-Control-Allow-Headers": "Content-Type, Accept",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export const MAX_JSON_BODY_BYTES = 1_048_576;

const utf8Encoder = new TextEncoder();

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength &&
    /^\d+$/.test(declaredLength) &&
    Number(declaredLength) > MAX_JSON_BODY_BYTES
  ) {
    return { ok: false, response: payloadTooLargeResponse() };
  }
  try {
    const text = await request.text();
    if (utf8Encoder.encode(text).length > MAX_JSON_BODY_BYTES) {
      return { ok: false, response: payloadTooLargeResponse() };
    }
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: apiError(400, "invalid_json", "Request body must be valid JSON."),
    };
  }
}

function payloadTooLargeResponse(): Response {
  return apiError(
    413,
    "payload_too_large",
    "Request body must be 1 MB or smaller."
  );
}

export function validationErrorResponse(error: ZodError): Response {
  return apiError(
    400,
    "validation_error",
    "Request validation failed.",
    error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }))
  );
}

export function internalErrorResponse(error: unknown): Response {
  console.error("[api] unexpected error", error);
  return apiError(500, "internal_error", "Unexpected server error.");
}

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

function mdCell(value: unknown): string {
  return String(value ?? "")
    .replaceAll("|", "\\|")
    .replace(/\r?\n/g, " ");
}

export function renderTournamentMarkdown(
  tournament: PublicTournament,
  revisions: PublicRevision[] = [],
  baseUrl?: string
): string {
  const { tierEvaluation, visibility } = tournament;
  const sections: string[] = [
    "## Tier evaluation",
    "",
    tierEvaluation.rationale,
    "",
    "| Criterion | Score | Detail |",
    "| --- | --- | --- |",
    ...tierEvaluation.criteria.map(
      (criterion) =>
        `| ${mdCell(criterion.label)} | ${criterion.score}/${criterion.maxScore} | ${mdCell(criterion.detail)} |`
    ),
    "",
    "## Homepage visibility",
    "",
    `- **Placement:** ${visibility.placement}`,
    `- **Visible on homepage:** ${visibility.visibleOnHomepage ? "yes" : "no"}`,
    `- **Days until start:** ${visibility.daysUntilStart} (window: ${visibility.windowDaysForTier} days)`,
    `- **Reason:** ${visibility.reason}`,
    `- **Rule reference:** ${visibility.ruleRef}`,
    "",
  ];
  if (revisions.length > 0) {
    sections.push(
      "## Edit history",
      "",
      ...revisions.map(
        (revision) =>
          `- ${revision.createdAt} — ${revision.actor} (${revision.action}): ${revision.summary}`
      ),
      ""
    );
  }
  const dossier = exportTournamentMarkdown(tournament, { baseUrl });
  return `${dossier.trimEnd()}\n\n${sections.join("\n")}`;
}

// ---------------------------------------------------------------------------
// Stream & external link badges
// ---------------------------------------------------------------------------

export type StreamLinkKind =
  | "twitch"
  | "youtube"
  | "matcherino"
  | "discord"
  | "website";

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
  const match = raw.match(
    /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([^/?#]+)/i
  );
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
  const channel = parsed.pathname.match(
    /^\/(@[\w.-]+|channel\/[\w-]+|c\/[\w.-]+)/
  )?.[1];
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

// ---------------------------------------------------------------------------
// Matcherino crowdfunding summaries
// ---------------------------------------------------------------------------

export const MATCHERINO_API_URL =
  "https://api.matcherino.com/__api/bounties/findById";
export const MATCHERINO_TIMEOUT_MS = 4000;
const MATCHERINO_CENTS_PER_USD = 100;

export interface MatcherinoSummary {
  matcherinoId: string;
  ok: boolean;
  title: string | null;
  status: string | null;
  balanceUsd: number | null;
  goalUsd: number | null;
  contributionCount: number | null;
  progressPercent: number | null;
  updatedAt: string | null;
  fetchedAt: string;
  error: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toUsd(cents: unknown): number | null {
  return typeof cents === "number" && Number.isFinite(cents)
    ? Math.round(cents) / MATCHERINO_CENTS_PER_USD
    : null;
}

export function normalizeMatcherinoResponse(
  raw: unknown,
  matcherinoId: string,
  fetchedAt: string = new Date().toISOString()
): MatcherinoSummary {
  const envelope = asRecord(raw);
  const body =
    asRecord(envelope?.body) ??
    (envelope?.balance !== undefined || envelope?.meta !== undefined
      ? envelope
      : null);
  const base = {
    matcherinoId,
    fetchedAt,
    title: null,
    status: null,
    balanceUsd: null,
    goalUsd: null,
    contributionCount: null,
    progressPercent: null,
    updatedAt: null,
  };
  if (!body) {
    const message = asRecord(envelope?.error)?.message;
    return {
      ...base,
      ok: false,
      error:
        typeof message === "string" && message
          ? message
          : "Matcherino returned no bounty data.",
    };
  }
  const balanceUsd = toUsd(body.balance);
  const goalUsd = toUsd(asRecord(body.meta)?.goal);
  const transactions = Array.isArray(body.transactions)
    ? body.transactions
    : null;
  const contributionCount =
    transactions !== null
      ? transactions.filter((tx) => asRecord(tx)?.action === "donate").length
      : typeof body.donorCount === "number"
        ? body.donorCount
        : null;
  const progressPercent =
    balanceUsd !== null && goalUsd && goalUsd > 0
      ? Math.round((balanceUsd / goalUsd) * 1000) / 10
      : null;
  return {
    ...base,
    ok: true,
    error: null,
    title: typeof body.title === "string" ? body.title : null,
    status: typeof body.status === "string" ? body.status : null,
    balanceUsd,
    goalUsd,
    contributionCount,
    progressPercent,
    updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : null,
  };
}

export async function fetchMatcherinoSummary(
  matcherinoId: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<MatcherinoSummary> {
  const fetchedAt = new Date().toISOString();
  const id = matcherinoId.trim();
  const fail = (error: string): MatcherinoSummary => ({
    matcherinoId: id,
    ok: false,
    title: null,
    status: null,
    balanceUsd: null,
    goalUsd: null,
    contributionCount: null,
    progressPercent: null,
    updatedAt: null,
    fetchedAt,
    error,
  });
  if (!/^\d+$/.test(id)) return fail("Invalid Matcherino bounty id.");

  try {
    const response = await (options.fetchImpl ?? fetch)(
      `${MATCHERINO_API_URL}?id=${encodeURIComponent(id)}`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(options.timeoutMs ?? MATCHERINO_TIMEOUT_MS),
        cache: "no-store",
      }
    );
    if (!response.ok) return fail(`Matcherino responded with HTTP ${response.status}.`);
    return normalizeMatcherinoResponse(await response.json(), id, fetchedAt);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Matcherino request failed.");
  }
}

// ---------------------------------------------------------------------------
// Webhook dispatch
// ---------------------------------------------------------------------------

export const WEBHOOK_EVENTS = [
  "tournament.created",
  "tournament.updated",
  "match.score_updated",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const WEBHOOK_SIGNATURE_HEADER = "X-OpenBracket-Signature";
export const WEBHOOK_EVENT_HEADER = "X-OpenBracket-Event";
export const WEBHOOK_TIMESTAMP_HEADER = "X-OpenBracket-Timestamp";
export const WEBHOOK_DELIVERY_HEADER = "X-OpenBracket-Delivery";
export const WEBHOOK_TIMEOUT_MS = 3000;
export const WEBHOOK_SECRET_ENV = "OPENBRACKET_WEBHOOK_SECRET";
export const WEBHOOK_ALLOW_PRIVATE_ENV = "OPENBRACKET_WEBHOOK_ALLOW_PRIVATE";

export function isWebhookEvent(value: string): value is WebhookEvent {
  return (WEBHOOK_EVENTS as readonly string[]).includes(value);
}

export function getWebhookSecret(): string | undefined {
  const secret = process.env[WEBHOOK_SECRET_ENV];
  return secret ? secret.trim() : undefined;
}

export function signWebhookPayload(
  secret: string,
  timestamp: number,
  rawBody: string
): string {
  return `sha256=${crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex")}`;
}

export function selectWebhooksForEvent(
  webhooks: WebhookRecord[],
  event: string,
  game?: string
): WebhookRecord[] {
  return webhooks.filter(
    (webhook) =>
      webhook.active &&
      webhook.events.includes(event) &&
      (!webhook.gameFilter || webhook.gameFilter === game)
  );
}

function isPrivateIPv4(address: string): boolean {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(address)) return false;
  const [a = 0, b = 0, c = 0] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (address.startsWith("192.0.0.") || address.startsWith("192.0.2."))) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && address.startsWith("198.51.100.")))) ||
    (a === 203 && address.startsWith("203.0.113.")) ||
    a >= 224
  );
}

/** Expands an IPv6 address (including `::` compression and embedded IPv4) into 8 numeric groups. */
function ipv6Groups(address: string): number[] | null {
  const [body] = address.split("%");
  const halves = body.split("::");
  if (halves.length > 2) return null;
  const parseHalf = (half: string): number[] | null => {
    if (!half) return [];
    const parts = half.split(":");
    const last = parts[parts.length - 1] ?? "";
    if (last.includes(".")) {
      const octets = last.split(".").map(Number);
      if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
      parts.splice(parts.length - 1, 1, ((octets[0]! << 8) | octets[1]!).toString(16), ((octets[2]! << 8) | octets[3]!).toString(16));
    }
    const groups: number[] = [];
    for (const part of parts) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return null;
      groups.push(Number.parseInt(part, 16));
    }
    return groups;
  };
  const head = parseHalf(halves[0] ?? "");
  const tail = halves.length === 2 ? parseHalf(halves[1] ?? "") : [];
  if (!head || !tail) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 0 || (halves.length === 1 && missing !== 0)) return null;
  return [...head, ...Array<number>(missing).fill(0), ...tail];
}

function matchesIpv6Prefix(groups: number[], prefix: string, bits: number): boolean {
  const base = ipv6Groups(prefix);
  if (!base) return false;
  const full = Math.floor(bits / 16);
  const remainder = bits % 16;
  for (let i = 0; i < full; i += 1) {
    if (groups[i] !== base[i]) return false;
  }
  if (remainder === 0) return true;
  const mask = (0xffff << (16 - remainder)) & 0xffff;
  return (groups[full]! & mask) === (base[full]! & mask);
}

const IPV6_EMBEDDED_IPV4_PREFIXES: Array<[string, number]> = [
  ["::ffff:0:0", 96],
  ["::", 96],
];

const PRIVATE_IPV6_RANGES: Array<[string, number]> = [
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link local
  ["fec0::", 10], // site local (deprecated)
  ["64:ff9b::", 96], // NAT64 well-known prefix
  ["64:ff9b:1::", 48], // NAT64 local-use prefix
  ["100::", 64], // discard only
  ["2001::", 32], // Teredo
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4
];

function isPrivateIPv6(address: string): boolean {
  const groups = ipv6Groups(address.slice(1, -1).toLowerCase());
  if (!groups) return true;
  if (groups.every((group) => group === 0)) return true;
  if (groups[7] === 1 && groups.slice(0, 7).every((group) => group === 0)) {
    return true;
  }
  for (const [prefix, bits] of IPV6_EMBEDDED_IPV4_PREFIXES) {
    if (matchesIpv6Prefix(groups, prefix, bits)) {
      const embedded = `${groups[6]! >> 8}.${groups[6]! & 0xff}.${groups[7]! >> 8}.${groups[7]! & 0xff}`;
      return isPrivateIPv4(embedded);
    }
  }
  return PRIVATE_IPV6_RANGES.some(([prefix, bits]) => matchesIpv6Prefix(groups, prefix, bits));
}

// wildcard DNS services that resolve arbitrary names to 127.0.0.1 or LAN IPs
const WILDCARD_DNS_SUFFIXES = ["localtest.me", "nip.io", "sslip.io"];

export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.endsWith(".home.arpa") ||
    WILDCARD_DNS_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  ) {
    return true;
  }
  if (host.startsWith("[")) return isPrivateIPv6(host);
  return isPrivateIPv4(host);
}

export function isPrivateWebhookAllowed(): boolean {
  const flag = process.env[WEBHOOK_ALLOW_PRIVATE_ENV];
  if (flag === "1" || flag === "true") return true;
  return process.env.NODE_ENV !== "production";
}

const WEBHOOK_REDACTED_SEGMENT = "\u2022\u2022\u2022\u2022";

/**
 * Keeps the origin and first path segment of a webhook URL so subscriptions
 * stay recognizable while bearer secrets in the path are never exposed.
 */
export function redactWebhookUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return WEBHOOK_REDACTED_SEGMENT;
  }
  const segment = parsed.pathname.split("/").find(Boolean);
  return `${parsed.origin}/${segment ? `${segment}/` : ""}${WEBHOOK_REDACTED_SEGMENT}`;
}

export interface WebhookUrlCheck {
  ok: boolean;
  reason?: string;
}

export function checkWebhookUrl(
  url: string,
  options: { allowPrivate?: boolean } = {}
): WebhookUrlCheck {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "Malformed webhook URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "Webhook URLs must use https." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "Webhook URLs must not embed credentials." };
  }
  const allowPrivate = options.allowPrivate ?? isPrivateWebhookAllowed();
  if (!allowPrivate && isPrivateHostname(parsed.hostname)) {
    return {
      ok: false,
      reason: "Private, loopback, and link-local webhook targets are not allowed.",
    };
  }
  return { ok: true };
}

export interface WebhookDispatchResult {
  matched: number;
  delivered: number;
  failed: number;
}

async function deliverWebhook(
  webhook: WebhookRecord,
  event: string,
  payload: Record<string, unknown>,
  secret: string | undefined
): Promise<boolean> {
  const check = checkWebhookUrl(webhook.url);
  if (!check.ok) {
    console.error(`[webhooks] skipping ${webhook.id}: ${check.reason}`);
    return false;
  }
  const rawBody = JSON.stringify({
    event,
    sentAt: new Date().toISOString(),
    data: payload,
  });
  const timestamp = Date.now();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "OpenBracket-Webhooks/1.0",
    [WEBHOOK_EVENT_HEADER]: event,
    [WEBHOOK_TIMESTAMP_HEADER]: String(timestamp),
    [WEBHOOK_DELIVERY_HEADER]: crypto.randomUUID(),
  };
  if (secret) {
    headers[WEBHOOK_SIGNATURE_HEADER] = signWebhookPayload(
      secret,
      timestamp,
      rawBody
    );
  }

  try {
    const response = await fetch(webhook.url, {
      method: "POST",
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      redirect: "manual",
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function dispatchWebhooks(
  event: string,
  payload: Record<string, unknown>,
  game?: string
): Promise<WebhookDispatchResult> {
  let targets: WebhookRecord[];
  try {
    targets = selectWebhooksForEvent(await listWebhooks(), event, game);
  } catch (error) {
    console.error("[webhooks] could not load webhook subscriptions", error);
    return { matched: 0, delivered: 0, failed: 0 };
  }

  const secret = getWebhookSecret();
  const outcomes = await Promise.all(
    targets.map((webhook) =>
      deliverWebhook(webhook, event, payload, secret)
    )
  );
  const delivered = outcomes.filter(Boolean).length;
  const failed = outcomes.length - delivered;
  if (failed > 0) {
    console.error(
      `[webhooks] ${event}: ${failed}/${targets.length} delivery attempts failed`
    );
  }
  return { matched: targets.length, delivered, failed };
}
