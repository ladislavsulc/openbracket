"use client";

import {
  BadgeCheck,
  Bell,
  Building2,
  CalendarDays,
  ExternalLink,
  Gamepad2,
  Globe,
  Link2,
  MessageCircle,
  ShieldCheck,
  Trophy,
  Twitch,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { GAMES, GAME_LIST } from "@/lib/games";
import type {
  GameSlug,
  OrganizerRecord,
  TournamentRecord,
  WebhookRecord,
} from "@/lib/types";

const WEBHOOK_EVENTS = [
  "tournament.created",
  "tournament.updated",
  "match.score_updated",
] as const;

type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const EVENT_LABELS: Record<WebhookEvent, string> = {
  "tournament.created": "Tournament created",
  "tournament.updated": "Tournament updated",
  "match.score_updated": "Match score updated",
};

const STATUS_BADGE: Record<
  TournamentRecord["status"],
  { label: string; className: string }
> = {
  upcoming: { label: "Upcoming", className: "border-[#263042] text-[#9aa5b6]" },
  live: { label: "Live", className: "border-[#e5484d]/50 text-[#ff7a80]" },
  completed: {
    label: "Completed",
    className: "border-[#2ec27e]/50 text-[#2ec27e]",
  },
  cancelled: {
    label: "Cancelled",
    className: "border-[#263042] text-[#9aa5b6] line-through",
  },
};

const LINK_ICONS = {
  website: Globe,
  twitch: Twitch,
  discord: MessageCircle,
  x: X,
} as const;

interface OrganizerPortalProps {
  organizers: OrganizerRecord[];
  tournaments: TournamentRecord[];
  initialWebhooks: WebhookRecord[];
}

interface ExternalLinkItem {
  key: keyof typeof LINK_ICONS;
  label: string;
  href: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function externalLinks(organizer: OrganizerRecord): ExternalLinkItem[] {
  const candidates: ExternalLinkItem[] = [];
  if (organizer.website) {
    candidates.push({
      key: "website",
      label: "Website",
      href: organizer.website,
    });
  }
  if (organizer.twitch) {
    candidates.push({ key: "twitch", label: "Twitch", href: organizer.twitch });
  }
  if (organizer.discord) {
    candidates.push({
      key: "discord",
      label: "Discord",
      href: organizer.discord,
    });
  }
  if (organizer.x) {
    candidates.push({ key: "x", label: "X", href: organizer.x });
  }
  return candidates;
}

function hostedTournaments(
  organizer: OrganizerRecord,
  tournaments: TournamentRecord[]
): TournamentRecord[] {
  const aliases = new Set([organizer.slug, organizer.name, organizer.handle]);
  return tournaments.filter(
    (tournament) =>
      tournament.organizerSlug === organizer.slug ||
      tournament.organizers.some((name) => aliases.has(name))
  );
}

function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-6">
      <p className="mb-2 font-mono text-[11px] tracking-[0.22em] text-[#e5a93b] uppercase">
        {eyebrow}
      </p>
      <h2
        id={id}
        className="font-display text-2xl font-semibold tracking-tight text-[#f3f1ea] sm:text-3xl"
      >
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9aa5b6]">
        {description}
      </p>
    </div>
  );
}

function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-[#263042] bg-[#121720] ${className}`}
    >
      {children}
    </div>
  );
}

function VerificationPolicyBanner() {
  const points = [
    {
      icon: UserRound,
      title: "Public identity & channel",
      body: "A real, reachable organizer presence — a live website, stream, or community server — is checked before any badge is issued.",
    },
    {
      icon: Trophy,
      title: "Stated prize guarantee or open community listing",
      body: "Either a documented payout commitment with proof of funds, or a free, openly listed community bracket. Both count equally.",
    },
    {
      icon: ShieldCheck,
      title: "Named admin contact",
      body: "A specific person accountable for payouts and disputes. No anonymous operations, no exceptions.",
    },
  ];

  return (
    <Panel className="mb-12 overflow-hidden border-[#2ec27e]/30">
      <div className="border-b border-[#263042] bg-[#1a212e] px-6 py-5 sm:px-8">
        <p className="mb-1 font-mono text-[11px] tracking-[0.22em] text-[#2ec27e] uppercase">
          Verification policy
        </p>
        <h2 className="text-xl font-semibold tracking-tight text-[#f3f1ea] sm:text-2xl">
          The 3-Point Verification Standard
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9aa5b6]">
          Verification is a checklist, not a club. Meeting these three points
          earns the badge — there is zero &ldquo;prestige&rdquo; politics, no
          invite-only tier, and no favoritism toward established brands. A
          first-time community organizer and a legacy circuit are judged by the
          same criteria, and every verified reason is published verbatim below.
        </p>
      </div>
      <ol className="grid gap-px bg-[#263042] md:grid-cols-3">
        {points.map((point, index) => {
          const Icon = point.icon;
          return (
            <li key={point.title} className="bg-[#121720] px-6 py-5 sm:px-8">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#2ec27e]/40 font-mono text-xs text-[#2ec27e]">
                  {index + 1}
                </span>
                <Icon className="h-4 w-4 text-[#2ec27e]" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-[#f3f1ea]">
                {point.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#9aa5b6]">
                {point.body}
              </p>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function OrganizerCard({
  organizer,
  tournaments,
}: {
  organizer: OrganizerRecord;
  tournaments: TournamentRecord[];
}) {
  const links = externalLinks(organizer);
  const initials = organizer.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Panel className="flex h-full flex-col">
      <div className="flex items-start gap-4 px-6 pt-6">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border bg-[#1a212e] text-base font-semibold ${
            organizer.verified
              ? "border-[#2ec27e] text-[#2ec27e]"
              : "border-[#263042] text-[#9aa5b6]"
          }`}
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold tracking-tight text-[#f3f1ea]">
              {organizer.name}
            </h3>
            {organizer.verified && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#2ec27e]/40 bg-[#2ec27e]/10 px-2 py-0.5 text-[11px] font-medium text-[#2ec27e]">
                <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                Verified
              </span>
            )}
          </div>
          <p className="font-mono text-xs text-[#9aa5b6]">{organizer.handle}</p>
          <p className="mt-0.5 text-sm text-[#9aa5b6]">{organizer.role}</p>
        </div>
      </div>

      <p className="mt-4 px-6 text-sm leading-relaxed text-[#9aa5b6]">
        {organizer.bio}
      </p>

      {organizer.verified && organizer.verifiedReason ? (
        <div className="mx-6 mt-4 rounded-lg border-l-2 border-[#2ec27e] bg-[#0b0e13] px-4 py-3">
          <p className="mb-1 font-mono text-[10px] tracking-[0.2em] text-[#2ec27e] uppercase">
            Why verified
          </p>
          <p className="text-sm leading-relaxed text-[#f3f1ea]">
            {organizer.verifiedReason}
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2 px-6">
        {organizer.games.length === 0 && (
          <span className="text-xs text-[#9aa5b6]">No games listed</span>
        )}
        {organizer.games.map((game) => {
          const config = GAMES[game];
          return (
            <span
              key={game}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              style={{
                borderColor: `${config.accent}55`,
                color: config.accent,
                backgroundColor: config.accentSoft,
              }}
            >
              <Gamepad2 className="h-3 w-3" aria-hidden="true" />
              {config.shortName}
            </span>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 px-6">
        {links.map((link) => {
          const Icon = LINK_ICONS[link.key];
          return (
            <a
              key={link.key}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#1a212e] px-2.5 py-1.5 text-xs text-[#9aa5b6] transition-colors hover:border-[#38bdf8]/60 hover:text-[#38bdf8]"
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {link.label}
              <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
            </a>
          );
        })}
        {links.length === 0 && (
          <span className="text-xs text-[#9aa5b6]">No external links</span>
        )}
      </div>

      <div className="mt-auto px-6 pt-5 pb-6">
        <p className="mb-2 font-mono text-[10px] tracking-[0.2em] text-[#9aa5b6] uppercase">
          Hosted tournaments ({tournaments.length})
        </p>
        {tournaments.length === 0 ? (
          <p className="text-sm text-[#9aa5b6]">No tournaments yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {tournaments.map((tournament) => {
              const status = STATUS_BADGE[tournament.status];
              return (
                <li key={tournament.id}>
                  <div className="flex items-center gap-2 rounded-lg border border-[#263042] bg-[#1a212e] px-3 py-2 transition-colors hover:border-[#e5a93b]/50">
                    <span
                      className="h-6 w-0.5 shrink-0 rounded-full"
                      style={{ backgroundColor: GAMES[tournament.game].accent }}
                      aria-hidden="true"
                    />
                    <Link
                      href={`/tournaments/${tournament.slug}`}
                      className="min-w-0 flex-1 truncate text-sm text-[#f3f1ea] hover:text-[#e5a93b]"
                    >
                      {tournament.name}
                    </Link>
                    <span
                      className={`hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide sm:inline ${status.className}`}
                    >
                      {status.label}
                    </span>
                    <Link
                      href={`/studio/${tournament.slug}`}
                      className="inline-flex shrink-0 items-center rounded-md border border-[#263042] px-2 py-1 text-[11px] text-[#9aa5b6] transition-colors hover:border-[#38bdf8]/60 hover:text-[#38bdf8]"
                    >
                      Studio
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function WebhookManager({
  initialWebhooks,
}: {
  initialWebhooks: WebhookRecord[];
}) {
  const [webhooks, setWebhooks] = useState<WebhookRecord[]>(initialWebhooks);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<WebhookEvent[]>([
    "tournament.created",
  ]);
  const [gameFilter, setGameFilter] = useState<"" | GameSlug>("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const toggleEvent = (event: WebhookEvent) => {
    setEvents((current) =>
      current.includes(event)
        ? current.filter((item) => item !== event)
        : [...current, event]
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    try {
      new URL(url);
    } catch {
      setMessage({ tone: "error", text: "Enter a valid HTTPS endpoint URL." });
      return;
    }
    if (events.length === 0) {
      setMessage({ tone: "error", text: "Select at least one event." });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          events,
          gameFilter: gameFilter || null,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;
        throw new Error(
          body?.message ?? body?.error ?? `Request failed (${response.status})`
        );
      }
      const raw = (await response.json()) as
        | Partial<WebhookRecord>
        | { webhook?: Partial<WebhookRecord> };
      const created: Partial<WebhookRecord> =
        "webhook" in raw && raw.webhook ? raw.webhook : (raw as Partial<WebhookRecord>);
      setWebhooks((current) => [
        {
          id: created.id ?? crypto.randomUUID(),
          url: created.url ?? url,
          events: created.events ?? events,
          gameFilter:
            created.gameFilter === undefined
              ? gameFilter || null
              : created.gameFilter,
          active: created.active ?? true,
          createdAt: created.createdAt ?? new Date().toISOString(),
        },
        ...current,
      ]);
      setMessage({
        tone: "success",
        text: "Webhook registered. Events will be delivered to your endpoint.",
      });
      setUrl("");
      setEvents(["tournament.created"]);
      setGameFilter("");
    } catch (error) {
      setMessage({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Failed to register webhook.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/webhooks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(`Could not remove webhook (HTTP ${response.status}).`);
      }
      setWebhooks((current) => current.filter((item) => item.id !== id));
      setMessage({ tone: "success", text: "Webhook removed." });
    } catch (error) {
      setMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "Failed to remove webhook.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Panel className="h-fit p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5a93b]/40 bg-[#e5a93b]/10 text-[#e5a93b]">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-lg font-semibold text-[#f3f1ea]">
              Subscribe to events
            </h3>
            <p className="font-mono text-xs text-[#9aa5b6]">
              POST /api/v1/webhooks
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="webhook-url"
              className="mb-1.5 block text-xs font-medium tracking-wide text-[#9aa5b6] uppercase"
            >
              Endpoint URL
            </label>
            <input
              id="webhook-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/hooks/openbracket"
              className="w-full rounded-lg border border-[#263042] bg-[#1a212e] px-3.5 py-2.5 text-sm text-[#f3f1ea] placeholder:text-meta outline-none transition-colors focus:border-[#e5a93b]"
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-medium tracking-wide text-[#9aa5b6] uppercase">
              Events
            </legend>
            <div className="space-y-2">
              {WEBHOOK_EVENTS.map((event) => (
                <label
                  key={event}
                  className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#263042] bg-[#1a212e] px-3.5 py-2.5 text-sm transition-colors hover:border-[#38bdf8]/50"
                >
                  <input
                    type="checkbox"
                    checked={events.includes(event)}
                    onChange={() => toggleEvent(event)}
                    className="h-4 w-4 accent-[#e5a93b]"
                  />
                  <span className="flex-1 text-[#f3f1ea]">
                    {EVENT_LABELS[event]}
                  </span>
                  <code className="font-mono text-[11px] text-[#38bdf8]">
                    {event}
                  </code>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="webhook-game"
              className="mb-1.5 block text-xs font-medium tracking-wide text-[#9aa5b6] uppercase"
            >
              Game filter{" "}
              <span className="normal-case text-meta">(optional)</span>
            </label>
            <select
              id="webhook-game"
              value={gameFilter}
              onChange={(e) =>
                setGameFilter(e.target.value as "" | GameSlug)
              }
              className="w-full rounded-lg border border-[#263042] bg-[#1a212e] px-3.5 py-2.5 text-sm text-[#f3f1ea] outline-none transition-colors focus:border-[#e5a93b]"
            >
              <option value="" className="bg-[#1a212e]">
                All games
              </option>
              {GAME_LIST.map((game) => (
                <option
                  key={game.slug}
                  value={game.slug}
                  className="bg-[#1a212e]"
                >
                  {game.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e5a93b] px-4 py-2.5 text-sm font-semibold text-[#0b0e13] transition-colors hover:bg-[#f0bb55] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Registering…" : "Register webhook"}
          </button>

          <p aria-live="polite" className="min-h-5 text-sm">
            {message && (
              <span
                className={
                  message.tone === "success"
                    ? "text-[#2ec27e]"
                    : "text-[#e5484d]"
                }
              >
                {message.text}
              </span>
            )}
          </p>
        </form>
      </Panel>

      <Panel className="p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-[#f3f1ea]">
              Registered webhooks
            </h3>
            <p className="text-xs text-[#9aa5b6]">Live webhook registry</p>
          </div>
          <span className="rounded-full border border-[#263042] bg-[#1a212e] px-2.5 py-1 font-mono text-xs text-[#9aa5b6]">
            {webhooks.length}
          </span>
        </div>

        {webhooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#263042] px-6 py-12 text-center">
            <Link2
              className="mb-3 h-8 w-8 text-[#9aa5b6]/60"
              aria-hidden="true"
            />
            <p className="text-sm text-[#9aa5b6]">
              No webhooks registered yet. Add one to receive live tournament and
              match events.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {webhooks.map((webhook) => (
              <li
                key={webhook.id}
                className="rounded-xl border border-[#263042] bg-[#1a212e] p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
                      webhook.active
                        ? "border-[#2ec27e]/40 text-[#2ec27e]"
                        : "border-[#263042] text-[#9aa5b6]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        webhook.active ? "bg-[#2ec27e]" : "bg-[#9aa5b6]"
                      }`}
                      aria-hidden="true"
                    />
                    {webhook.active ? "Active" : "Inactive"}
                  </span>
                  <code className="truncate font-mono text-xs text-[#f3f1ea]">
                    {hostOf(webhook.url)}
                  </code>
                  <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-[#9aa5b6]">
                    <CalendarDays className="h-3 w-3" aria-hidden="true" />
                    {formatDate(webhook.createdAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(webhook.id)}
                    disabled={deletingId === webhook.id}
                    aria-label={`Remove webhook for ${hostOf(webhook.url)}`}
                    className="inline-flex items-center rounded border border-[#263042] px-2 py-0.5 text-[11px] text-[#9aa5b6] transition-colors hover:border-[#ff7a80] hover:text-[#ff7a80] disabled:opacity-40"
                  >
                    {deletingId === webhook.id ? "Removing…" : "Remove"}
                  </button>
                </div>
                <p className="mt-2 truncate font-mono text-[11px] text-[#9aa5b6]">
                  {webhook.url}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {webhook.events.map((event) => (
                    <span
                      key={event}
                      className="rounded border border-[#38bdf8]/40 px-1.5 py-0.5 font-mono text-[10px] text-[#38bdf8]"
                    >
                      {EVENT_LABELS[event as WebhookEvent] ?? event}
                    </span>
                  ))}
                  <span className="rounded border border-[#263042] px-1.5 py-0.5 font-mono text-[10px] text-[#9aa5b6]">
                    {webhook.gameFilter
                      ? (GAMES[webhook.gameFilter as GameSlug]?.shortName ??
                        webhook.gameFilter)
                      : "All games"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

export function OrganizerPortal({
  organizers,
  tournaments,
  initialWebhooks,
}: OrganizerPortalProps) {
  const verified = organizers.filter((organizer) => organizer.verified);
  const pending = organizers.filter((organizer) => !organizer.verified);

  return (
    <div className="min-h-screen bg-[#0b0e13] text-[#f3f1ea]">
      <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-10">
          <p className="mb-3 font-mono text-[11px] tracking-[0.22em] text-[#e5a93b] uppercase">
            Organizer portal
          </p>
          <h1 className="max-w-3xl font-display text-3xl font-semibold tracking-tight text-[#f3f1ea] sm:text-4xl">
            Verified organizers, transparent standards, live webhooks.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#9aa5b6]">
            Every badge on this page traces back to a published reason. Browse
            the directory, follow the events they run, and subscribe your own
            systems to the public webhook feed.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {[
              { icon: Building2, count: organizers.length, label: "organizers", color: "text-[#38bdf8]" },
              { icon: BadgeCheck, count: verified.length, label: "verified", color: "text-[#2ec27e]" },
              { icon: Trophy, count: tournaments.length, label: "tournaments", color: "text-[#e5a93b]" },
              { icon: Bell, count: initialWebhooks.length, label: "webhooks", color: "text-[#38bdf8]" },
            ].map(({ icon: Icon, count, label, color }) => (
              <div
                key={label}
                className="flex items-center gap-2 rounded-xl border border-[#263042] bg-[#121720] px-4 py-2.5"
              >
                <Icon className={`h-4 w-4 ${color}`} aria-hidden="true" />
                <span className="text-sm text-[#9aa5b6]">
                  <span className="font-semibold text-[#f3f1ea]">{count}</span>{" "}
                  {label}
                </span>
              </div>
            ))}
          </div>
        </header>

        <VerificationPolicyBanner />

        <section aria-labelledby="directory-heading">
          <SectionHeading
            id="directory-heading"
            eyebrow="Directory"
            title="Verified Organizers Directory"
            description="Each card publishes the exact verification reason on record. No hidden criteria, no reputation-based gatekeeping."
          />
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {verified.map((organizer) => (
              <OrganizerCard
                key={organizer.slug}
                organizer={organizer}
                tournaments={hostedTournaments(organizer, tournaments)}
              />
            ))}
          </div>
          {verified.length === 0 && (
            <Panel className="p-8 text-center text-sm text-[#9aa5b6]">
              No verified organizers yet.
            </Panel>
          )}

          {pending.length > 0 && (
            <>
              <h3 className="mt-12 mb-4 text-lg font-semibold text-[#f3f1ea]">
                Pending verification
              </h3>
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {pending.map((organizer) => (
                  <OrganizerCard
                    key={organizer.slug}
                    organizer={organizer}
                    tournaments={hostedTournaments(organizer, tournaments)}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        <section aria-labelledby="webhooks-heading" className="mt-16">
          <SectionHeading
            id="webhooks-heading"
            eyebrow="Integrations"
            title="Webhook Subscription Manager"
            description="Register an HTTPS endpoint to receive tournament and match events in real time. Filter by game or subscribe to everything."
          />
          <WebhookManager initialWebhooks={initialWebhooks} />
        </section>
      </div>
    </div>
  );
}
