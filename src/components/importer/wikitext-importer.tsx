"use client";

import Link from "next/link";
import {
  ArrowRight,
  Braces,
  Check,
  CircleAlert,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Globe,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Select } from "@/components/ui/select";
import type { TierEvaluation } from "@/lib/types";
import { GAME_LIST, GAMES } from "@/lib/games";
import { calculateTier, TIER_FORMULA_VERSION } from "@/lib/rules/tier-calculator";
import {
  exportTournamentJson,
  exportTournamentMarkdown,
  exportTournamentYaml,
} from "@/lib/exporters/tournament-export";
import {
  parseLiquipediaWikitext,
  SAMPLE_KING_OF_EUROPE_WIKITEXT,
} from "@/lib/importers/liquipedia-wikitext";
import {
  TIERS,
  tournamentInputSchema,
} from "@/lib/types";
import type {
  GameSlug,
  Tier,
  TournamentInput,
  TournamentRecord,
  TournamentStatus,
} from "@/lib/types";
import { GamePill } from "@/components/ui/game-pill";
import { CountryFlag } from "@/components/ui/country-flag";
import { TierBadge } from "@/components/ui/tier-badge";
import { getCountryName } from "@/lib/countries";

type PreviewTab = "structured" | "yaml" | "json" | "markdown";

type PublishState =
  | { status: "idle" }
  | { status: "publishing" }
  | { status: "success"; slug: string; tier: Tier; score: number }
  | { status: "conflict"; slug: string; message: string }
  | { status: "error"; message: string };

const TABS: { id: PreviewTab; label: string }[] = [
  { id: "structured", label: "Structured preview" },
  { id: "yaml", label: "Clean YAML" },
  { id: "json", label: "JSON" },
  { id: "markdown", label: "Markdown" },
];

const STATUS_STYLES: Record<TournamentStatus, string> = {
  upcoming: "border-pewter/40 bg-pewter/10 text-pewter",
  live: "border-crimson/50 bg-crimson/15 text-crimson",
  completed: "border-line bg-elevated text-meta",
  cancelled: "border-line bg-elevated text-meta line-through",
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const PLACEHOLDER = `{{Infobox league
|name=Your Tournament
|game=aoe2
|type=Online
|sdate=2027-02-01
|edate=2027-02-07
|prizepoolusd=1000
|format=Single Elimination
|map1=Arabia
}}

'''Your Tournament''' is a community invitational.

==Participants==
{{ParticipantTable
|{{ParticipantTableSlot|Player One|flag=de|seed=1}}
|{{ParticipantTableSlot|Player Two|flag=gb|seed=2}}
}}`;

function formatUsd(value: number): string {
  return `US$${value.toLocaleString("en-US")}`;
}

function toPreviewRecord(
  draft: TournamentInput,
  evaluation: TierEvaluation
): TournamentRecord {
  const now = new Date().toISOString();
  return {
    ...draft,
    id: "preview",
    computedTier: evaluation.tier,
    tierScore: evaluation.totalScore,
    createdAt: now,
    updatedAt: now,
  };
}

function extractRecord(
  payload: unknown
): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  for (const candidate of [record.tournament, record.data, record]) {
    if (candidate && typeof candidate === "object" && "slug" in candidate) {
      return candidate as Record<string, unknown>;
    }
    if (
      candidate &&
      typeof candidate === "object" &&
      "tournament" in candidate &&
      candidate.tournament &&
      typeof candidate.tournament === "object"
    ) {
      return candidate.tournament as Record<string, unknown>;
    }
  }
  return null;
}

function payloadMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const record = payload as Record<string, unknown>;
  for (const key of ["message", "error"]) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
    if (value && typeof value === "object" && typeof (value as { message?: unknown }).message === "string") {
      return (value as { message: string }).message;
    }
  }
  return fallback;
}

function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function SectionTitle({
  children,
  count,
}: {
  children: React.ReactNode;
  count?: number;
}) {
  return (
    <h4 className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-meta">
      {children}
      {count !== undefined ? (
        <span className="ml-2 tabular-nums text-pewter">{count}</span>
      ) : null}
    </h4>
  );
}

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line/60 py-2 text-sm last:border-b-0">
      <dt className="shrink-0 text-meta">{label}</dt>
      <dd className="text-right text-chalk">{children}</dd>
    </div>
  );
}

function GhostButton({
  children,
  onClick,
  disabled,
  type = "button",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-2 rounded-sm border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function WikitextImporter() {
  const [wikitext, setWikitext] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [gameFallback, setGameFallback] = useState<GameSlug>("aoe2");
  const [tab, setTab] = useState<PreviewTab>("structured");
  const [slugOverride, setSlugOverride] = useState<string | null>(null);
  const [publish, setPublish] = useState<PublishState>({ status: "idle" });
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(
    () => parseLiquipediaWikitext(wikitext, { gameFallback }),
    [wikitext, gameFallback]
  );
  const draft = useMemo(
    () => (slugOverride === null ? parsed.draft : { ...parsed.draft, slug: slugOverride }),
    [parsed.draft, slugOverride]
  );
  const validation = useMemo(() => tournamentInputSchema.safeParse(draft), [draft]);
  const evaluation = useMemo(() => calculateTier(draft), [draft]);
  const previewRecord = useMemo(() => toPreviewRecord(draft, evaluation), [draft, evaluation]);
  const codeOutput = useMemo(() => {
    switch (tab) {
      case "yaml":
        return exportTournamentYaml(previewRecord);
      case "json":
        return exportTournamentJson(previewRecord);
      case "markdown":
        return exportTournamentMarkdown(previewRecord);
      default:
        return null;
    }
  }, [tab, previewRecord]);

  const hasText = wikitext.trim().length > 0;
  const canPublish = hasText && validation.success && publish.status !== "publishing";
  const slugValid = draft.slug.length >= 2 && draft.slug.length <= 96 && SLUG_PATTERN.test(draft.slug);
  const firstIssue = validation.success
    ? null
    : validation.error.issues[0]?.message ?? "Draft is invalid.";
  const game = GAMES[draft.game];

  const loadSample = () => {
    setSlugOverride(null);
    setPublish({ status: "idle" });
    setWikitext(SAMPLE_KING_OF_EUROPE_WIKITEXT);
  };

  const clearAll = () => {
    setSlugOverride(null);
    setPublish({ status: "idle" });
    setFetchError(null);
    setSourceUrl("");
    setWikitext("");
  };

  const handleFetchUrl = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = sourceUrl.trim();
    if (!trimmed || fetchingUrl) return;
    setFetchingUrl(true);
    setFetchError(null);
    setPublish({ status: "idle" });
    try {
      const response = await fetch("/api/v1/import/liquipedia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const payload = (await response.json().catch(() => null)) as {
        wikitext?: string;
        draft?: TournamentInput;
        message?: string;
        error?: string;
      } | null;
      if (!response.ok || !payload?.wikitext) {
        setFetchError(
          payload?.message ??
            payload?.error ??
            `Could not fetch Liquipedia page (HTTP ${response.status}).`
        );
        return;
      }
      if (payload.draft?.game) {
        setGameFallback(payload.draft.game);
      }
      setSlugOverride(null);
      setWikitext(payload.wikitext);
    } catch (error) {
      setFetchError(
        error instanceof Error
          ? error.message
          : "Network error while fetching Liquipedia page."
      );
    } finally {
      setFetchingUrl(false);
    }
  };

  const attemptPublish = async (slug: string): Promise<PublishState> => {
    const body = { ...draft, slug, action: "import", actor: "Liquipedia Import" };
    try {
      const response = await fetch("/api/v1/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json().catch(() => null);
      const record = extractRecord(payload);
      if (response.ok) {
        const tier = TIERS.includes(record?.computedTier as Tier)
          ? (record?.computedTier as Tier)
          : evaluation.tier;
        const score =
          typeof record?.tierScore === "number" ? record.tierScore : evaluation.totalScore;
        return {
          status: "success",
          slug: typeof record?.slug === "string" ? record.slug : slug,
          tier,
          score,
        };
      }
      if (response.status === 409) {
        return {
          status: "conflict",
          slug,
          message: payloadMessage(payload, `Slug "${slug}" is already published.`),
        };
      }
      return {
        status: "error",
        message: payloadMessage(payload, `Publishing failed (HTTP ${response.status}).`),
      };
    } catch (error) {
      return {
        status: "error",
        message: error instanceof Error ? error.message : "Network error while publishing.",
      };
    }
  };

  const handlePublish = async () => {
    setPublish({ status: "publishing" });
    setPublish(await attemptPublish(draft.slug));
  };

  const handlePublishUnique = async () => {
    setPublish({ status: "publishing" });
    const base = draft.slug.replace(/-\d+$/, "");
    for (let attempt = 2; attempt <= 12; attempt++) {
      const suffix = `-${attempt}`;
      const slug = `${base.slice(0, 96 - suffix.length)}${suffix}`;
      const state = await attemptPublish(slug);
      if (state.status !== "conflict") {
        setPublish(state);
        return;
      }
    }
    setPublish({
      status: "error",
      message: "No free slug was found after 11 attempts. Edit the slug and try again.",
    });
  };

  const handleCopy = async () => {
    if (codeOutput === null) return;
    try {
      await navigator.clipboard.writeText(codeOutput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable in this context.
    }
  };

  const handleDownload = (format: "yaml" | "json") => {
    const content =
      format === "yaml" ? exportTournamentYaml(previewRecord) : exportTournamentJson(previewRecord);
    downloadText(
      `${draft.slug}.${format}`,
      content,
      format === "yaml" ? "text/yaml; charset=utf-8" : "application/json; charset=utf-8"
    );
  };

  const matchesCount = draft.bracket.reduce((sum, round) => sum + round.matches.length, 0);
  const hasSeeds = draft.participants.some((participant) => participant.seed);
  const hasCountries = draft.participants.some((participant) => participant.country);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      {/* Editor */}
      <section
        aria-labelledby="wikitext-editor-title"
        className="overflow-hidden rounded-md border border-line bg-surface"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div>
            <h2 id="wikitext-editor-title" className="font-display text-sm font-semibold text-chalk">
              Liquipedia wikitext
            </h2>
            <p className="text-xs text-meta">Paste a page source. Parsing runs live in your browser.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <GhostButton onClick={loadSample}>
              <Sparkles className="size-3.5 text-amber" aria-hidden="true" />
              Load King of Europe Sample
            </GhostButton>
            <GhostButton onClick={clearAll} disabled={!hasText}>
              <Eraser className="size-3.5" aria-hidden="true" />
              Clear
            </GhostButton>
          </div>
        </header>
        <form
          onSubmit={handleFetchUrl}
          className="border-b border-line bg-ground/50 px-5 py-3"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="liquipedia-url" className="sr-only">
              Liquipedia tournament page URL
            </label>
            <div className="relative flex-1">
              <Globe
                className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-meta"
                aria-hidden="true"
              />
              <input
                id="liquipedia-url"
                type="url"
                value={sourceUrl}
                onChange={(event) => {
                  setSourceUrl(event.target.value);
                  if (fetchError) setFetchError(null);
                }}
                placeholder="https://liquipedia.net/ageofempires/The_Garrison/2026"
                className="w-full rounded-sm border border-line bg-surface py-1.5 pr-3 pl-8 font-mono text-xs text-chalk placeholder:text-meta focus:border-amber focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!sourceUrl.trim() || fetchingUrl}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-sm border border-amber/50 bg-amber/15 px-3 py-1.5 text-xs font-medium text-amber transition-colors hover:bg-amber/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {fetchingUrl ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Globe className="size-3.5" aria-hidden="true" />
              )}
              {fetchingUrl ? "Fetching…" : "Fetch from Liquipedia"}
            </button>
          </div>
          {fetchError ? (
            <p className="mt-2 text-xs text-[#ff7a80]">{fetchError}</p>
          ) : null}
        </form>
        <label htmlFor="wikitext-source" className="sr-only">
          Liquipedia wikitext source
        </label>
        <textarea
          id="wikitext-source"
          value={wikitext}
          onChange={(event) => {
            setWikitext(event.target.value);
            setSlugOverride(null);
            setPublish({ status: "idle" });
          }}
          placeholder={PLACEHOLDER}
          spellCheck={false}
          className="block min-h-[640px] w-full resize-none bg-transparent px-5 py-4 font-mono text-[13px] leading-6 text-chalk placeholder:text-meta focus:outline-none"
        />
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <label className="flex items-center gap-2 text-xs text-meta">
            Game fallback
            <Select
              size="sm"
              value={gameFallback}
              onChange={setGameFallback}
              options={GAME_LIST.map((entry) => ({
                value: entry.slug,
                label: entry.shortName,
              }))}
            />
          </label>
          <p className="font-mono text-xs tabular-nums text-meta">
            {parsed.detectedTemplates.length} templates · {parsed.rawFieldsCount} fields ·{" "}
            {wikitext.length.toLocaleString("en-US")} chars
          </p>
        </footer>
      </section>

      {/* Preview */}
      <section
        aria-labelledby="wikitext-preview-title"
        className="overflow-hidden rounded-md border border-line bg-surface"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-3 py-2">
          <h2 id="wikitext-preview-title" className="sr-only">
            Parsed preview
          </h2>
          <div role="tablist" aria-label="Preview format" className="flex flex-wrap gap-1">
            {TABS.map((entry) => {
              const selected = tab === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  id={`tab-${entry.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${entry.id}`}
                  onClick={() => setTab(entry.id)}
                  className={`rounded-sm px-3 py-1.5 font-mono text-xs transition-colors ${
                    selected
                      ? "bg-elevated text-chalk"
                      : "text-meta hover:bg-elevated/60 hover:text-pewter"
                  }`}
                >
                  {entry.label}
                </button>
              );
            })}
          </div>
          {tab !== "structured" ? (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-elevated px-2 py-1 font-mono text-xs text-pewter hover:border-pewter hover:text-chalk"
            >
              {copied ? <Check className="size-3.5 text-emerald" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </header>

        <div
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          className="max-h-[720px] overflow-y-auto"
        >
          {!hasText ? (
            <div className="flex min-h-[520px] flex-col items-center justify-center gap-4 px-8 text-center">
              <Braces className="size-10 text-line" aria-hidden="true" />
              <div>
                <p className="font-display text-lg font-semibold text-chalk">Nothing to parse yet</p>
                <p className="mt-1 max-w-sm text-sm text-pewter">
                  Paste a Liquipedia page source on the left, or load the real King of Europe sample to
                  see a full migration with bracket, schedule and broadcast crew.
                </p>
              </div>
              <button
                type="button"
                onClick={loadSample}
                className="inline-flex items-center gap-2 rounded-sm bg-amber px-4 py-2 text-sm font-semibold text-ground transition-colors hover:bg-amber/90"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Load King of Europe Sample
              </button>
            </div>
          ) : tab === "structured" ? (
            <div className="space-y-6 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <GamePill game={draft.game} />
                    <TierBadge tier={evaluation.tier} score={evaluation.totalScore} />
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide ${STATUS_STYLES[draft.status]}`}
                    >
                      {draft.status === "live" ? (
                        <span className="size-1.5 rounded-full bg-crimson" aria-hidden="true" />
                      ) : null}
                      {draft.status}
                    </span>
                  </div>
                  <h3 className="truncate font-display text-2xl font-semibold tracking-tight text-chalk">
                    {draft.name}
                  </h3>
                  <p className="mt-1 font-mono text-xs tabular-nums text-pewter">
                    {draft.startDate} → {draft.endDate} · {draft.location}
                    {draft.isLan ? " · LAN" : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-2xl tabular-nums text-amber">
                    {formatUsd(draft.prizePoolUsd)}
                  </p>
                  <p className="text-xs text-meta">prize pool</p>
                </div>
              </div>

              <div>
                <label htmlFor="draft-slug" className="mb-1 block font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-meta">
                  Slug (editable)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="draft-slug"
                    value={draft.slug}
                    onChange={(event) => setSlugOverride(event.target.value)}
                    aria-invalid={!slugValid}
                    spellCheck={false}
                    className="w-full rounded-sm border border-line bg-elevated px-3 py-2 font-mono text-sm text-chalk focus:outline-none"
                  />
                  {slugValid ? (
                    <Check className="size-4 shrink-0 text-emerald" aria-label="Valid slug" />
                  ) : (
                    <CircleAlert className="size-4 shrink-0 text-crimson" aria-label="Invalid slug" />
                  )}
                </div>
                {!slugValid ? (
                  <p className="mt-1 text-xs text-crimson">
                    Lowercase kebab-case, 2–96 characters (letters, digits, single hyphens).
                  </p>
                ) : null}
              </div>

              <dl className="grid gap-x-8 sm:grid-cols-2">
                <MetaRow label="Game">
                  {game.name}
                  {draft.gameVersion ? <span className="text-meta"> · {draft.gameVersion}</span> : null}
                </MetaRow>
                <MetaRow label="Format">
                  {draft.format} · {draft.qualificationModel}
                </MetaRow>
                <MetaRow label="Participants">
                  <span className="tabular-nums">{draft.participantCount}</span> registered ·{" "}
                  <span className="tabular-nums">{draft.participants.length}</span> parsed
                </MetaRow>
                <MetaRow label="Bracket">
                  <span className="tabular-nums">{draft.bracket.length}</span> rounds ·{" "}
                  <span className="tabular-nums">{matchesCount}</span> matches ·{" "}
                  <span className="tabular-nums">{draft.schedule.length}</span> slots
                </MetaRow>
                <MetaRow label="Organizers">{draft.organizers.join(", ")}</MetaRow>
                <MetaRow label="Casters">
                  {draft.casters.length > 0 ? draft.casters.join(", ") : <span className="text-meta">—</span>}
                </MetaRow>
                <MetaRow label="Admins">
                  {draft.admins.length > 0 ? draft.admins.join(", ") : <span className="text-meta">—</span>}
                </MetaRow>
                <MetaRow label="Matcherino">
                  {draft.links.matcherinoId ? (
                    <a href={draft.links.matcherinoUrl} target="_blank" rel="noopener noreferrer" className="text-ice hover:underline">
                      #{draft.links.matcherinoId}
                    </a>
                  ) : (
                    <span className="text-meta">—</span>
                  )}
                </MetaRow>
              </dl>

              <div className="rounded-sm border border-line bg-elevated/40 p-4">
                <div className="flex items-center justify-between gap-3">
                  <SectionTitle>Deterministic tier score</SectionTitle>
                  <Link href="/rules" className="font-mono text-[11px] text-ice hover:underline">
                    formula v{TIER_FORMULA_VERSION} → /rules
                  </Link>
                </div>
                <ul className="space-y-2">
                  {evaluation.criteria.map((criterion) => (
                    <li key={criterion.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-pewter">{criterion.label}</span>
                          <span className="font-mono tabular-nums text-chalk">
                            {criterion.score}/{criterion.maxScore}
                          </span>
                        </div>
                        <div className="mt-1 h-1 rounded-full bg-line">
                          <div
                            className="h-1 rounded-full bg-amber"
                            style={{ width: `${Math.min(100, (criterion.score / criterion.maxScore) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-meta">{evaluation.rationale}</p>
              </div>

              <div>
                <SectionTitle count={draft.mapPool.length}>Map pool</SectionTitle>
                {draft.mapPool.length === 0 ? (
                  <p className="text-sm text-meta">No maps found.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {draft.mapPool.map((map) => (
                      <li
                        key={map.name}
                        className="rounded-sm border border-line bg-elevated px-2.5 py-1 text-xs text-chalk"
                        title={[map.mode, map.custom ? "custom" : null, map.note].filter(Boolean).join(" · ")}
                      >
                        {map.name}
                        {map.mode ? <span className="ml-1.5 text-meta">{map.mode}</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <SectionTitle count={draft.participants.length}>Participants</SectionTitle>
                {draft.participants.length === 0 ? (
                  <p className="text-sm text-meta">No participants found.</p>
                ) : (
                  <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {draft.participants.map((participant) => (
                      <li
                        key={participant.id}
                        className="flex items-center gap-2 rounded-sm border border-line/70 bg-elevated/40 px-2.5 py-1.5 text-xs"
                      >
                        {hasSeeds ? (
                          <span className="w-6 shrink-0 font-mono text-meta">{participant.seed}</span>
                        ) : null}
                        <span className="truncate text-chalk">{participant.name}</span>
                        {participant.country ? (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-meta">
                            <CountryFlag
                              code={participant.country}
                              size="xs"
                              title={
                                getCountryName(participant.country) ??
                                participant.country
                              }
                            />
                            {participant.country}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {draft.bracket.length > 0 ? (
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <SectionTitle count={draft.bracket.length}>Bracket rounds</SectionTitle>
                    <ul className="space-y-1.5 text-xs">
                      {draft.bracket.map((round) => (
                        <li key={round.id} className="flex items-center justify-between gap-2 border-b border-line/60 py-1.5 last:border-b-0">
                          <span className="text-chalk">{round.title}</span>
                          <span className="font-mono tabular-nums text-meta">
                            {round.matches.length} · BO{round.bestOf}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <SectionTitle count={draft.schedule.length}>Schedule</SectionTitle>
                    <ul className="space-y-1.5 text-xs">
                      {draft.schedule.slice(0, 6).map((slot) => (
                        <li key={slot.id} className="flex items-start justify-between gap-2 border-b border-line/60 py-1.5 last:border-b-0">
                          <span className="min-w-0 truncate text-chalk">{slot.title}</span>
                          <span className="shrink-0 font-mono tabular-nums text-meta">
                            {slot.startsAt.slice(5, 16).replace("T", " ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {draft.prizeDistribution.length > 0 ? (
                <div>
                  <SectionTitle count={draft.prizeDistribution.length}>Prize distribution</SectionTitle>
                  <table className="w-full text-xs">
                    <tbody>
                      {draft.prizeDistribution.map((row) => (
                        <tr key={row.placement} className="border-b border-line/60 last:border-b-0">
                          <td className="py-1.5 font-mono text-pewter">{row.placement}</td>
                          <td className="py-1.5 text-meta">{row.players} player{row.players === 1 ? "" : "s"}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums text-chalk">
                            {formatUsd(row.amountUsd)}
                          </td>
                          <td className="py-1.5 text-right font-mono tabular-nums text-meta">
                            {row.sharePercent !== undefined ? `${row.sharePercent}%` : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {parsed.warnings.length > 0 ? (
                <div>
                  <SectionTitle count={parsed.warnings.length}>Import notes</SectionTitle>
                  <ul className="space-y-1.5">
                    {parsed.warnings.map((warning) => (
                      <li key={warning} className="flex items-start gap-2 text-xs text-pewter">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden="true" />
                        <span>{warning}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="relative">
              <pre className="max-h-[720px] overflow-auto p-5 font-mono text-[12.5px] leading-5 text-chalk whitespace-pre">
                {codeOutput}
              </pre>
            </div>
          )}
        </div>

        <footer className="space-y-3 border-t border-line bg-elevated/30 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePublish}
              disabled={!canPublish}
              className="inline-flex items-center gap-2 rounded-sm bg-amber px-4 py-2 text-sm font-semibold text-ground transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {publish.status === "publishing" ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-4" aria-hidden="true" />
              )}
              {publish.status === "publishing" ? "Publishing…" : "Publish to OpenBracket"}
            </button>
            <GhostButton onClick={() => handleDownload("yaml")} disabled={!hasText || !validation.success}>
              <Download className="size-3.5" aria-hidden="true" />
              Download YAML
            </GhostButton>
            <GhostButton onClick={() => handleDownload("json")} disabled={!hasText || !validation.success}>
              <Download className="size-3.5" aria-hidden="true" />
              Download JSON
            </GhostButton>
            <span className="ml-auto hidden text-xs text-meta sm:inline">
              POST /api/v1/tournaments · action: import
            </span>
          </div>
          {!validation.success && hasText ? (
            <p className="flex items-center gap-2 text-xs text-crimson">
              <CircleAlert className="size-3.5" aria-hidden="true" />
              {firstIssue}
            </p>
          ) : null}
          {publish.status === "success" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-emerald/50 bg-emerald/10 px-4 py-3 text-sm text-chalk" role="status">
              <span className="inline-flex items-center gap-2">
                <Check className="size-4 text-emerald" aria-hidden="true" />
                Published <span className="font-semibold">{draft.name}</span> as{" "}
                <span className="font-mono tabular-nums">{publish.tier}-Tier · {publish.score}/100</span>
              </span>
              <Link
                href={`/tournaments/${publish.slug}`}
                className="inline-flex items-center gap-1.5 rounded-sm border border-emerald/50 px-3 py-1.5 text-xs font-semibold text-emerald hover:bg-emerald/10"
              >
                Open tournament page
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
          {publish.status === "conflict" ? (
            <div className="rounded-sm border border-amber/50 bg-amber/10 px-4 py-3 text-sm" role="alert">
              <p className="inline-flex items-center gap-2 text-chalk">
                <TriangleAlert className="size-4 text-amber" aria-hidden="true" />
                {publish.message}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link
                  href={`/tournaments/${publish.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-pewter hover:border-pewter hover:text-chalk"
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                  Open existing /tournaments/{publish.slug}
                </Link>
                <GhostButton onClick={handlePublishUnique}>
                  Publish as {`${draft.slug.replace(/-\d+$/, "")}-2`}
                </GhostButton>
              </div>
            </div>
          ) : null}
          {publish.status === "error" ? (
            <p className="flex items-center gap-2 rounded-sm border border-crimson/50 bg-crimson/10 px-4 py-3 text-sm text-chalk" role="alert">
              <CircleAlert className="size-4 shrink-0 text-crimson" aria-hidden="true" />
              {publish.message}
            </p>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
