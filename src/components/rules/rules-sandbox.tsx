"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  CalendarClock,
  ChevronDown,
  Eye,
  EyeOff,
  Radio,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { GAMES, GAME_LIST } from "@/lib/games";
import {
  VISIBILITY_RULE_REF,
  VISIBILITY_RULES_VERSION,
  evaluateHomepageVisibility,
} from "@/lib/rules/homepage-visibility";
import {
  FIELD_STRENGTH_FULL_TOP_RANKED_COUNT,
  QUALIFICATION_MODEL_LABEL,
  TIER_FORMULA_VERSION,
  TIER_SCORE_THRESHOLDS,
  TOURNAMENT_FORMAT_LABEL,
  calculateTier,
  tierBandLabel,
} from "@/lib/rules/tier-calculator";
import { QUALIFICATION_MODELS, TOURNAMENT_FORMATS, TOURNAMENT_STATUSES } from "@/lib/types";
import type {
  GameSlug,
  QualificationModel,
  Tier,
  TournamentFormat,
  TournamentStatus,
  VisibilityPlacement,
} from "@/lib/types";

export interface SandboxInput {
  game: GameSlug;
  prizePoolUsd: number;
  participantCount: number;
  topRankedCount: number;
  format: TournamentFormat;
  qualificationModel: QualificationModel;
  isLan: boolean;
  verifiedOrganizer: boolean;
  startDate: string;
  endDate: string;
  status: TournamentStatus;
}

export interface SandboxPreset {
  id: string;
  name: string;
  hint: string;
  input: SandboxInput;
}

const DAY_MS = 86_400_000;
const TIER_ORDER: readonly Tier[] = ["Community", "C", "B", "A", "S"];

const PANEL = "rounded-md border border-[#263042] bg-[#121720]";
const EYEBROW = "font-mono text-xs uppercase tracking-[0.18em] text-[#e5a93b]";
const INPUT =
  "w-full rounded-sm border border-[#263042] bg-[#0b0e13] px-3 py-2 text-sm text-[#f3f1ea] transition-colors focus:border-[#38bdf8] focus:outline-none";
const RANGE = "w-full cursor-pointer accent-[#e5a93b]";
const DATE_INPUT =
  "[color-scheme:dark] w-full rounded-sm border border-[#263042] bg-[#0b0e13] px-3 py-2 text-sm text-[#f3f1ea] transition-colors focus:border-[#38bdf8] focus:outline-none";

const TIER_STYLE: Record<Tier, { badge: string; text: string; bar: string }> = {
  S: {
    badge: "border-[#e5a93b]/60 bg-[#e5a93b]/15 text-[#e5a93b]",
    text: "text-[#e5a93b]",
    bar: "bg-[#e5a93b]",
  },
  A: {
    badge: "border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#38bdf8]",
    text: "text-[#38bdf8]",
    bar: "bg-[#38bdf8]",
  },
  B: {
    badge: "border-[#2ec27e]/60 bg-[#2ec27e]/15 text-[#2ec27e]",
    text: "text-[#2ec27e]",
    bar: "bg-[#2ec27e]",
  },
  C: {
    badge: "border-[#9aa5b6]/60 bg-[#9aa5b6]/15 text-[#f3f1ea]",
    text: "text-[#f3f1ea]",
    bar: "bg-[#f3f1ea]",
  },
  Community: {
    badge: "border-[#263042] bg-[#1a212e] text-[#9aa5b6]",
    text: "text-[#9aa5b6]",
    bar: "bg-[#9aa5b6]",
  },
};

const PLACEMENT_META: Record<
  VisibilityPlacement,
  { label: string; icon: LucideIcon; className: string }
> = {
  hero: {
    label: "Hero spotlight",
    icon: Radio,
    className: "border-[#e5a93b]/60 bg-[#e5a93b]/15 text-[#e5a93b]",
  },
  "upcoming-feed": {
    label: "Homepage feed",
    icon: CalendarClock,
    className: "border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#38bdf8]",
  },
  "calendar-only": {
    label: "Calendar only",
    icon: EyeOff,
    className: "border-[#263042] bg-[#1a212e] text-[#9aa5b6]",
  },
};

const formatUsd = (usd: number): string =>
  `US$${Math.round(usd).toLocaleString("en-US")}`;
const formatPoints = (points: number): string => String(points);

function describeDayOffset(days: number): string {
  if (days > 0) return `in ${days} ${days === 1 ? "day" : "days"}`;
  if (days === 0) return "today";
  return `${Math.abs(days)} ${days === -1 ? "day" : "days"} ago`;
}

function calendarDaysUntil(isoDate: string, now: Date): number {
  return Math.ceil((Date.parse(isoDate) - now.getTime()) / DAY_MS);
}

export function RulesSandbox({
  presets,
}: {
  presets: readonly [SandboxPreset, ...SandboxPreset[]];
}) {
  const [input, setInput] = useState<SandboxInput>(presets[0].input);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const game = GAMES[input.game];
  const evaluation = useMemo(() => calculateTier(input), [input]);
  const datesValid = input.startDate.length > 0 && input.endDate.length > 0;
  const visibility = useMemo(
    () =>
      now && datesValid
        ? evaluateHomepageVisibility(
            {
              game: input.game,
              tier: evaluation.tier,
              startDate: input.startDate,
              endDate: input.endDate,
              status: input.status,
            },
            now
          )
        : null,
    [input, now, datesValid, evaluation.tier]
  );

  const tierStyle = TIER_STYLE[evaluation.tier];
  const sliderMax = game.prizeBenchmarksUsd.S * 2;
  const sliderStep = game.prizeBenchmarksUsd.S >= 50_000 ? 500 : 50;

  const update = (patch: Partial<SandboxInput>) =>
    setInput((current) => ({ ...current, ...patch }));

  const setParticipantCount = (participantCount: number) =>
    setInput((current) => ({
      ...current,
      participantCount,
      topRankedCount: Math.min(current.topRankedCount, participantCount),
    }));

  const placementMeta = visibility
    ? PLACEMENT_META[visibility.placement]
    : null;
  const PlacementIcon = placementMeta?.icon ?? Eye;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section
        aria-labelledby="sandbox-controls-heading"
        className={`${PANEL} p-5 sm:p-6`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={EYEBROW}>Inputs</p>
            <h3
              id="sandbox-controls-heading"
              className="mt-1 text-xl font-semibold text-[#f3f1ea]"
            >
              Build an event
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setInput(presets[0].input)}
            className="inline-flex items-center gap-1.5 text-xs text-[#9aa5b6] transition-colors hover:text-[#f3f1ea] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            <RotateCcw aria-hidden="true" size={14} />
            Reset
          </button>
        </div>

        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-[#9aa5b6]">
            Or load a real event
          </p>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => {
              const active = preset.input === input;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setInput(preset.input)}
                  className={`rounded-sm border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
                    active
                      ? "border-[#e5a93b]/60 bg-[#e5a93b]/10 text-[#f3f1ea]"
                      : "border-[#263042] bg-[#0b0e13] text-[#9aa5b6] hover:border-[#38bdf8]/50 hover:text-[#f3f1ea]"
                  }`}
                >
                  <span className="block text-xs font-medium">
                    {preset.name}
                  </span>
                  <span className="block font-mono text-[10px] text-[#9aa5b6]">
                    {preset.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 space-y-6">
          <Field label="Game" htmlFor="sandbox-game" value={game.name}>
            <Select
              id="sandbox-game"
              value={input.game}
              onChange={(value) => update({ game: value as GameSlug })}
              options={GAME_LIST.map((entry) => ({
                value: entry.slug,
                label: entry.name,
              }))}
            />
            <p className="mt-2 font-mono text-xs text-[#9aa5b6]">
              {game.shortName} ladder · C {formatUsd(game.prizeBenchmarksUsd.C)}{" "}
              · B {formatUsd(game.prizeBenchmarksUsd.B)} · A{" "}
              {formatUsd(game.prizeBenchmarksUsd.A)} · S{" "}
              {formatUsd(game.prizeBenchmarksUsd.S)}
            </p>
          </Field>

          <Field
            label="Prize pool"
            htmlFor="sandbox-prize"
            value={formatUsd(input.prizePoolUsd)}
          >
            <div className="flex items-center gap-3">
              <input
                id="sandbox-prize"
                type="range"
                min={0}
                max={sliderMax}
                step={sliderStep}
                value={Math.min(input.prizePoolUsd, sliderMax)}
                onChange={(event) =>
                  update({ prizePoolUsd: Number(event.target.value) })
                }
                aria-valuetext={formatUsd(input.prizePoolUsd)}
                className={RANGE}
              />
              <input
                type="number"
                min={0}
                step={sliderStep}
                value={input.prizePoolUsd}
                onChange={(event) =>
                  update({
                    prizePoolUsd: Math.max(0, Number(event.target.value) || 0),
                  })
                }
                aria-label="Prize pool in US dollars"
                className={`${INPUT} w-32 text-right tabular-nums`}
              />
            </div>
            <div className="relative mt-1 h-6" aria-hidden="true">
              {(["C", "B", "A", "S"] as const).map((benchmark) => (
                <span
                  key={benchmark}
                  className="absolute top-0 flex -translate-x-1/2 flex-col items-center font-mono text-[10px] text-[#9aa5b6]"
                  style={{
                    left: `${(game.prizeBenchmarksUsd[benchmark] / sliderMax) * 100}%`,
                  }}
                >
                  <span className="h-2 w-px bg-[#263042]" />
                  {benchmark}
                </span>
              ))}
            </div>
          </Field>

          <Field
            label="Participants"
            htmlFor="sandbox-participants"
            value={String(input.participantCount)}
          >
            <div className="flex items-center gap-3">
              <input
                id="sandbox-participants"
                type="range"
                min={2}
                max={64}
                value={Math.min(input.participantCount, 64)}
                onChange={(event) =>
                  setParticipantCount(Number(event.target.value))
                }
                aria-valuetext={`${input.participantCount} participants`}
                className={RANGE}
              />
              <input
                type="number"
                min={2}
                max={512}
                value={input.participantCount}
                onChange={(event) =>
                  setParticipantCount(Math.max(2, Number(event.target.value) || 2))
                }
                aria-label="Participants"
                className={`${INPUT} w-24 text-right tabular-nums`}
              />
            </div>
          </Field>

          <Field
            label="Top-32 ranked in the field"
            htmlFor="sandbox-top-ranked"
            value={`${input.topRankedCount} of ${input.participantCount}`}
          >
            <div className="flex items-center gap-3">
              <input
                id="sandbox-top-ranked"
                type="range"
                min={0}
                max={Math.max(1, input.participantCount)}
                value={input.topRankedCount}
                onChange={(event) =>
                  update({ topRankedCount: Number(event.target.value) })
                }
                aria-valuetext={`${input.topRankedCount} top-32 entrants`}
                className={RANGE}
              />
              <input
                type="number"
                min={0}
                max={64}
                value={input.topRankedCount}
                onChange={(event) =>
                  update({
                    topRankedCount: Math.min(
                      input.participantCount,
                      Math.max(0, Number(event.target.value) || 0)
                    ),
                  })
                }
                aria-label="Top-32 ranked entrants"
                className={`${INPUT} w-24 text-right tabular-nums`}
              />
            </div>
            <p className="mt-2 text-xs text-[#9aa5b6]">
              Full 25 points at {FIELD_STRENGTH_FULL_TOP_RANKED_COUNT} confirmed
              top-32 players or teams.
            </p>
          </Field>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Bracket format" htmlFor="sandbox-format">
              <Select
                id="sandbox-format"
                value={input.format}
                onChange={(value) => update({ format: value as TournamentFormat })}
                options={TOURNAMENT_FORMATS.map((format) => ({
                  value: format,
                  label: TOURNAMENT_FORMAT_LABEL[format],
                }))}
              />
            </Field>
            <Field
              label="Qualification model"
              htmlFor="sandbox-qualification"
            >
              <Select
                id="sandbox-qualification"
                value={input.qualificationModel}
                onChange={(value) =>
                  update({ qualificationModel: value as QualificationModel })
                }
                options={QUALIFICATION_MODELS.map((model) => ({
                  value: model,
                  label: QUALIFICATION_MODEL_LABEL[model],
                }))}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle
              label="LAN event"
              hint="+3 production points"
              checked={input.isLan}
              onChange={(isLan) => update({ isLan })}
            />
            <Toggle
              label="Verified organizer"
              hint="+2 trust points"
              checked={input.verifiedOrganizer}
              onChange={(verifiedOrganizer) => update({ verifiedOrganizer })}
            />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Start date" htmlFor="sandbox-start">
              <input
                id="sandbox-start"
                type="date"
                value={input.startDate}
                onChange={(event) => update({ startDate: event.target.value })}
                className={DATE_INPUT}
              />
            </Field>
            <Field label="End date" htmlFor="sandbox-end">
              <input
                id="sandbox-end"
                type="date"
                value={input.endDate}
                onChange={(event) => update({ endDate: event.target.value })}
                className={DATE_INPUT}
              />
            </Field>
          </div>

          <Segmented
            label="Status"
            value={input.status}
            onChange={(status) => update({ status })}
            options={TOURNAMENT_STATUSES.map((status) => ({
              value: status,
              label: status.charAt(0).toUpperCase() + status.slice(1),
            }))}
          />
        </div>
      </section>

      <div className="min-w-0 space-y-6">
        <section
          aria-labelledby="sandbox-score-heading"
          className={`${PANEL} p-5 sm:p-6`}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className={EYEBROW}>Tier score</p>
              <h3
                id="sandbox-score-heading"
                className="mt-1 text-xl font-semibold text-[#f3f1ea]"
              >
                Formula v{TIER_FORMULA_VERSION}
              </h3>
            </div>
            <span
              className={`rounded-sm border px-3 py-1 font-mono text-sm font-semibold tracking-widest uppercase ${tierStyle.badge}`}
            >
              {evaluation.tier}-Tier
            </span>
          </div>

          <div aria-live="polite" className="mt-5 flex items-baseline gap-3">
            <span
              className={`font-mono text-6xl font-semibold leading-none tabular-nums transition-colors duration-300 ${tierStyle.text}`}
            >
              {formatPoints(evaluation.totalScore)}
            </span>
            <span className="font-mono text-sm text-[#9aa5b6]">
              / 100 · band {tierBandLabel(evaluation.tier)}
            </span>
          </div>

          <div className="relative mt-4 h-3 rounded-sm bg-[#1a212e]">
            <div
              className={`h-full rounded-sm transition-[width,background-color] duration-500 ease-out ${tierStyle.bar}`}
              style={{ width: `${evaluation.totalScore}%` }}
            />
            {(["C", "B", "A", "S"] as const).map((tier) => (
              <span
                key={tier}
                aria-hidden="true"
                className="absolute inset-y-0 w-px bg-[#263042]"
                style={{ left: `${TIER_SCORE_THRESHOLDS[tier]}%` }}
              />
            ))}
          </div>
          <div className="relative mt-1 h-4 font-mono text-[10px] text-[#9aa5b6]">
            {TIER_ORDER.map((tier) => (
              <span
                key={tier}
                className={`absolute top-0 ${
                  TIER_SCORE_THRESHOLDS[tier] === 0 ? "" : "-translate-x-1/2"
                }`}
                style={{ left: `${TIER_SCORE_THRESHOLDS[tier]}%` }}
              >
                {tier} {TIER_SCORE_THRESHOLDS[tier]}
              </span>
            ))}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[#9aa5b6]">
            {evaluation.rationale}
          </p>
        </section>

        <section aria-labelledby="sandbox-breakdown-heading" className={PANEL}>
          <div className="px-5 pt-5 sm:px-6">
            <p className={EYEBROW}>Criterion by criterion</p>
            <h3
              id="sandbox-breakdown-heading"
              className="mt-1 text-xl font-semibold text-[#f3f1ea]"
            >
              Where the points come from
            </h3>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="sr-only">
                Tier score breakdown by criterion with the exact formula
              </caption>
              <thead>
                <tr className="border-y border-[#263042] font-mono text-xs tracking-wider uppercase text-[#9aa5b6]">
                  <th scope="col" className="px-5 py-2 font-medium sm:px-6">
                    Criterion
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Points
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Share
                  </th>
                  <th scope="col" className="px-5 py-2 font-medium sm:px-6">
                    Exact formula
                  </th>
                </tr>
              </thead>
              <tbody>
                {evaluation.criteria.map((criterion) => (
                  <tr
                    key={criterion.id}
                    className="border-b border-[#263042] align-top last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="px-5 py-3 font-medium text-[#f3f1ea] sm:px-6"
                    >
                      {criterion.label}
                    </th>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#f3f1ea]">
                      {formatPoints(criterion.score)}
                      <span className="text-[#9aa5b6]"> / {criterion.maxScore}</span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="h-1.5 w-20 rounded-sm bg-[#1a212e] sm:w-24">
                        <div
                          className={`h-full rounded-sm transition-[width] duration-500 ease-out ${tierStyle.bar}`}
                          style={{
                            width: `${(criterion.score / criterion.maxScore) * 100}%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs leading-relaxed text-[#9aa5b6] sm:px-6">
                      {criterion.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#263042]">
                  <th
                    scope="row"
                    className="px-5 py-3 font-medium text-[#f3f1ea] sm:px-6"
                  >
                    Total
                  </th>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#f3f1ea]">
                    {formatPoints(evaluation.totalScore)} / 100
                  </td>
                  <td colSpan={2} className="px-5 py-3 font-mono text-xs text-[#9aa5b6] sm:px-6">
                    {evaluation.tier}-Tier · band {tierBandLabel(evaluation.tier)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="sandbox-visibility-heading"
          className={`${PANEL} p-5 sm:p-6`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={EYEBROW}>Homepage visibility</p>
              <h3
                id="sandbox-visibility-heading"
                className="mt-1 text-xl font-semibold text-[#f3f1ea]"
              >
                Rules v{VISIBILITY_RULES_VERSION}
              </h3>
            </div>
            <a
              href={VISIBILITY_RULE_REF}
              className="font-mono text-xs text-[#38bdf8] hover:underline"
            >
              {VISIBILITY_RULE_REF}
            </a>
          </div>

          {visibility && placementMeta ? (
            <>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <span
                  aria-live="polite"
                  className={`inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 text-sm font-semibold ${placementMeta.className}`}
                >
                  <PlacementIcon aria-hidden="true" size={16} />
                  {placementMeta.label}
                </span>
                <span
                  className={`inline-flex items-center gap-2 text-sm ${
                    visibility.visibleOnHomepage
                      ? "text-[#2ec27e]"
                      : "text-[#9aa5b6]"
                  }`}
                >
                  {visibility.visibleOnHomepage ? (
                    <Eye aria-hidden="true" size={16} />
                  ) : (
                    <EyeOff aria-hidden="true" size={16} />
                  )}
                  {visibility.visibleOnHomepage
                    ? "Visible on the homepage"
                    : "Not on the homepage"}
                </span>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fact
                  label={visibility.daysUntilStart >= 0 ? "Starts" : "Started"}
                  value={describeDayOffset(visibility.daysUntilStart)}
                />
                <Fact
                  label={`${evaluation.tier}-Tier window`}
                  value={`${visibility.windowDaysForTier} days`}
                />
                <Fact
                  label="Next transition"
                  value={visibility.nextTransitionAt ?? "None"}
                />
                <Fact
                  label="Countdown"
                  value={
                    visibility.nextTransitionAt && now
                      ? describeDayOffset(
                          calendarDaysUntil(visibility.nextTransitionAt, now)
                        )
                      : "—"
                  }
                />
              </dl>

              <p className="mt-4 text-sm leading-relaxed text-[#f3f1ea]">
                {visibility.reason}
              </p>
            </>
          ) : (
            <p className="mt-5 text-sm text-[#9aa5b6]">
              {datesValid
                ? "Checking the calendar…"
                : "Pick a start and end date to see the homepage decision."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  value,
  children,
}: {
  label: string;
  htmlFor: string;
  value?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-[#f3f1ea]">
          {label}
        </label>
        {value ? (
          <span className="font-mono text-sm tabular-nums text-[#e5a93b]">
            {value}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Select({
  id,
  value,
  onChange,
  options,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${INPUT} appearance-none pr-10`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        size={16}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#9aa5b6]"
      />
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-sm border border-[#263042] bg-[#0b0e13] px-4 py-3 text-left transition-colors hover:border-[#38bdf8]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
    >
      <span>
        <span className="block text-sm font-medium text-[#f3f1ea]">
          {label}
        </span>
        <span className="block text-xs text-[#9aa5b6]">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#2ec27e]" : "bg-[#263042]"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0 h-4 w-4 rounded-full bg-[#f3f1ea] transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}) {
  const labelId = useId();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let nextIndex = activeIndex;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (activeIndex + 1) % options.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (activeIndex - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const target = options[nextIndex];
    if (target) {
      onChange(target.value);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div>
      <p id={labelId} className="mb-2 text-sm font-medium text-[#f3f1ea]">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={handleKeyDown}
        className="grid grid-cols-4 overflow-hidden rounded-sm border border-[#263042]"
      >
        {options.map((option, index) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(option.value)}
              className={`px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#38bdf8] ${
                active
                  ? "bg-[#38bdf8]/15 text-[#38bdf8]"
                  : "text-[#9aa5b6] hover:bg-[#1a212e] hover:text-[#f3f1ea]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-sm border border-[#263042] bg-[#0b0e13] px-3 py-2">
      <dt className="text-xs text-[#9aa5b6]">{label}</dt>
      <dd className="mt-1 font-mono text-sm tabular-nums text-[#f3f1ea]">
        {value}
      </dd>
    </div>
  );
}
