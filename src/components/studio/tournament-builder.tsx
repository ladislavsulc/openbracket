"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { InputHTMLAttributes, KeyboardEvent, ReactNode, TextareaHTMLAttributes } from "react";
import { GAME_LIST } from "@/lib/games";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { calculateTier, QUALIFICATION_MODEL_LABEL, TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import {
  QUALIFICATION_MODELS,
  TOURNAMENT_FORMATS,
  TOURNAMENT_STATUSES,
  tournamentInputSchema,
} from "@/lib/types";
import type {
  BracketRound,
  ExternalLinks,
  GameSlug,
  MapPoolItem,
  Participant,
  QualificationModel,
  ScheduleSlot,
  Tier,
  TierEvaluation,
  TournamentFormat,
  TournamentInput,
  TournamentRecord,
  TournamentStatus,
  VisibilityEvaluation,
} from "@/lib/types";
import { BracketEditor } from "./bracket-editor";
import { TierBadge } from "@/components/ui/tier-badge";

export interface TournamentBuilderProps {
  initialData?: TournamentRecord;
  mode: "create" | "edit";
}

const TABS = [
  { id: "basics", label: "Basics & Branding" },
  { id: "format", label: "Format, Prize & Links" },
  { id: "participants", label: "Participants" },
  { id: "bracket", label: "Bracket" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const LINK_FIELDS = [
  { key: "website", label: "Website", placeholder: "https://example.com/event" },
  { key: "matcherinoId", label: "Matcherino ID", placeholder: "12345" },
  { key: "twitch", label: "Twitch", placeholder: "https://twitch.tv/channel" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@channel" },
  { key: "discord", label: "Discord", placeholder: "https://discord.gg/invite" },
] as const;

const TIER_COLORS: Record<Tier, string> = {
  S: "#e5a93b",
  A: "#38bdf8",
  B: "#2ec27e",
  C: "#9aa5b6",
  Community: "#9aa5b6",
};

const PLACEMENT_LABELS: Record<VisibilityEvaluation["placement"], string> = {
  hero: "Homepage Hero",
  "upcoming-feed": "Upcoming Feed",
  "calendar-only": "Calendar Only",
};

const GAME_OPTIONS = GAME_LIST.map((game) => ({ value: game.slug, label: game.name }));
const FORMAT_OPTIONS = TOURNAMENT_FORMATS.map((value) => ({ value, label: TOURNAMENT_FORMAT_LABEL[value] }));
const titleCase = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

const STATUS_OPTIONS = TOURNAMENT_STATUSES.map((value) => ({ value, label: titleCase(value) }));
const QUALIFICATION_OPTIONS = QUALIFICATION_MODELS.map((value) => ({
  value,
  label: QUALIFICATION_MODEL_LABEL[value],
}));

function parseApiError(body: unknown, status: number): { message: string; details: string } {
  const error = body as { message?: unknown; details?: unknown } | null;
  const message = typeof error?.message === "string" ? error.message : `Request failed (${status}).`;
  const details = Array.isArray(error?.details)
    ? error.details
        .map((item) => {
          const { path, message: detail } = item as { path: string; message: string };
          return `${path}: ${detail}`;
        })
        .join(" · ")
    : "";
  return { message, details };
}

function readSlug(body: unknown): string | undefined {
  const slug = (body as { slug?: unknown } | null)?.slug;
  return typeof slug === "string" ? slug : undefined;
}

const fieldBaseClass =
  "rounded-md border border-line bg-elevated px-3 py-2 text-sm text-chalk outline-none transition-colors placeholder:text-meta focus:border-ice";
const fieldClass = `${fieldBaseClass} w-full`;
const iconButtonClass =
  "flex shrink-0 items-center justify-center rounded-md border border-line p-2 text-pewter transition-colors hover:border-crimson hover:text-crimson";
const addRowButtonClass =
  "inline-flex items-center gap-1.5 rounded-md border border-dashed border-line px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-ice hover:text-chalk";
const sectionTitleClass = "text-xs font-semibold tracking-[0.15em] text-chalk uppercase";

interface PrizeRowDraft {
  placement: string;
  players: string;
  amountUsd: string;
  sharePercent: string;
}

interface Draft {
  name: string;
  slug: string;
  shortName: string;
  game: GameSlug;
  gameVersion: string;
  summary: string;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
  location: string;
  isLan: boolean;
  verifiedOrganizer: boolean;
  organizerSlug: string;
  organizersText: string;
  castersText: string;
  adminsText: string;
  logoSvg: string;
  logoUrl: string;
  accentColor: string;
  format: TournamentFormat;
  qualificationModel: QualificationModel;
  participantCount: string;
  topRankedCount: string;
  prizePoolUsd: string;
  crowdfundingEnabled: boolean;
  crowdfundingGoalUsd: string;
  links: ExternalLinks;
  prizeDistribution: PrizeRowDraft[];
  mapPool: MapPoolItem[];
  rulesText: string;
  participants: Participant[];
  bracket: BracketRound[];
  schedule: ScheduleSlot[];
}

type SubmitState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; slug: string; message: string };

const csv = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
const lines = (value: string) => value.split("\n").map((item) => item.trim()).filter(Boolean);
const num = (value: string, fallback = 0) => {
  const parsed = Number(value);
  return value.trim() === "" || !Number.isFinite(parsed) ? fallback : parsed;
};
const optional = (value: string | undefined) => value?.trim() || undefined;
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const today = () => new Date().toISOString().slice(0, 10);

function toDraft(data?: TournamentRecord): Draft {
  return {
    name: data?.name ?? "",
    slug: data?.slug ?? "",
    shortName: data?.shortName ?? "",
    game: data?.game ?? "aoe2",
    gameVersion: data?.gameVersion ?? "",
    summary: data?.summary ?? "",
    startDate: data?.startDate.slice(0, 10) ?? today(),
    endDate: data?.endDate.slice(0, 10) ?? today(),
    status: data?.status ?? "upcoming",
    location: data?.location ?? "Online",
    isLan: data?.isLan ?? false,
    verifiedOrganizer: data?.verifiedOrganizer ?? false,
    organizerSlug: data?.organizerSlug ?? "",
    organizersText: data?.organizers.join(", ") ?? "",
    castersText: data?.casters.join(", ") ?? "",
    adminsText: data?.admins.join(", ") ?? "",
    logoSvg: data?.logoSvg ?? "",
    logoUrl: data?.logoUrl ?? "",
    accentColor: data?.accentColor ?? "",
    format: data?.format ?? "single-elimination",
    qualificationModel: data?.qualificationModel ?? "invitational",
    participantCount: String(data?.participantCount ?? 16),
    topRankedCount: String(data?.topRankedCount ?? 0),
    prizePoolUsd: String(data?.prizePoolUsd ?? 0),
    crowdfundingEnabled: data?.crowdfundingEnabled ?? false,
    crowdfundingGoalUsd: data?.crowdfundingGoalUsd == null ? "" : String(data.crowdfundingGoalUsd),
    links: {
      website: data?.links.website ?? "",
      matcherinoId: data?.links.matcherinoId ?? "",
      matcherinoUrl: data?.links.matcherinoUrl ?? "",
      twitch: data?.links.twitch ?? "",
      youtube: data?.links.youtube ?? "",
      discord: data?.links.discord ?? "",
      liquipediaUrl: data?.links.liquipediaUrl ?? "",
      rulebookUrl: data?.links.rulebookUrl ?? "",
    },
    prizeDistribution:
      data?.prizeDistribution.map((row) => ({
        placement: row.placement,
        players: String(row.players),
        amountUsd: String(row.amountUsd),
        sharePercent: row.sharePercent == null ? "" : String(row.sharePercent),
      })) ?? [{ placement: "1st", players: "1", amountUsd: "", sharePercent: "" }],
    mapPool: data?.mapPool ?? [],
    rulesText: data?.specialRules.join("\n") ?? "",
    participants: data?.participants ?? [],
    bracket: data?.bracket ?? [],
    schedule: data?.schedule ?? [],
  };
}

function toInput(draft: Draft): TournamentInput {
  return {
    slug: draft.slug,
    name: draft.name,
    shortName: optional(draft.shortName),
    game: draft.game,
    gameVersion: optional(draft.gameVersion),
    summary: draft.summary,
    location: draft.location.trim() || "Online",
    isLan: draft.isLan,
    organizerSlug: draft.organizerSlug,
    organizers: csv(draft.organizersText),
    casters: csv(draft.castersText),
    admins: csv(draft.adminsText),
    logoSvg: optional(draft.logoSvg),
    logoUrl: optional(draft.logoUrl),
    accentColor: optional(draft.accentColor),
    startDate: draft.startDate,
    endDate: draft.endDate,
    status: draft.status,
    format: draft.format,
    qualificationModel: draft.qualificationModel,
    participantCount: num(draft.participantCount, 2),
    topRankedCount: num(draft.topRankedCount),
    prizePoolUsd: num(draft.prizePoolUsd),
    crowdfundingEnabled: draft.crowdfundingEnabled,
    crowdfundingGoalUsd: draft.crowdfundingGoalUsd.trim() ? num(draft.crowdfundingGoalUsd) : undefined,
    participants: draft.participants,
    bracket: draft.bracket,
    schedule: draft.schedule,
    mapPool: draft.mapPool.filter((item) => item.name.trim()),
    prizeDistribution: draft.prizeDistribution
      .filter((row) => row.placement.trim())
      .map((row) => ({
        placement: row.placement.trim(),
        players: Math.max(1, num(row.players, 1)),
        amountUsd: num(row.amountUsd),
        ...(row.sharePercent.trim() ? { sharePercent: num(row.sharePercent) } : {}),
      })),
    specialRules: lines(draft.rulesText),
    links: {
      website: optional(draft.links.website),
      matcherinoId: optional(draft.links.matcherinoId),
      matcherinoUrl: optional(draft.links.matcherinoUrl),
      twitch: optional(draft.links.twitch),
      youtube: optional(draft.links.youtube),
      discord: optional(draft.links.discord),
      liquipediaUrl: optional(draft.links.liquipediaUrl),
      rulebookUrl: optional(draft.links.rulebookUrl),
    },
    verifiedOrganizer: draft.verifiedOrganizer,
  };
}

interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

function TextInput({ value, onChange, className, ...rest }: TextInputProps) {
  return (
    <input
      {...rest}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={className ? `${fieldBaseClass} ${className}` : fieldClass}
    />
  );
}

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

function TextArea({ value, onChange, ...rest }: TextAreaProps) {
  return (
    <textarea
      {...rest}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${fieldClass} resize-y leading-relaxed`}
    />
  );
}

interface SelectProps<T extends string> {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

function Select<T extends string>({ value, options, onChange }: SelectProps<T>) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      className={fieldClass}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium tracking-wide text-pewter uppercase">
          {label}
        </span>
        {children}
      </label>
      {hint && <p className="mt-1 text-xs text-pewter">{hint}</p>}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-chalk">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-amber"
      />
      {label}
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className={sectionTitleClass}>{title}</h3>
      {children}
    </section>
  );
}

function ParticipantsTab({ participants, onChange }: { participants: Participant[]; onChange: (next: Participant[]) => void }) {
  const [bulk, setBulk] = useState("");
  const pendingNames = lines(bulk);

  const update = (id: string, patch: Partial<Participant>) =>
    onChange(participants.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  return (
    <div className="space-y-8">
      <Section title="Roster">
        <p className="font-mono text-xs tabular-nums text-pewter">
          {participants.length} participants · bracket generator supports 4, 8, or 16 slots
        </p>
        {participants.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-pewter">
            No participants yet. Add them one by one or bulk paste below.
          </p>
        ) : (
          <ul className="space-y-2">
            {participants.map((participant, index) => (
              <li key={participant.id} className="flex items-center gap-2">
                <span className="w-8 shrink-0 text-right font-mono text-xs tabular-nums text-pewter">
                  {index + 1}
                </span>
                <TextInput
                  aria-label={`Participant ${index + 1} name`}
                  value={participant.name}
                  onChange={(name) => update(participant.id, { name })}
                  placeholder="Participant or team name"
                />
                <TextInput
                  aria-label={`Participant ${index + 1} seed`}
                  value={participant.seed ?? ""}
                  onChange={(seed) => update(participant.id, { seed: seed || undefined })}
                  placeholder="Seed"
                  className="w-24"
                />
                <TextInput
                  aria-label={`Participant ${index + 1} country`}
                  value={participant.country ?? ""}
                  onChange={(country) => update(participant.id, { country: country || undefined })}
                  placeholder="Country"
                  className="w-28"
                />
                <button
                  type="button"
                  aria-label={`Remove ${participant.name || `participant ${index + 1}`}`}
                  onClick={() => onChange(participants.filter((p) => p.id !== participant.id))}
                  className={iconButtonClass}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => onChange([...participants, { id: crypto.randomUUID(), name: "", confirmed: true }])}
          className={addRowButtonClass}
        >
          <Plus size={14} aria-hidden="true" /> Add participant
        </button>
      </Section>

      <Section title="Bulk paste">
        <TextArea
          aria-label="Bulk participant names"
          rows={6}
          value={bulk}
          onChange={setBulk}
          placeholder={"One name per line, for example:\nTheViper\nDauT\nHera\nMbL"}
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pendingNames.length === 0}
            onClick={() => {
              const added = pendingNames.map((name) => ({ id: crypto.randomUUID(), name, confirmed: true }));
              onChange([...participants, ...added]);
              setBulk("");
            }}
            className="rounded-md bg-amber px-3 py-1.5 text-xs font-semibold text-ground transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add {pendingNames.length} name{pendingNames.length === 1 ? "" : "s"}
          </button>
          {participants.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs text-pewter transition-colors hover:text-crimson"
            >
              Clear all
            </button>
          )}
        </div>
      </Section>
    </div>
  );
}

function TierPanel({ evaluation }: { evaluation: TierEvaluation }) {
  const color = TIER_COLORS[evaluation.tier];
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-pewter uppercase">Live tier score</h2>
        <TierBadge tier={evaluation.tier} />
      </header>
      <p className="mt-3 flex items-baseline gap-1.5 font-mono tabular-nums">
        <span className="text-3xl font-semibold" style={{ color }}>
          {evaluation.totalScore}
        </span>
        <span className="text-sm text-pewter">/ {evaluation.maxScore}</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ground">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${evaluation.totalScore}%`, background: color }}
        />
      </div>
      <ul className="mt-4 space-y-3">
        {evaluation.criteria.map((criterion) => (
          <li key={criterion.id}>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-chalk">{criterion.label}</span>
              <span className="font-mono tabular-nums text-pewter">
                {criterion.score}/{criterion.maxScore}
              </span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-ground">
              <div
                className="h-full rounded-full"
                style={{ width: `${(criterion.score / criterion.maxScore) * 100}%`, background: color }}
              />
            </div>
            <p className="mt-1 text-xs text-pewter">{criterion.detail}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-pewter">{evaluation.rationale}</p>
    </section>
  );
}

function VisibilityPanel({ visibility }: { visibility: VisibilityEvaluation }) {
  const color = visibility.visibleOnHomepage ? "#2ec27e" : "#9aa5b6";
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="text-xs font-semibold tracking-wide text-pewter uppercase">Homepage visibility</h2>
      <p className="mt-3 flex items-center gap-2">
        <span className="size-2 rounded-full" style={{ background: color }} />
        <span className="text-sm font-semibold" style={{ color }}>
          {PLACEMENT_LABELS[visibility.placement]}
        </span>
      </p>
      <p className="mt-2 text-xs leading-relaxed text-pewter">{visibility.reason}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-xs">
        <dt className="text-pewter">Starts in</dt>
        <dd className="text-right font-mono tabular-nums text-chalk">{visibility.daysUntilStart}d</dd>
        <dt className="text-pewter">Homepage window</dt>
        <dd className="text-right font-mono tabular-nums text-chalk">{visibility.windowDaysForTier}d</dd>
        <dt className="text-pewter">Next transition</dt>
        <dd className="text-right font-mono tabular-nums text-chalk">
          {visibility.nextTransitionAt ? visibility.nextTransitionAt.slice(0, 10) : "—"}
        </dd>
      </dl>
      <Link href={visibility.ruleRef} className="mt-3 inline-block text-xs text-ice hover:underline">
        Visibility rules
      </Link>
    </section>
  );
}

export function TournamentBuilder({ initialData, mode }: TournamentBuilderProps) {
  const baseId = useId();
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());
  const [draft, setDraft] = useState<Draft>(() => toDraft(initialData));
  const [activeTab, setActiveTab] = useState<TabId>("basics");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [organizerSlugTouched, setOrganizerSlugTouched] = useState(mode === "edit");
  const [activeSlug, setActiveSlug] = useState<string | null>(initialData?.slug ?? null);
  const [submitState, setSubmitState] = useState<SubmitState>({ status: "idle" });
  const [dirty, setDirty] = useState(false);

  const patch = (partial: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...partial }));
    setDirty(true);
    setSubmitState((prev) => (prev.status === "success" ? { status: "idle" } : prev));
  };
  const isEdit = activeSlug !== null;
  const slugLocked = mode === "edit";

  useEffect(() => {
    if (!dirty || submitState.status === "success") return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, submitState.status]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === activeTab);
    const next = TABS[(index + delta + TABS.length) % TABS.length];
    setActiveTab(next.id);
    tabRefs.current.get(next.id)?.focus();
  };

  const input = toInput(draft);
  const evaluation = calculateTier(input);
  const visibility = evaluateHomepageVisibility({
    game: input.game,
    tier: evaluation.tier,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
  });
  const prizeTotal = draft.prizeDistribution.reduce((sum, row) => sum + num(row.amountUsd), 0);
  const logoPreviewUrl = draft.logoUrl.trim()
    ? draft.logoUrl.trim()
    : draft.logoSvg.trim()
      ? `data:image/svg+xml;utf8,${encodeURIComponent(draft.logoSvg)}`
      : null;

  const handleNameChange = (name: string) =>
    patch({ name, ...(slugTouched ? {} : { slug: slugify(name) }) });
  const handleSlugChange = (slug: string) => {
    setSlugTouched(true);
    patch({ slug });
  };
  const handleOrganizersChange = (organizersText: string) =>
    patch({
      organizersText,
      ...(organizerSlugTouched ? {} : { organizerSlug: slugify(csv(organizersText)[0] ?? "") }),
    });

  const handleSubmit = async () => {
    const parsed = tournamentInputSchema.safeParse(input);
    if (!parsed.success) {
      setSubmitState({
        status: "error",
        message: parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "form"}: ${issue.message}`)
          .join(" · "),
      });
      return;
    }

    setSubmitState({ status: "loading" });
    try {
      const requestPayload = isEdit
        ? {
            ...parsed.data,
            shortName: parsed.data.shortName ?? null,
            gameVersion: parsed.data.gameVersion ?? null,
            logoSvg: parsed.data.logoSvg ?? null,
            logoUrl: parsed.data.logoUrl ?? null,
            accentColor: parsed.data.accentColor ?? null,
            crowdfundingGoalUsd: parsed.data.crowdfundingGoalUsd ?? null,
          }
        : parsed.data;
      const response = await fetch(
        isEdit ? `/api/v1/tournaments/${activeSlug}` : "/api/v1/tournaments",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestPayload),
        }
      );
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const { message, details } = parseApiError(body, response.status);
        throw new Error(details ? `${message} — ${details}` : message);
      }
      const slug = readSlug(body) ?? parsed.data.slug;
      setActiveSlug(slug);
      setSlugTouched(true);
      setDirty(false);
      setSubmitState({
        status: "success",
        slug,
        message: `${isEdit ? "Saved" : "Published"} ${parsed.data.name}.`,
      });
    } catch (error) {
      setSubmitState({
        status: "error",
        message: error instanceof Error ? error.message : "Something went wrong.",
      });
    }
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(input, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${draft.slug || "tournament"}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const updatePrizeRow = (index: number, changes: Partial<PrizeRowDraft>) =>
    patch({
      prizeDistribution: draft.prizeDistribution.map((row, i) => (i === index ? { ...row, ...changes } : row)),
    });
  const updateMap = (index: number, changes: Partial<MapPoolItem>) =>
    patch({ mapPool: draft.mapPool.map((item, i) => (i === index ? { ...item, ...changes } : item)) });

  const submitLabel = submitState.status === "loading"
    ? isEdit
      ? "Saving…"
      : "Publishing…"
    : isEdit
      ? "Save Changes"
      : "Publish Tournament";
  const submitButtonClass =
    "rounded-lg bg-amber px-4 py-3 text-sm font-semibold text-ground transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <div className="text-chalk">
      <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-amber uppercase">OpenBracket Studio</p>
            <h1 className="font-display mt-1 text-2xl font-semibold">
              {mode === "edit" ? `Edit: ${initialData?.name ?? "Tournament"}` : "Create Tournament"}
            </h1>
            <p className="mt-1 text-sm text-pewter">
              Zero wikitext. Transparent tier rules. Every save is recorded as a revision.
            </p>
          </div>
          <nav
            role="tablist"
            aria-label="Editor sections"
            onKeyDown={onTabKeyDown}
            className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1"
          >
            {TABS.map((tab) => (
              <button
                key={tab.id}
                ref={(node) => {
                  if (node) tabRefs.current.set(tab.id, node);
                  else tabRefs.current.delete(tab.id);
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls={`${baseId}-panel`}
                tabIndex={activeTab === tab.id ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  activeTab === tab.id
                    ? "bg-elevated text-chalk"
                    : "text-pewter hover:text-chalk"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </header>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div
            role="tabpanel"
            id={`${baseId}-panel`}
            aria-labelledby={`${baseId}-tab-${activeTab}`}
            className="min-w-0 space-y-8 rounded-card border border-line bg-surface p-5 sm:p-6"
          >
            {activeTab === "basics" && (
              <>
                <Section title="Identity">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tournament name">
                      <TextInput value={draft.name} onChange={handleNameChange} placeholder="Red Bull Wololo: Legacy" />
                    </Field>
                    <Field
                      label="Slug"
                      hint={slugLocked ? "Slugs are locked after publishing." : "Auto-generated from the name. Lowercase kebab-case."}
                    >
                      <TextInput
                        value={draft.slug}
                        onChange={handleSlugChange}
                        readOnly={slugLocked}
                        placeholder="red-bull-wololo-legacy"
                        className={slugLocked ? "text-pewter" : undefined}
                      />
                    </Field>
                    <Field label="Short name" hint="Optional. Used in tight bracket layouts.">
                      <TextInput value={draft.shortName} onChange={(shortName) => patch({ shortName })} placeholder="RBW Legacy" />
                    </Field>
                    <Field label="Game">
                      <Select value={draft.game} options={GAME_OPTIONS} onChange={(game) => patch({ game })} />
                    </Field>
                    <Field label="Game version" hint="Optional. Patch or expansion.">
                      <TextInput value={draft.gameVersion} onChange={(gameVersion) => patch({ gameVersion })} placeholder="Update 141935" />
                    </Field>
                    <Field label="Accent color" hint="Optional hex color used in tournament branding.">
                      <TextInput value={draft.accentColor} onChange={(accentColor) => patch({ accentColor })} placeholder="#e5a93b" />
                    </Field>
                  </div>
                  <Field label="Summary" hint={`${draft.summary.length}/1000 characters. Minimum 10.`}>
                    <TextArea
                      rows={4}
                      value={draft.summary}
                      onChange={(summary) => patch({ summary })}
                      placeholder="Who is playing, what is at stake, and why it matters."
                    />
                  </Field>
                </Section>

                <Section title="Schedule & location">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Start date">
                      <TextInput type="date" value={draft.startDate} onChange={(startDate) => patch({ startDate })} />
                    </Field>
                    <Field label="End date">
                      <TextInput type="date" value={draft.endDate} onChange={(endDate) => patch({ endDate })} />
                    </Field>
                    <Field label="Status">
                      <Select value={draft.status} options={STATUS_OPTIONS} onChange={(status) => patch({ status })} />
                    </Field>
                    <Field label="Location">
                      <TextInput value={draft.location} onChange={(location) => patch({ location })} placeholder="Online" />
                    </Field>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <Toggle label="This is a LAN event" checked={draft.isLan} onChange={(isLan) => patch({ isLan })} />
                    <Toggle
                      label="Verified organizer"
                      checked={draft.verifiedOrganizer}
                      onChange={(verifiedOrganizer) => patch({ verifiedOrganizer })}
                    />
                  </div>
                </Section>

                <Section title="Team">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Organizers" hint="Comma-separated. The first organizer sets the organizer slug.">
                      <TextInput
                        value={draft.organizersText}
                        onChange={handleOrganizersChange}
                        placeholder="Red Bull, Nili's Studio"
                      />
                    </Field>
                    <Field label="Organizer slug" hint="Auto-derived from the first organizer until you edit it.">
                      <TextInput
                        value={draft.organizerSlug}
                        onChange={(organizerSlug) => {
                          setOrganizerSlugTouched(true);
                          patch({ organizerSlug });
                        }}
                        placeholder="red-bull"
                      />
                    </Field>
                    <Field label="Casters" hint="Comma-separated.">
                      <TextInput value={draft.castersText} onChange={(castersText) => patch({ castersText })} placeholder="T90Official, Demuslim" />
                    </Field>
                    <Field label="Admins" hint="Comma-separated.">
                      <TextInput value={draft.adminsText} onChange={(adminsText) => patch({ adminsText })} placeholder="tournament_admin" />
                    </Field>
                  </div>
                </Section>

                <Section title="Branding">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-elevated px-3 py-2 text-xs text-pewter">
                    <span>Upload or paste your official SVG/PNG freely — zero AI logo gatekeeping.</span>
                    <label className="cursor-pointer rounded border border-amber/40 bg-amber/10 px-2.5 py-1 font-medium text-amber transition-colors hover:bg-amber/20">
                      Upload PNG / SVG
                      <input
                        type="file"
                        accept="image/svg+xml,image/png,image/webp,image/jpeg"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          if (file.type === "image/svg+xml" || file.name.endsWith(".svg")) {
                            file.text().then((svg) => patch({ logoSvg: svg, logoUrl: "" }));
                          } else {
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                patch({ logoUrl: reader.result });
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                          event.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  <Field
                    label="Hosted image URL (PNG/SVG)"
                    hint="Takes priority over inline SVG when provided."
                  >
                    <div className="flex gap-2">
                      <TextInput
                        type="url"
                        value={draft.logoUrl}
                        onChange={(logoUrl) => patch({ logoUrl })}
                        placeholder="https://example.com/logo.png"
                      />
                      {draft.logoUrl.trim() && (
                        <button
                          type="button"
                          onClick={() => patch({ logoUrl: "" })}
                          className="shrink-0 rounded-md border border-line bg-elevated px-3 text-xs text-pewter hover:text-chalk"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                    <Field
                      label="Or inline SVG markup"
                      hint={
                        draft.logoUrl.trim()
                          ? "Hosted image URL above is active. Clear the URL to use inline SVG."
                          : undefined
                      }
                    >
                      <TextArea
                        rows={6}
                        value={draft.logoSvg}
                        onChange={(logoSvg) => patch({ logoSvg })}
                        placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">…</svg>'}
                        className="font-mono text-xs"
                      />
                    </Field>
                    <div className="flex w-32 flex-col items-center gap-2">
                      {logoPreviewUrl ? (
                        <img
                          src={logoPreviewUrl}
                          alt="Logo preview"
                          referrerPolicy="no-referrer"
                          className="size-24 rounded-lg border border-line bg-ground object-contain p-2"
                        />
                      ) : (
                        <div className="flex size-24 items-center justify-center rounded-lg border border-dashed border-line text-xs text-pewter">
                          Preview
                        </div>
                      )}
                      <span className="text-xs text-pewter">Preview</span>
                    </div>
                  </div>
                </Section>
              </>
            )}

            {activeTab === "format" && (
              <>
                <Section title="Format & field">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Format">
                      <Select value={draft.format} options={FORMAT_OPTIONS} onChange={(format) => patch({ format })} />
                    </Field>
                    <Field label="Qualification model">
                      <Select
                        value={draft.qualificationModel}
                        options={QUALIFICATION_OPTIONS}
                        onChange={(qualificationModel) => patch({ qualificationModel })}
                      />
                    </Field>
                    <Field label="Participant count" hint="Used by the tier calculator for bracket scale.">
                      <TextInput type="number" min={2} max={512} value={draft.participantCount} onChange={(participantCount) => patch({ participantCount })} className={`${fieldClass} font-mono tabular-nums`} />
                    </Field>
                    <Field label="Top-ranked entrants" hint="How many top-ranked players are in the field.">
                      <TextInput type="number" min={0} max={64} value={draft.topRankedCount} onChange={(topRankedCount) => patch({ topRankedCount })} className={`${fieldClass} font-mono tabular-nums`} />
                    </Field>
                  </div>
                </Section>

                <Section title="Prize pool">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Prize pool (USD)">
                      <TextInput type="number" min={0} step={100} value={draft.prizePoolUsd} onChange={(prizePoolUsd) => patch({ prizePoolUsd })} className={`${fieldClass} font-mono tabular-nums`} />
                    </Field>
                    <div className="flex flex-col justify-end gap-2">
                      <Toggle
                        label="Crowdfunding enabled"
                        checked={draft.crowdfundingEnabled}
                        onChange={(crowdfundingEnabled) => patch({ crowdfundingEnabled })}
                      />
                      {draft.crowdfundingEnabled && (
                        <TextInput
                          aria-label="Crowdfunding goal (USD)"
                          type="number"
                          min={0}
                          step={100}
                          value={draft.crowdfundingGoalUsd}
                          onChange={(crowdfundingGoalUsd) => patch({ crowdfundingGoalUsd })}
                          placeholder="Crowdfunding goal (USD)"
                          className={`${fieldClass} font-mono tabular-nums`}
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="grid grid-cols-[1fr_72px_120px_120px_40px] gap-2 text-xs font-medium text-pewter uppercase">
                      <span>Placement</span>
                      <span>Players</span>
                      <span>USD</span>
                      <span>Share %</span>
                      <span className="sr-only">Remove</span>
                    </div>
                    {draft.prizeDistribution.map((row, index) => (
                      <div key={index} className="grid grid-cols-[1fr_72px_120px_120px_40px] gap-2">
                        <TextInput aria-label="Placement" value={row.placement} onChange={(placement) => updatePrizeRow(index, { placement })} placeholder="1st" />
                        <TextInput aria-label="Players" type="number" min={1} value={row.players} onChange={(players) => updatePrizeRow(index, { players })} className={`${fieldClass} font-mono tabular-nums`} />
                        <TextInput aria-label="Amount in USD" type="number" min={0} step={50} value={row.amountUsd} onChange={(amountUsd) => updatePrizeRow(index, { amountUsd })} placeholder="0" className={`${fieldClass} font-mono tabular-nums`} />
                        <TextInput aria-label="Share percent" type="number" min={0} max={100} value={row.sharePercent} onChange={(sharePercent) => updatePrizeRow(index, { sharePercent })} placeholder="Optional" className={`${fieldClass} font-mono tabular-nums`} />
                        <button
                          type="button"
                          aria-label="Remove prize row"
                          onClick={() => patch({ prizeDistribution: draft.prizeDistribution.filter((_, i) => i !== index) })}
                          className={iconButtonClass}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            prizeDistribution: [
                              ...draft.prizeDistribution,
                              { placement: "", players: "1", amountUsd: "", sharePercent: "" },
                            ],
                          })
                        }
                        className={addRowButtonClass}
                      >
                        <Plus size={14} aria-hidden="true" /> Add placement
                      </button>
                      <span className="font-mono text-xs tabular-nums text-pewter">
                        Allocated US${prizeTotal.toLocaleString("en-US")} of US${num(draft.prizePoolUsd).toLocaleString("en-US")}
                      </span>
                    </div>
                  </div>
                </Section>

                <Section title="Map pool">
                  <div className="space-y-2">
                    {draft.mapPool.map((item, index) => (
                      <div key={index} className="grid grid-cols-[1fr_120px_1fr_40px] gap-2">
                        <TextInput aria-label="Map name" value={item.name} onChange={(name) => updateMap(index, { name })} placeholder="Arabia" />
                        <TextInput aria-label="Map mode" value={item.mode ?? ""} onChange={(mode) => updateMap(index, { mode: mode || undefined })} placeholder="1v1" />
                        <TextInput aria-label="Map note" value={item.note ?? ""} onChange={(note) => updateMap(index, { note: note || undefined })} placeholder="Note" />
                        <button
                          type="button"
                          aria-label="Remove map"
                          onClick={() => patch({ mapPool: draft.mapPool.filter((_, i) => i !== index) })}
                          className={iconButtonClass}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => patch({ mapPool: [...draft.mapPool, { name: "", mode: "1v1", custom: false }] })}
                      className={addRowButtonClass}
                    >
                      <Plus size={14} aria-hidden="true" /> Add map
                    </button>
                  </div>
                </Section>

                <Section title="Special rules">
                  <Field label="Rules" hint="One rule per line.">
                    <TextArea rows={4} value={draft.rulesText} onChange={(rulesText) => patch({ rulesText })} placeholder="Hidden cup Civ Draft · No repeat civilisations" />
                  </Field>
                </Section>

                <Section title="Links">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {LINK_FIELDS.map(({ key, label, placeholder }) => (
                      <Field key={key} label={label}>
                        <TextInput
                          type={key === "matcherinoId" ? "text" : "url"}
                          value={draft.links[key] ?? ""}
                          onChange={(value) => patch({ links: { ...draft.links, [key]: value } })}
                          placeholder={placeholder}
                        />
                      </Field>
                    ))}
                  </div>
                </Section>
              </>
            )}

            {activeTab === "participants" && (
              <ParticipantsTab
                participants={draft.participants}
                onChange={(participants) => patch({ participants })}
              />
            )}

            {activeTab === "bracket" && (
              <BracketEditor
                rounds={draft.bracket}
                participants={draft.participants}
                onChange={(bracket) => patch({ bracket })}
              />
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <TierPanel evaluation={evaluation} />
            <VisibilityPanel visibility={visibility} />

            <section className="rounded-card border border-line bg-surface p-4">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitState.status === "loading"}
                className={`w-full ${submitButtonClass}`}
              >
                {submitLabel}
              </button>
              <button
                type="button"
                onClick={downloadJson}
                className="mt-2 w-full rounded-lg border border-line px-4 py-2 text-sm text-pewter transition-colors hover:border-ice hover:text-chalk"
              >
                Download JSON
              </button>

              {submitState.status === "error" && (
                <p role="alert" className="mt-3 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-xs text-crimson">
                  {submitState.message}
                </p>
              )}
              {submitState.status === "success" && (
                <div role="status" className="mt-3 rounded-md border border-emerald/50 bg-emerald/10 p-3 text-xs text-emerald">
                  <p>{submitState.message}</p>
                  <Link href={`/tournaments/${submitState.slug}`} className="mt-1 inline-block font-semibold hover:underline">
                    View tournament →
                  </Link>
                </div>
              )}
            </section>
          </aside>
        </div>

        <div className="sticky bottom-0 z-30 -mx-4 border-t border-line bg-ground/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitState.status === "loading"}
            className={`w-full ${submitButtonClass}`}
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
