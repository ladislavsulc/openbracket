"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Zap,
  FilePenLine,
  GitFork,
  KeyRound,
  ListChecks,
  LockKeyhole,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trophy,
  Users,
  Webhook,
} from "lucide-react";
import { editPath, practiceLink, quickSetupLink } from "@/lib/studio/policy";
import { GAMES } from "@/lib/games";
import { type HostedEvent, type OrganizerDirectory } from "@/db/organizer-record";
import type { OrganizerRecord } from "@/lib/types";
import { deskPath } from "@/lib/studio/scoring";
import { suggestionsPath } from "@/lib/studio/suggestions";
import { steps } from "@/lib/studio/draft";
import { listDrafts, managedSlugs, rememberKey, type LocalDraft } from "@/lib/studio/storage";
import { date, Text } from "./fields";
import "./studio.css";
import "./organizers.css";

const WebhookManager = dynamic(() => import("./webhook-manager").then((m) => m.WebhookManager), {
  loading: () => (
    <p role="status" className="org-copy">
      Loading subscriptions…
    </p>
  ),
});
const EventFinder = dynamic(() => import("./event-finder").then((m) => m.EventFinder));
const views = [
  ["manage", "My tournaments", FilePenLine],
  ["directory", "Directory", Users],
  ["webhooks", "Webhooks", Webhook],
] as const;
type View = (typeof views)[number][0];
const directoryApi = "/api/v1/organizers";
const makeLink = (slug: string, key: string) =>
  editPath(slug) + (editPath(slug).includes("?") ? "&" : "?") + key;

function Draft({ item }: { item: LocalDraft }) {
  const { input, original } = item;
  return (
    <a
      className="org-row group"
      href={original ? editPath(original.slug) : "/studio?draft=" + encodeURIComponent(item.id)}
    >
      <span className="org-icon">
        <FilePenLine size={19} />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="org-name">{input.name || "Untitled tournament"}</h3>
        <p className="org-meta">
          {original ? "Unpublished edit" : "Draft"} · {GAMES[input.game]?.shortName} · Step {item.step + 1} of 6
          · {steps[item.step]}
        </p>
        {item.savedAt && (
          <p className="org-meta">
            Saved {new Date(item.savedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
          </p>
        )}
      </div>
      <span className="flex items-center gap-1 text-sm font-medium text-amber">
        <span className="hidden sm:inline">Resume</span>
        <ChevronRight size={16} />
      </span>
    </a>
  );
}

function Managed({ event, slug }: { event?: HostedEvent; slug: string }) {
  const edit = editPath(slug);
  const links = [
    [edit, "Edit details", Pencil],
    [makeLink(slug, "step=participants"), "Roster", Users],
    [makeLink(slug, "step=schedule"), "Schedule", CalendarDays],
    [makeLink(slug, "step=bracket"), "Scores", GitFork],
    [deskPath(slug), "Score desk", Trophy],
    [makeLink(slug, "tool=registrations"), "Registrations", ListChecks],
    [makeLink(slug, "tool=suggestions"), "Suggested edits", MessageSquare],
    [makeLink(slug, "tool=key"), "Edit access", KeyRound],
    ["/studio?copy=" + slug, "New edition", Copy],
  ] as const;
  const [copied, setCopied] = useState(false);
  return (
    <article className="org-tile">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-48">
          <p className="org-meta mb-1 flex flex-wrap items-center gap-2">
            {event && (
              <>
                <span className={event.status === "live" ? "text-emerald capitalize" : "capitalize"}>
                  {event.status}
                </span>{" "}
                · {GAMES[event.game].shortName} · {date(event.startDate)}
              </>
            )}
            {!event && "Saved tournament address"}
          </p>
          <h3 className="org-subtitle">
            <a className="hover:text-amber" href={"/tournaments/" + slug}>
              {event?.name ?? slug} <ArrowUpRight className="inline" size={16} aria-hidden />
            </a>
          </h3>
        </div>
        <button
          type="button"
          className="st-button"
          onClick={async () => {
            const url = location.origin + "/tournaments/" + slug;
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              window.prompt("Copy the public link", url);
            }
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      {event && (
        <div className="my-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-pewter">
          <span>
            {event.entrants} of {event.participantCount} entrants
          </span>
          <span>{event.scheduleSlots ? event.scheduleSlots + " scheduled" : "No schedule"}</span>
          <span>
            {event.rounds ? event.rounds + (event.rounds === 1 ? " round" : " rounds") : "No bracket"}
          </span>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3">
        {links.map(([href, title, Icon]) => (
          <a href={href} key={title} className="org-action">
            <Icon size={15} aria-hidden />
            {title}
          </a>
        ))}
      </div>
    </article>
  );
}

function AddAccess({ events, add }: { events: HostedEvent[]; add: (slug: string) => void }) {
  const [address, setAddress] = useState("");
  const [key, setKey] = useState("");
  const [error, warn] = useState("");
  const [busy, work] = useState(false);
  const [saved, remember] = useState("");
  async function connect() {
    const slug = address
      .trim()
      .match(/^(?:https?:\/\/[^/]+)?(?:\/(?:studio|tournaments)\/)?([a-z0-9-]{2,96})\/?(?:[?#].*)?$/)?.[1];
    if (!slug || !/^[a-f0-9]{64}$/.test(key.trim())) {
      warn("Check the tournament address and the full 64-character edit key.");
      return;
    }
    work(true);
    warn("");
    remember("");
    try {
      // Only a private owner key can open the event inbox via this header.
      // No keys go into the URL, the directory payload or a draft export.
      const res = await fetch(suggestionsPath(slug), {
        headers: { "X-OpenBracket-Edit-Key": key.trim() },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (res.status === 404) throw Error("No tournament uses that address.");
      if (res.status === 403) throw Error("That edit key doesn’t match this tournament.");
      if (!res.ok) throw Error("Couldn’t check access. Please try again.");
      if (!rememberKey(slug, key.trim()))
        throw Error("This browser couldn’t save the key. Paste it in Studio when you publish.");
      add(slug);
      remember(slug);
      setKey("");
      setAddress("");
    } catch (e) {
      warn(e instanceof Error ? e.message : "Couldn’t check this key.");
    } finally {
      work(false);
    }
  }
  return (
    <details className="org-tile org-access">
      <summary className="org-name flex cursor-pointer items-center gap-2">
        <KeyRound size={17} className="text-amber" aria-hidden />
        Use an edit key
        <ChevronRight className="ml-auto" size={16} />
      </summary>
      <form
        className="st-stack mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void connect();
        }}
      >
        <p className="st-hint">
          On a private device, save a key from the organizer to manage an existing page.
        </p>
        <Text
          label="Tournament link or slug"
          value={address}
          onChange={setAddress}
          required
          autoComplete="off"
          list="org-events"
          placeholder="e.g. winter-cup"
        />
        <datalist id="org-events">
          {events.map((row) => (
            <option key={row.slug} value={row.slug}>
              {row.name}
            </option>
          ))}
        </datalist>
        <Text
          label="Tournament edit key"
          value={key}
          type="password"
          maxLength={96}
          required
          autoComplete="off"
          onChange={setKey}
        />
        {error && (
          <p className="st-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="st-button st-primary"
          disabled={busy || !address.trim() || !key.trim()}
        >
          {busy ? "Checking…" : "Save on this device"}
        </button>
        {saved && (
          <p className="text-sm text-emerald" role="status">
            Saved.{" "}
            <a className="underline" href={editPath(saved)}>
              Open Studio
            </a>
          </p>
        )}
      </form>
    </details>
  );
}

function Workspace({ events }: { events: HostedEvent[] }) {
  const [finder, open] = useState(false);
  const [drafts, setDrafts] = useState<LocalDraft[]>();
  const [owned, setOwned] = useState<string[]>([]);
  useEffect(() => {
    function refresh() {
      setDrafts(listDrafts());
      setOwned(managedSlugs());
    }
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  const records = new Map(events.map((item) => [item.slug, item]));
  const order = [...owned].sort((a, b) =>
    (records.get(b)?.updatedAt ?? "").localeCompare(records.get(a)?.updatedAt ?? ""),
  );
  return (
    <div className="org-columns">
      <div className="min-w-0 space-y-9">
        {!drafts ? (
          <p role="status" className="org-copy">
            Checking this browser for drafts…
          </p>
        ) : (
          !!drafts.length && (
            <section>
              <div className="flex items-center justify-between gap-2">
                <h2 className="org-title">Continue a draft</h2>
                <span className="org-meta">{drafts.length} saved</span>
              </div>
              {drafts.map((item) => (
                <Draft key={item.id} item={item} />
              ))}
            </section>
          )
        )}
        {drafts && !owned.length && !drafts.length && (
          <section>
            <h2 className="org-title">Start a tournament</h2>
            <p className="org-copy mb-3">
              Publish the date and format first. Add the field, draw and broadcast times as they’re confirmed.
            </p>
            <a className="org-row group" href={quickSetupLink}>
              <span className="org-icon">
                <Zap size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="org-name">AoE2 quick setup</h3>
                <p className="org-meta">
                  Paste a roster for instant pairings or open sign-ups. Start with a map pool and lobby rules.
                </p>
              </div>
              <ChevronRight size={17} aria-hidden />
            </a>
            <a className="org-row group" href={practiceLink}>
              <span className="org-icon">
                <Trophy size={19} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="org-name">Try a practice tournament</h3>
                <p className="org-meta">Seed four players and score the matches. Nothing goes public.</p>
              </div>
              <ChevronRight size={17} aria-hidden />
            </a>
            <a className="org-row group" href="/studio?new=1">
              <span className="org-icon">
                <Plus size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="org-name">Create a new page</h3>
                <p className="org-meta">Choose a format, add your hosts and preview the listing.</p>
              </div>
              <ChevronRight size={17} aria-hidden />
            </a>
            <button type="button" className="org-row group" onClick={() => open(true)}>
              <span className="org-icon">
                <Search size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="org-name">Find an AoE2 event</strong>
                <span className="org-meta block">
                  Use a source listing, update an existing event or run another edition.
                </span>
              </span>
              <ChevronRight size={17} aria-hidden />
            </button>
            <a className="org-row group" href="/studio?new=1&tool=guide">
              <span className="org-icon">
                <GitFork size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="org-name">Compare formats</h3>
                <p className="org-meta">Estimate playing time and series counts before choosing a draw.</p>
              </div>
              <ChevronRight size={17} aria-hidden />
            </a>
            <a className="org-row group" href="/import">
              <span className="org-icon">
                <Download size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="org-name">Import tournament data</h3>
                <p className="org-meta">Convert permitted wikitext into an editable, private draft.</p>
              </div>
              <ChevronRight size={17} aria-hidden />
            </a>
          </section>
        )}
        {!!owned.length && (
          <section className="space-y-4">
            <h2 className="org-title">Manage published events</h2>
            {order.map((slug) => (
              <Managed key={slug} slug={slug} event={records.get(slug)} />
            ))}
          </section>
        )}
        {!!(owned.length || drafts?.length) && (
          <div className="flex flex-wrap gap-4">
            <a href={quickSetupLink} className="org-action">
              <Zap size={16} />
              AoE2 quick setup
            </a>
            <a href={practiceLink} className="org-action">
              <Trophy size={16} aria-hidden />
              Practice tournament
            </a>
            <a href="/studio?new=1" className="org-action">
              <Plus size={16} />
              New tournament
            </a>
            <button type="button" className="org-action" onClick={() => open(true)}>
              <Search size={15} />
              Find an AoE2 event
            </button>
            <a className="org-action" href="/import">
              <Download size={15} />
              Import tournament data
            </a>
          </div>
        )}
        <div className="org-meta flex items-start gap-2">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} aria-hidden />
          <p>
            Drafts and edit keys are saved in this browser. Download a backup in Studio before switching devices
            or clearing site data.
          </p>
        </div>
      </div>
      <aside className="min-w-0 space-y-5">
        <AddAccess events={events} add={() => setOwned(managedSlugs())} />
        <div className="org-tile">
          <h2 className="org-subtitle">Editor tools</h2>
          {(
            [
              ["/studio/community/edits", "Track my suggestions", Clock3],
              ["/studio/players/new", "Add a player", Users],
              ["/studio/review", "Review contributions", ListChecks],
              ["/rules", "Tier and homepage rules", BookOpen],
              ["/api-docs", "API and embeds", GitFork],
            ] as const
          ).map(([href, title, Icon]) => (
            <a href={href} key={href} className="org-side">
              <Icon size={16} aria-hidden />
              {title}
              <ArrowRight size={15} className="ml-auto" />
            </a>
          ))}
        </div>
      </aside>
      {finder && <EventFinder onClose={() => open(false)} fromDashboard />}
    </div>
  );
}
function Host({ profile, events }: { profile: OrganizerRecord; events: HostedEvent[] }) {
  const links = [
    ["Website", profile.website],
    ["Twitch", profile.twitch],
    ["Discord", profile.discord],
    ["X", profile.x],
  ] as const;
  const hosted = events.filter((event) => event.verifiedOrganizer && event.organizerSlug === profile.slug);
  return (
    <article className="org-tile min-w-0 [overflow-wrap:anywhere]">
      <div className="mb-2 flex items-center gap-2">
        <h3 className="org-subtitle">{profile.name}</h3>
        {profile.verified && (
          <BadgeCheck aria-label="Verified organizer" className="shrink-0 text-emerald" size={18} />
        )}
      </div>
      <p className="org-meta">
        {profile.handle} · {profile.games.map((game) => GAMES[game]?.shortName).join(", ")}
      </p>
      <p className="org-copy">{profile.bio}</p>
      {profile.verified && profile.verifiedReason && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-emerald">Why this organizer is verified</summary>
          <p className="org-copy">{profile.verifiedReason}</p>
        </details>
      )}
      <div className="flex flex-wrap gap-x-5 pt-1">
        {links.map(([kind, href]) =>
          href && /^https?:\/\//i.test(href) ? (
            <a key={kind} href={href} target="_blank" rel="noopener noreferrer" className="org-action">
              {kind}
              <ArrowUpRight size={14} />
            </a>
          ) : null,
        )}
      </div>
      {hosted.map((event) => (
        <a key={event.slug} className="org-side" href={"/tournaments/" + event.slug}>
          <Trophy aria-hidden size={15} className="shrink-0 text-amber" />
          <span className="min-w-0 flex-1">{event.name}</span>
          <ChevronRight size={15} aria-hidden />
        </a>
      ))}
    </article>
  );
}

function Directory({ data }: { data?: OrganizerDirectory }) {
  const [query, search] = useState("");
  const names = data?.organizers.filter((person) =>
    [person.name, person.handle, person.role, ...person.games.flatMap((game) => [game, GAMES[game]?.name])]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <h2 className="org-title">Organizer directory</h2>
        <label className="relative min-w-0 grow sm:max-w-80">
          <Search className="absolute top-3 left-3 text-pewter" size={17} aria-hidden />
          <input
            className="st-input pl-10!"
            aria-label="Search organizers"
            placeholder="Search organizers or games"
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <details className="org-tile mb-6">
        <summary className="cursor-pointer text-sm font-medium">How verification works</summary>
        <ol className="mt-3 grid gap-5 md:grid-cols-3">
          {[
            ["Public identity", "A website, broadcast channel or community page identifies the organizer."],
            [
              "Prize or community listing",
              "The host documents the prize commitment or lists a free, open community event.",
            ],
            ["Named administrator", "A public contact is responsible for disputes and payouts."],
          ].map(([label, copy], i) => (
            <li key={label}>
              <h3 className="text-sm font-semibold">
                <span className="mr-2 text-amber">{i + 1}</span>
                {label}
              </h3>
              <p className="org-meta">{copy}</p>
            </li>
          ))}
        </ol>
        <p className="org-copy">
          New pages can publish without a badge. Only a site reviewer can mark an organizer as verified.
        </p>
      </details>
      {!data ? (
        <p className="org-copy">Checking the directory…</p>
      ) : !names?.length ? (
        <p className="org-empty">No matching organizers. Try a different name or game.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {names.map((profile) => (
            <Host key={profile.slug} profile={profile} events={data.tournaments} />
          ))}
        </div>
      )}
    </>
  );
}

export function OrganizerPortal() {
  const [view, setView] = useState<View>("manage");
  const [data, load] = useState<OrganizerDirectory>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    function navigate() {
      const key = location.hash.slice(1);
      setView(views.find(([id]) => id === key)?.[0] ?? "manage");
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (view === "webhooks" || data || failed) return;
    const controller = new AbortController();
    fetch(directoryApi, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const directory = await response.json();
        if (!controller.signal.aborted) load(directory);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [view, data, failed]);
  return (
    <div className="org-space site-width">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 text-sm text-pewter">
            <a className="hover:text-amber" href="/studio">
              Studio
            </a>{" "}
            <ChevronRight className="mx-1 inline" size={14} aria-hidden /> Organizers
          </p>
          <h1 className="font-display text-[clamp(28px,3.8vw,42px)] leading-tight font-bold tracking-[-.045em]">
            Organizer workspace
          </h1>
        </div>
      </header>
      <nav aria-label="Organizer workspace" className="org-tabs">
        {views.map(([key, label, Icon]) => (
          <a key={key} href={"#" + key} aria-current={key === view ? "page" : undefined}>
            <Icon size={16} aria-hidden />
            {label}
          </a>
        ))}
      </nav>
      {failed && view !== "webhooks" && (
        <div role="alert" className="st-warning mb-5">
          Couldn’t load the directory. Your saved drafts are still available.{" "}
          <button className="st-link" onClick={() => fail(false)}>
            Retry
          </button>
        </div>
      )}
      {view === "manage" && <Workspace events={data?.tournaments ?? []} />}
      {view === "directory" && <Directory data={data} />}
      {view === "webhooks" && <WebhookManager />}
    </div>
  );
}
