"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  ArrowUpRight,
  ChevronDown,
  Search,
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

import { BASE, endpoints, readVersion, type Method } from "./examples";
const CONTAINER = "mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14";
const PANEL = "min-w-0 rounded-card border border-line bg-surface";
const EYEBROW = "font-mono text-xs uppercase tracking-[0.18em] text-amber";
const SECTION_TITLE = "font-display text-2xl font-semibold tracking-tight text-chalk sm:text-3xl";
const SECTION_LEAD = "mt-3 max-w-3xl text-[15px] leading-7 text-pewter";

const METHOD_STYLES: Record<Method, string> = {
  GET: "border-emerald/35 bg-emerald/10 text-emerald",
  POST: "border-amber/35 bg-amber/10 text-amber",
  PATCH: "border-ice/35 bg-ice/10 text-ice",
  DELETE: "border-crimson/35 bg-crimson/10 text-[#ff7a80]",
};

const WEBHOOK_EVENTS = [
  {
    event: "tournament.created",
    trigger: "A new event is published",
    payload: "tournament (full record + tierEvaluation + visibility)",
  },
  {
    event: "tournament.updated",
    trigger: "Tournament details change",
    payload: "tournament (summary), changedKeys",
  },
  {
    event: "match.score_updated",
    trigger: "The bracket changes",
    payload: "tournament (summary), changedKeys, matches[]",
  },
];

const WEBHOOK_HEADERS = [
  ["X-OpenBracket-Event", "Event name, e.g. tournament.created"],
  ["X-OpenBracket-Timestamp", "Unix milliseconds used in the signature"],
  ["X-OpenBracket-Delivery", "Unique UUID for this attempt"],
  ["X-OpenBracket-Signature", "sha256=<hex> when OPENBRACKET_WEBHOOK_SECRET is set"],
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
    /^sha256=[0-9a-f]{64}$/.test(received) &&
    /^[0-9]{13}$/.test(timestamp) &&
    Math.abs(Date.now() - Number(timestamp)) < 300000 &&
    crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
  if (!valid) return new Response("Invalid signature", { status: 401 });

  const { event, sentAt, data } = JSON.parse(raw);
  // Deduplicate by X-OpenBracket-Delivery before applying the event.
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
    title: "Public reads",
    body: "Read public events, results and profiles without an account. Edit keys protect private actions and application queues.",
  },
  {
    icon: Zap,
    title: "Cache by source",
    body: "Cache catalogs and score sheets. Check the source dates before publishing a ranking and use iCalendar for schedule updates.",
  },
  {
    icon: ShieldCheck,
    title: "Trace every change",
    body: "Tiers and homepage placement come from the published formula v2026.1 and land in a public audit log.",
  },
];

const SECTION_NAV = [
  ["#overview", "Overview"],
  ["#endpoints", "Endpoints"],
  ["#publishing", "Publishing"],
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
    [],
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

function CodeBlock({ label, code, language = "bash" }: { label: string; code: string; language?: string }) {
  return (
    <div className={`${PANEL} min-w-0 overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-line bg-elevated/60 px-4 py-2">
        <span className="font-mono text-xs text-meta">{label}</span>
        <CopyButton value={code} compact />
      </div>
      <pre tabIndex={0} className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-6 text-chalk">
        <code className={`language-${language}`}>{code}</code>
      </pre>
    </div>
  );
}

function Reference() {
  const [query, search] = useState("");
  const [section, choose] = useState("");
  const [method, filter] = useState("");
  const visible = endpoints.filter(
    (e) =>
      (!section || e.section === section) &&
      (!method || e.method === method) &&
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [e.method, e.section, e.description, e.path, e.access].join(" ").toLowerCase().includes(word),
        ),
  );
  const control = "min-h-11 w-full rounded-lg border border-line bg-elevated px-3 text-sm text-chalk";
  return (
    <>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-[minmax(0,1fr)_170px_155px]">
        <label className="relative min-w-0 min-[360px]:col-span-2 sm:col-span-1">
          <Search className="absolute left-3 top-3 size-5 text-pewter" aria-hidden />
          <input
            type="search"
            className={control + " pl-10!"}
            aria-label="Search endpoints"
            placeholder="Search endpoints"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <NativeSelect
          aria-label="Topic"
          value={section}
          className="w-full"
          onChange={(e) => choose(e.target.value)}
        >
          <NativeSelectOption value="">All topics</NativeSelectOption>
          {[...new Set(endpoints.map((e) => e.section))].map((s) => (
            <NativeSelectOption key={s}>{s}</NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="HTTP method"
          value={method}
          className="w-full"
          onChange={(e) => filter(e.target.value)}
        >
          <NativeSelectOption value="">All methods</NativeSelectOption>
          {Object.keys(METHOD_STYLES).map((s) => (
            <NativeSelectOption key={s}>{s}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-center justify-between gap-2 py-3 text-sm text-pewter">
        <span role="status">
          {visible.length} of {endpoints.length} requests
        </span>
        {!!(query || method || section) && (
          <button
            className="min-h-8 text-amber"
            onClick={() => {
              search("");
              choose("");
              filter("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <div className={PANEL + " divide-y divide-line"}>
        {visible.map((e) => (
          <details key={e.method + e.path} className="group min-w-0">
            <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-4 hover:bg-elevated/50 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-5">
              <MethodBadge method={e.method} />
              <span className="break-all font-mono text-[13px] text-chalk sm:text-sm">{e.path}</span>
              <span className="col-start-2 text-xs text-pewter sm:col-start-auto">{e.access}</span>
              <ChevronDown
                size={16}
                aria-hidden
                className="col-start-3 row-start-1 text-pewter group-open:rotate-180 sm:col-start-4"
              />
            </summary>
            <div className="min-w-0 space-y-3 px-3 pb-5 sm:px-5">
              <p className="max-w-3xl text-sm leading-6 text-pewter">{e.description}</p>
              <CodeBlock label={e.section + " · curl"} code={e.curl} />
            </div>
          </details>
        ))}
        {!visible.length && (
          <p className="p-6 text-sm text-pewter">
            No endpoints match these filters. Try a route like /players or /maps.
          </p>
        )}
      </div>
    </>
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
          OpenBracket API
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-pewter sm:text-lg">
          Build a match ticker, subscribe to an AoE2 season or manage your tournament from your own tools.
          Start with a public read or explore the full request and response schemas.
        </p>

        <div className="mt-6 flex flex-wrap gap-2 font-mono text-xs">
          {["MIT software", "OpenAPI 3.1", "Formula v2026.1", "CORS enabled", "Webhooks"].map((badge) => (
            <span key={badge} className="rounded-full border border-line bg-surface px-3 py-1 text-pewter">
              {badge}
            </span>
          ))}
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
        eyebrow="Overview"
        title="Working with the API"
        lead="Use /aoe2/catalog for the broader archive and /tournaments for organizer records. Join result sheets by their source IDs. A ladder profile and a tournament competitor have separate identities."
      >
        <div className="grid gap-4 md:grid-cols-3">
          {PRINCIPLES.map(({ icon: Icon, title, body }) => (
            <div key={title} className={`${PANEL} p-5`}>
              <Icon className="size-5 text-ice" aria-hidden />
              <h3 className="font-display mt-4 text-lg font-semibold text-chalk">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-pewter">{body}</p>
            </div>
          ))}
        </div>
        <div className={`${PANEL} mt-4 p-5`}>
          <h3 className="font-display text-lg font-semibold text-chalk">Conventions</h3>
          <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm text-pewter md:grid-cols-2">
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">Base URL</dt>
              <dd className="mt-1 font-mono text-chalk">/api/v1</dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">CORS &amp; caching</dt>
              <dd className="mt-1">
                Public GETs send <code className="font-mono text-chalk">Access-Control-Allow-Origin: *</code>{" "}
                and set their own cache lifetime. Private data uses no-store.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">Errors</dt>
              <dd className="mt-1">
                JSON <code className="font-mono text-chalk">{"{ error, message, details? }"}</code> with 400
                for validation, 403 for permissions, 404 for missing pages, 409 for conflicts and 412 for
                stale edits.
              </dd>
            </div>
            <div>
              <dt className="font-mono text-xs uppercase tracking-wider text-meta">Audit trail</dt>
              <dd className="mt-1">
                Tournament writes can credit an <code className="font-mono text-chalk">actor</code> in{" "}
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
        lead="Search by route, action or topic. Expand a row to inspect the curl request before copying it. Write examples require an explicit destination."
      >
        <Reference />
      </Section>

      <Section
        id="publishing"
        eyebrow="Tournament management"
        title="Publish, review and update"
        lead="Use a local instance for these examples. Changes to a public instance are immediately visible. The version check uses jq."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <h3 className="font-display text-lg font-semibold">1. Choose a destination and key</h3>
            <p className="text-sm leading-6 text-pewter">
              Start OpenBracket locally. Generate a unique key once per tournament and back it up privately.
              Leaving out the key makes an unverified event open to edits.
            </p>
            <CodeBlock
              label="Local example"
              code={"OPENBRACKET_ORIGIN=http://localhost:3200\nEVENT_KEY=$(openssl rand -hex 32)"}
            />
            <CodeBlock
              label="Create Spring Cup"
              code={endpoints.find((e) => e.method === "POST" && e.path === "/api/v1/tournaments")!.curl}
            />
          </div>
          <div className="min-w-0 space-y-3">
            <h3 className="font-display text-lg font-semibold">2. Change a field safely</h3>
            <p className="text-sm leading-6 text-pewter">
              Read the latest revision. Send its quoted timestamp with your edit. If someone saved changes
              first, the server returns 412. Check their changes before trying again.
            </p>
            <CodeBlock label="Read the current version" code={readVersion} />
            <CodeBlock
              label="Update the prize"
              code={
                endpoints.find((e) => e.method === "PATCH" && e.path === "/api/v1/tournaments/{slug}")!.curl
              }
            />
          </div>
        </div>
        <p className="mt-5 max-w-4xl text-sm leading-6 text-pewter">
          Use separate entry keys for sign-ups. Reviewer credentials belong on trusted servers. Never share
          keys in links, public posts, draft JSON or client bundles. Use{" "}
          <a className="text-ice underline" href="/api/v1/openapi.json">
            OpenAPI
          </a>{" "}
          for the request files used by the examples.
        </p>
      </Section>

      <Section
        id="quickstart"
        eyebrow="Quick start"
        title="Read public data"
        lead="These examples read published events or preview the tier of a hypothetical event. They leave public pages unchanged."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <CodeBlock label="Save the AoE2 catalog" code={endpoints[0].curl} />
          <CodeBlock label="Save the score sheets" code={endpoints[1].curl} />
          <CodeBlock
            label="List S-Tier AoE2 tournaments"
            code={`curl "${BASE}/api/v1/tournaments?game=aoe2&tier=S"`}
          />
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
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">llms.txt</h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              A plain-text orientation file with the mission, every endpoint, and the live tournament
              directory. Updated with the database.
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
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">Content negotiation</h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              Send <code className="font-mono text-chalk">Accept: text/markdown</code> to a tournament detail
              endpoint to get a Markdown document with the tier table, participants, bracket, schedule, and
              edit history. JSON remains the default.
            </p>
          </div>
          <div className={`${PANEL} p-5`}>
            <Calendar className="size-5 text-emerald" aria-hidden />
            <h3 className="font-display mt-4 text-lg font-semibold text-chalk">iCal subscriptions</h3>
            <p className="mt-2 text-sm leading-6 text-pewter">
              RFC 5545 feeds for the whole platform, one game, one tier, or one tournament. Google Calendar,
              Apple Calendar, and Outlook all subscribe by URL.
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
        title="Receive event updates"
        lead="Register an HTTPS endpoint and save its management key. Delivery is best effort. Check signatureEnabled on registration before relying on signed notifications."
      >
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className={`${PANEL} min-w-0 overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-line bg-elevated/60 px-4 py-3">
              <Webhook className="size-4 text-amber" aria-hidden />
              <h3 className="font-mono text-xs uppercase tracking-wider text-pewter">Events</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                <caption className="sr-only">Webhook events</caption>
                <thead>
                  <tr className="border-b border-line font-mono text-xs uppercase tracking-wider text-meta">
                    <th scope="col" className="px-4 py-2 font-medium">
                      Event
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Fires when
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      data payload
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {WEBHOOK_EVENTS.map((row) => (
                    <tr key={row.event} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 align-top font-mono text-[13px] text-amber">{row.event}</td>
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
              <h3 className="font-mono text-xs uppercase tracking-wider text-pewter">Delivery headers</h3>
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
              <code className="font-mono text-chalk">OPENBRACKET_WEBHOOK_SECRET</code>. Verify it before
              trusting a payload. Private and localhost targets are rejected in production.
            </p>
            <CodeBlock label="Verify a delivery (Node.js)" code={VERIFY_SNIPPET} language="javascript" />
          </div>
        </div>
      </Section>

      <footer className="flex flex-col gap-4 border-t border-line py-10 text-sm text-pewter sm:flex-row sm:items-center sm:justify-between">
        <p>
          OpenBracket software is MIT-licensed. Check the{" "}
          <a href="/games/aoe2/coverage" className="text-ice underline">
            data sources
          </a>{" "}
          for coverage and attribution.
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
