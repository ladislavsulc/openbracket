"use client";

import {
  ArrowUpRight,
  Bot,
  Braces,
  Calendar,
  Check,
  Copy,
  KeyRound,
  ShieldCheck,
  Terminal,
  Webhook,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const BASE = "https://openbrackets.org";
const CONTAINER =
  "mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14";
const PANEL = "min-w-0 rounded-card border border-line bg-surface";
const EYEBROW =
  "font-mono text-xs uppercase tracking-[0.18em] text-amber";
const SECTION_TITLE = "font-display text-2xl font-semibold tracking-tight text-chalk sm:text-3xl";
const SECTION_LEAD = "mt-3 max-w-3xl text-[15px] leading-7 text-pewter";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

const METHOD_STYLES: Record<Method, string> = {
  GET: "border-emerald/35 bg-emerald/10 text-emerald",
  POST: "border-amber/35 bg-amber/10 text-amber",
  PATCH: "border-ice/35 bg-ice/10 text-ice",
  DELETE: "border-crimson/35 bg-crimson/10 text-[#ff7a80]",
};

interface Endpoint {
  method: Method;
  path: string;
  description: string;
  curl: string;
}

const ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: "/api/v1/tournaments",
    description:
      "List every tournament with its computed tier evaluation and homepage visibility. Filters: game, tier, status, q.",
    curl: `curl "${BASE}/api/v1/tournaments?game=aoe2&tier=S&status=upcoming"`,
  },
  {
    method: "POST",
    path: "/api/v1/tournaments",
    description:
      "Create a tournament. Optional actor and action fields are written to the public audit log. 409 on slug collision.",
    curl: `curl -X POST "${BASE}/api/v1/tournaments" \\
  -H "Content-Type: application/json" \\
  -d '{"slug":"spring-cup-2027","name":"Spring Cup 2027","game":"aoe2","summary":"A 16-player invitational for the AoE2 community.","organizerSlug":"community","organizers":["Spring Cup Team"],"startDate":"2027-03-05","endDate":"2027-03-07","participantCount":16,"prizePoolUsd":500,"links":{"twitch":"https://twitch.tv/springcup"}}'`,
  },
  {
    method: "GET",
    path: "/api/v1/tournaments/{slug}",
    description:
      "Full record with tierEvaluation, visibility, normalized stream links, and revisions. Send Accept: text/markdown for Markdown.",
    curl: `curl -H "Accept: text/markdown" "${BASE}/api/v1/tournaments/king-of-europe-2027"`,
  },
  {
    method: "PATCH",
    path: "/api/v1/tournaments/{slug}",
    description:
      "Partial update. Unknown fields are rejected, slugs are immutable, and the tier is recalculated. Fires a webhook.",
    curl: `curl -X PATCH "${BASE}/api/v1/tournaments/spring-cup-2027" \\
  -H "Content-Type: application/json" \\
  -d '{"prizePoolUsd":1200,"actor":"Spring Cup Team"}'`,
  },
  {
    method: "DELETE",
    path: "/api/v1/tournaments/{slug}",
    description: "Delete a tournament and record the removal in the audit log.",
    curl: `curl -X DELETE "${BASE}/api/v1/tournaments/spring-cup-2027"`,
  },
  {
    method: "GET",
    path: "/api/v1/tournaments/{slug}/ical",
    description: "RFC 5545 calendar for a single tournament.",
    curl: `curl "${BASE}/api/v1/tournaments/king-of-europe-2027/ical"`,
  },
  {
    method: "GET",
    path: "/api/v1/tournaments/{slug}/export",
    description: "Download as a file. format=json (default) | yaml | markdown | ical.",
    curl: `curl -OJ "${BASE}/api/v1/tournaments/king-of-europe-2027/export?format=yaml"`,
  },
  {
    method: "GET",
    path: "/api/v1/calendar.ics",
    description:
      "Multi-tournament iCal subscription feed. Optional game and tier filters produce per-game and per-tier feeds.",
    curl: `curl "${BASE}/api/v1/calendar.ics?game=aoe2"`,
  },
  {
    method: "GET",
    path: "/api/v1/games",
    description:
      "Supported games with published prize benchmarks, homepage windows, and live tournament counts.",
    curl: `curl "${BASE}/api/v1/games"`,
  },
  {
    method: "GET",
    path: "/api/v1/players",
    description:
      "List native player and team profiles with earnings, team, country, region, and links. Filters: game, region, q.",
    curl: `curl "${BASE}/api/v1/players?game=aoe2&region=Europe"`,
  },
  {
    method: "POST",
    path: "/api/v1/players",
    description:
      "Create or update a player or team profile. 201 on create, 200 on update, and the slug is the immutable key.",
    curl: `curl -X POST "${BASE}/api/v1/players" \\
  -H "Content-Type: application/json" \\
  -d '{"slug":"theviper","name":"TheViper","game":"aoe2","country":"NO","countryName":"Norway","region":"Europe","team":"Team Secret","role":"Player","bio":"Widely regarded as the greatest Age of Empires II player of all time."}'`,
  },
  {
    method: "GET",
    path: "/api/v1/players/{slug}",
    description:
      "Profile with tournament history and matches. Send Accept: text/markdown or ?format=markdown for a Markdown dossier.",
    curl: `curl "${BASE}/api/v1/players/theviper?format=markdown"`,
  },
  {
    method: "POST",
    path: "/api/v1/rules/evaluate",
    description:
      "Run calculateTier and evaluateHomepageVisibility for a candidate payload without saving anything.",
    curl: `curl -X POST "${BASE}/api/v1/rules/evaluate" \\
  -H "Content-Type: application/json" \\
  -d '{"game":"aoe2","startDate":"2027-03-05","endDate":"2027-03-07","prizePoolUsd":5000,"participantCount":32,"topRankedCount":10,"isLan":true,"verifiedOrganizer":true}'`,
  },
  {
    method: "POST",
    path: "/api/v1/import/liquipedia",
    description:
      "Convert Liquipedia wikitext into a structured draft with a live tier preview. Nothing is saved. Send either { wikitext } or { url }, a liquipedia.net tournament URL.",
    curl: `curl -X POST "${BASE}/api/v1/import/liquipedia" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://liquipedia.net/ageofempires/Spring_Cup/2027"}'`,
  },
  {
    method: "GET",
    path: "/api/v1/revisions",
    description:
      "Transparent public audit log of every create, update, score update, import, and delete.",
    curl: `curl "${BASE}/api/v1/revisions?slug=king-of-europe-2027&limit=20"`,
  },
  {
    method: "GET",
    path: "/api/v1/webhooks",
    description: "List registered webhook subscriptions.",
    curl: `curl "${BASE}/api/v1/webhooks"`,
  },
  {
    method: "POST",
    path: "/api/v1/webhooks",
    description:
      "Register an HTTPS endpoint for one or more events. Private and localhost targets are rejected in production.",
    curl: `curl -X POST "${BASE}/api/v1/webhooks" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://example.com/hooks/openbracket","events":["tournament.created","match.score_updated"],"gameFilter":"aoe2"}'`,
  },
  {
    method: "DELETE",
    path: "/api/v1/webhooks/{id}",
    description:
      "Remove a registered webhook subscription. Future events no longer deliver to it.",
    curl: `curl -X DELETE "${BASE}/api/v1/webhooks/wh_8f2c1a"`,
  },
  {
    method: "GET",
    path: "/api/v1/openapi.json",
    description: "Complete OpenAPI 3.1 specification for client generation.",
    curl: `curl "${BASE}/api/v1/openapi.json" -o openapi.json`,
  },
];

const WEBHOOK_EVENTS = [
  {
    event: "tournament.created",
    trigger: "POST /api/v1/tournaments succeeds",
    payload: "tournament (full record + tierEvaluation + visibility)",
  },
  {
    event: "tournament.updated",
    trigger: "PATCH without a bracket field",
    payload: "tournament (summary), changedKeys",
  },
  {
    event: "match.score_updated",
    trigger: "PATCH includes a bracket field",
    payload: "tournament (summary), changedKeys, matches[]",
  },
];

const WEBHOOK_HEADERS = [
  ["X-OpenBracket-Event", "Event name, e.g. tournament.created"],
  ["X-OpenBracket-Timestamp", "Unix milliseconds used in the signature"],
  ["X-OpenBracket-Delivery", "Unique UUID for this attempt"],
  [
    "X-OpenBracket-Signature",
    "sha256=<hex> when OPENBRACKET_WEBHOOK_SECRET is set",
  ],
];

const VERIFY_SNIPPET = `import crypto from "node:crypto";

export async function POST(request) {
  const raw = await request.text();
  const timestamp = request.headers.get("x-openbracket-timestamp") ?? "";
  const received = request.headers.get("x-openbracket-signature") ?? "";
  const expected =
    "sha256=" +
    crypto
      .createHmac("sha256", process.env.OPENBRACKET_WEBHOOK_SECRET)
      .update(timestamp + "." + raw)
      .digest("hex");

  const valid =
    received.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
  if (!valid) return new Response("Invalid signature", { status: 401 });

  const { event, sentAt, data } = JSON.parse(raw);
  // react to event here
  return new Response("ok");
}`;

const QUICK_LINKS = [
  {
    href: "/api/v1/tournaments",
    label: "Tournaments",
    description: "Live JSON directory with tier and visibility",
    icon: Braces,
  },
  {
    href: "/api/v1/calendar.ics",
    label: "Calendar feed",
    description: "Subscribe from Google, Apple, or Outlook",
    icon: Calendar,
  },
  {
    href: "/api/v1/openapi.json",
    label: "OpenAPI 3.1",
    description: "Machine-readable schema for codegen",
    icon: Terminal,
  },
  {
    href: "/llms.txt",
    label: "llms.txt",
    description: "Agent-readable overview and directory",
    icon: Bot,
  },
];

const PRINCIPLES = [
  {
    icon: KeyRound,
    title: "No API keys",
    body: "Every public GET is open. No signup, no tokens, no OAuth dance for read access.",
  },
  {
    icon: Zap,
    title: "No rate-limit hoops",
    body: "Community tools, bots, and embeds are welcome. Responses cache at the edge so you do not have to hammer us.",
  },
  {
    icon: ShieldCheck,
    title: "Transparent by construction",
    body: "Tiers and homepage placement come from the published formula v2026.1 and land in a public audit log.",
  },
];

const SECTION_NAV = [
  ["#overview", "Overview"],
  ["#endpoints", "Endpoints"],
  ["#quickstart", "Quick start"],
  ["#agents", "Agent readiness"],
  ["#webhooks", "Webhooks"],
];

function CopyButton({
  value,
  label = "Copy",
  compact = false,
}: {
  value: string;
  label?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied to clipboard" : `Copy ${label === "Copy" ? "code" : label} to clipboard`}
      className={`inline-flex items-center gap-1.5 rounded-md border font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
        compact ? "px-2 py-1" : "px-2.5 py-1.5"
      } ${
        copied
          ? "border-emerald/40 bg-emerald/10 text-[#45d993]"
          : "border-line bg-elevated text-pewter hover:border-amber/50 hover:text-chalk"
      }`}
    >
      {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

function MethodBadge({ method }: { method: Method }) {
  return (
    <span
      className={`inline-flex w-[64px] justify-center rounded-md border py-0.5 font-mono text-[11px] font-semibold tracking-wider ${METHOD_STYLES[method]}`}
    >
      {method}
    </span>
  );
}

function CodeBlock({
  label,
  code,
  language = "bash",
}: {
  label: string;
  code: string;
  language?: string;
}) {
  return (
    <div className={`${PANEL} min-w-0 overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-line bg-elevated/60 px-4 py-2">
        <span className="font-mono text-xs text-meta">{label}</span>
        <CopyButton value={code} compact />
      </div>
      <pre
        tabIndex={0}
        className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-6 text-chalk"
      >
        <code className={`language-${language}`}>{code}</code>
      </pre>
    </div>
  );
}

function Section({
  id,
  eyebrow,
  title,
  lead,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 py-10 sm:py-14">
      <p className={EYEBROW}>{eyebrow}</p>
      <h2 className={`${SECTION_TITLE} mt-2`}>{title}</h2>
      <p className={SECTION_LEAD}>{lead}</p>
      <div className="mt-8">{children}</div>
    </section>
  );
}

export function ApiDocsClient() {
  return (
    <div className={CONTAINER}>
      <header className="border-b border-line pb-10 pt-4 sm:pb-14">
        <p className={EYEBROW}>Developer platform</p>
        <h1 className="font-display mt-3 max-w-4xl text-4xl font-semibold tracking-tight text-chalk sm:text-5xl lg:text-6xl">
          One open API. Every bracket, calendar, and rule.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-pewter sm:text-lg">
          OpenBracket is MIT-licensed open source. The whole encyclopedia is
          available as clean JSON, Markdown, YAML, and iCal with no scraping, no
          API keys, and no rate-limit negotiations. Built for organizers, bots,
          embeds, and coding agents.
        </p>

        <div className="mt-6 flex flex-wrap gap-2 font-mono text-xs">
          {["MIT license", "OpenAPI 3.1", "Formula v2026.1", "CORS enabled", "Webhooks"].map(
            (badge) => (
              <span
                key={badge}
                className="rounded-full border border-line bg-surface px-3 py-1 text-pewter"
              >
                {badge}
              </span>
            )
          )}
        </div>

        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {SECTION_NAV.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="text-pewter underline decoration-line underline-offset-4 transition-colors hover:text-chalk hover:decoration-amber"
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_LINKS.map(({ href, label, description, icon: Icon }) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${PANEL} group flex flex-col gap-3 p-5 transition-colors hover:border-amber/50`}
            >
              <div className="flex items-center justify-between">
                <Icon className="size-5 text-amber" aria-hidden />
                <ArrowUpRight
                  className="size-4 text-meta transition-colors group-hover:text-amber"
                  aria-hidden
                />
              </div>
              <div>
                <p className="font-mono text-sm font-semibold text-chalk">{label}</p>
                <p className="mt-1 text-sm text-pewter">{description}</p>
                <p className="mt-2 truncate font-mono text-xs text-meta">{href}</p>
              </div>
            </a>
          ))}
        </div>
      </header>

      <Section
        id="overview"
        eyebrow="Why it is open"
        title="Zero scraping. Zero gatekeeping."
        lead="Legacy esports wikis bury data behind templates and restrictive API rules. OpenBracket publishes the dataset directly, so community tools can ship without asking permission."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {PRINCIPLES.map(({ icon: Icon, title, body }) => (
            <div key={title} className={`${PANEL} p-5`}>
              <Icon className="size-5 text-ice" aria-hidden />
              <h3 className="font-display mt-4 text-lg font-semibold text-chalk">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-pewter">{body}</p>
            </div>
          ))}
        </div>
        <div className={`${PANEL} mt-4 p-5`}>
          <h3 className="font-display text-lg font-semibold text-chalk">
            Conventions
          </h3>
          <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm text-pewter md:grid-cols-2">
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">
                Base URL
              </dt>
              <dd className="mt-1 font-mono text-chalk">/api/v1</dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">
                CORS &amp; caching
              </dt>
              <dd className="mt-1">
                Public GETs send <code className="font-mono text-chalk">Access-Control-Allow-Origin: *</code>{" "}
                and a 60-second public cache; feeds cache for 5 minutes.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">
                Errors
              </dt>
              <dd className="mt-1">
                JSON <code className="font-mono text-chalk">{"{ error, message, details? }"}</code>{" "}
                with 400 for validation, 404 for unknown slugs, 409 for slug conflicts, 500 for surprises.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">
                Audit trail
              </dt>
              <dd className="mt-1">
                Every write accepts an <code className="font-mono text-chalk">actor</code> and lands in{" "}
                <code className="font-mono text-chalk">/api/v1/revisions</code>.
              </dd>
            </div>
          </dl>
        </div>
      </Section>

      <Section
        id="endpoints"
        eyebrow="Reference"
        title="Endpoint reference"
        lead="Every route below is live on this instance. Copy a curl command, paste it into a terminal, and you have real data."
      >
        <div className={`${PANEL} min-w-0 overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <caption className="sr-only">OpenBracket public API endpoints</caption>
              <thead>
                <tr className="border-b border-line bg-elevated/60 font-mono text-xs uppercase tracking-wider text-pewter">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Path
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Description
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    curl
                  </th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map((endpoint) => (
                  <tr key={`${endpoint.method} ${endpoint.path}`} className="border-b border-line/60 last:border-0">
                    <td className="px-4 py-3 align-top">
                      <MethodBadge method={endpoint.method} />
                    </td>
                    <td className="px-4 py-3 align-top font-mono text-[13px] text-chalk">
                      {endpoint.path}
                    </td>
                    <td className="px-4 py-3 align-top text-pewter">{endpoint.description}</td>
                    <td className="px-4 py-3 text-right align-top">
                      <CopyButton value={endpoint.curl} label="curl" compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <Section
        id="quickstart"
        eyebrow="Quick start"
        title="From zero to live data"
        lead="Three requests cover most integrations: list the directory, read one tournament as Markdown, and evaluate a hypothetical event against the published rules."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <CodeBlock label="List S-Tier AoE2 tournaments" code={`curl "${BASE}/api/v1/tournaments?game=aoe2&tier=S"`} />
          <CodeBlock
            label="Fetch a tournament as Markdown"
            code={`curl -H "Accept: text/markdown" "${BASE}/api/v1/tournaments/king-of-europe-2027"`}
          />
          <CodeBlock
            label="Evaluate tier + homepage visibility"
            code={`curl -X POST "${BASE}/api/v1/rules/evaluate" \\
  -H "Content-Type: application/json" \\
  -d '{"game":"aoe2","startDate":"2027-03-05","endDate":"2027-03-07","prizePoolUsd":5000,"participantCount":32,"topRankedCount":10,"isLan":true,"verifiedOrganizer":true}'`}
          />
          <CodeBlock
            label="Subscribe to the calendar"
            code={`curl -OJ "${BASE}/api/v1/calendar.ics?game=aoe2&tier=A"`}
          />
        </div>
      </Section>

      <Section
        id="agents"
        eyebrow="Agent readiness"
        title="Built for coding agents and LLM tools"
        lead="OpenBracket follows the emerging conventions for machine-readable sites so agents can discover, read, and subscribe without brittle HTML parsing."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${PANEL} p-5`}>
            <Bot className="size-5 text-amber" aria-hidden />
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">
              llms.txt
            </h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              A plain-text orientation file with the mission, every endpoint, and the live
              tournament directory. Updated with the database.
            </p>
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1 font-mono text-xs text-ice hover:text-chalk"
            >
              /llms.txt <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          </div>
          <div className={`${PANEL} p-5`}>
            <Braces className="size-5 text-ice" aria-hidden />
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">
              Content negotiation
            </h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              Send <code className="font-mono text-chalk">Accept: text/markdown</code> to any
              tournament endpoint to get a Markdown document with the tier table, participants,
              bracket, schedule, and edit history. JSON remains the default.
            </p>
          </div>
          <div className={`${PANEL} p-5`}>
            <Calendar className="size-5 text-emerald" aria-hidden />
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">
              iCal subscriptions
            </h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              RFC 5545 feeds for the whole platform, one game, one tier, or one tournament.
              Google Calendar, Apple Calendar, and Outlook all subscribe by URL.
            </p>
            <a
              href="/api/v1/calendar.ics"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1 font-mono text-xs text-emerald hover:text-chalk"
            >
              /api/v1/calendar.ics <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <CodeBlock
            label="Markdown via Accept header"
            code={`curl -H "Accept: text/markdown" "${BASE}/api/v1/tournaments/pgl-major-singapore-2026"`}
          />
          <CodeBlock
            label="Structured export with Content-Disposition"
            code={`curl -OJ "${BASE}/api/v1/tournaments/pgl-major-singapore-2026/export?format=markdown"`}
          />
        </div>
      </Section>

      <Section
        id="webhooks"
        eyebrow="Webhooks"
        title="Push updates to your own stack"
        lead="Register an HTTPS endpoint and OpenBracket POSTs signed, fire-and-forget deliveries whenever tournaments change. No polling required."
      >
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className={`${PANEL} min-w-0 overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-line bg-elevated/60 px-4 py-3">
              <Webhook className="size-4 text-amber" aria-hidden />
              <h3 className="font-mono text-xs uppercase tracking-wider text-pewter">
                Events
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                <caption className="sr-only">Webhook events</caption>
                <thead>
                  <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-meta">
                    <th scope="col" className="px-4 py-2 font-medium">Event</th>
                    <th scope="col" className="px-4 py-2 font-medium">Fires when</th>
                    <th scope="col" className="px-4 py-2 font-medium">data payload</th>
                  </tr>
                </thead>
                <tbody>
                  {WEBHOOK_EVENTS.map((row) => (
                    <tr key={row.event} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 align-top font-mono text-[13px] text-amber">
                        {row.event}
                      </td>
                      <td className="px-4 py-3 align-top text-pewter">{row.trigger}</td>
                      <td className="px-4 py-3 align-top font-mono text-xs leading-5 text-pewter">
                        {row.payload}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-3 font-mono text-xs leading-5 text-meta">
              POST body: {"{ event, sentAt, data }"} · 3s timeout · no retries · redirects not followed
            </div>
          </div>

          <div className={`${PANEL} p-5`}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald" aria-hidden />
              <h3 className="font-mono text-xs uppercase tracking-wider text-pewter">
                Delivery headers
              </h3>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              {WEBHOOK_HEADERS.map(([name, description]) => (
                <div key={name}>
                  <dt className="font-mono text-[13px] text-chalk">{name}</dt>
                  <dd className="text-pewter">{description}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm leading-6 text-pewter">
              The signature is HMAC-SHA256 over{" "}
              <code className="font-mono text-chalk">{"${timestamp}.${rawBody}"}</code> with{" "}
              <code className="font-mono text-chalk">OPENBRACKET_WEBHOOK_SECRET</code>. Verify it
              before trusting a payload. Private and localhost targets are rejected in production.
            </p>
            <CodeBlock
              label="Verify a delivery (Node.js)"
              code={VERIFY_SNIPPET}
              language="javascript"
            />
          </div>
        </div>
      </Section>

      <footer className="flex flex-col gap-4 border-t border-line py-10 text-sm text-pewter sm:flex-row sm:items-center sm:justify-between">
        <p>
          Something missing? The API is open source under MIT. Open a pull request or an issue on
          the OpenBracket repository.
        </p>
        <div className="flex flex-wrap gap-4 font-mono text-xs">
          <a href="/api/v1/openapi.json" className="text-ice hover:text-chalk">
            OpenAPI 3.1
          </a>
          <a href="/llms.txt" className="text-ice hover:text-chalk">
            llms.txt
          </a>
          <a href="/rules" className="text-ice hover:text-chalk">
            Rules
          </a>
        </div>
      </footer>
    </div>
  );
}
