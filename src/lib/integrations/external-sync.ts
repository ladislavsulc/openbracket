import crypto from "node:crypto";
import { listWebhooks } from "@/db/repository";
import { exportTournamentMarkdown } from "@/lib/exporters/tournament-export";
import type { TournamentRecord, WebhookRecord } from "@/lib/types";
import type { PublicRevision, PublicTournament } from "./public-data";

export * from "./api-http";
export * from "./public-data";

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
 * A receiver may put a bearer token in any path segment. Keep just the origin.
 */
export function redactWebhookUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return WEBHOOK_REDACTED_SEGMENT;
  }
  return `${parsed.origin}/${WEBHOOK_REDACTED_SEGMENT}`;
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
  rawBody: string,
  sharedHeaders: Record<string, string>
): Promise<boolean> {
  const check = checkWebhookUrl(webhook.url);
  if (!check.ok) {
    console.error(`[webhooks] skipping ${webhook.id}: ${check.reason}`);
    return false;
  }
  try {
    const response = await fetch(webhook.url, {
      method: "POST",
      headers: { ...sharedHeaders, [WEBHOOK_DELIVERY_HEADER]:crypto.randomUUID() },
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      redirect: "manual",
      cache: "no-store",
    });
    await response.body?.cancel();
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

  if (!targets.length) return { matched:0, delivered:0, failed:0 };
  // Serialize and sign a large draw once, even when many tools follow it.
  const secret = getWebhookSecret();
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
  };
  if (secret) {
    headers[WEBHOOK_SIGNATURE_HEADER] = signWebhookPayload(
      secret,
      timestamp,
      rawBody
    );
  }

  const outcomes: boolean[] = [];
  for (let i=0; i<targets.length; i+=5) {
    outcomes.push(...await Promise.all(targets.slice(i,i+5).map(
      webhook => deliverWebhook(webhook,event,rawBody,headers)
    )));
  }
  const delivered = outcomes.filter(Boolean).length;
  const failed = outcomes.length - delivered;
  if (failed > 0) {
    console.error(
      `[webhooks] ${event}: ${failed}/${targets.length} delivery attempts failed`
    );
  }
  return { matched: targets.length, delivered, failed };
}
