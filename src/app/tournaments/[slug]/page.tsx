import { cache, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  BookOpen,
  Braces,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode,
  FileText,
  GitFork,
  Globe,
  Layers,
  MapPin,
  MessageSquare,
  Mic,
  Pencil,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Twitch,
  UserCog,
  Users,
  Youtube,
  type LucideIcon,
} from "lucide-react";
import { getTournamentBySlug, listRevisions } from "@/db/repository";
import { GAMES } from "@/lib/games";
import {
  calculateTier,
  QUALIFICATION_MODEL_LABEL,
  TOURNAMENT_FORMAT_LABEL,
} from "@/lib/rules/tier-calculator";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import {
  TIERS,
  type ExternalLinks,
  type Tier,
  type TierEvaluation,
  type TournamentRecord,
  type TournamentStatus,
  type VisibilityEvaluation,
} from "@/lib/types";
import { EmbedCodeDialog } from "@/components/bracket/embed-code-dialog";
import { TournamentDetailTabs } from "@/components/tournament/tournament-detail-tabs";

export const dynamic = "force-dynamic";

const loadTournament = cache(async (slug: string) => getTournamentBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await loadTournament(slug);
  if (!tournament) {
    return { title: "Tournament not found" };
  }
  return {
    title: tournament.name,
    description: tournament.summary,
  };
}

const STATUS_META: Record<
  TournamentStatus,
  { label: string; className: string; live?: boolean }
> = {
  live: {
    label: "LIVE",
    live: true,
    className: "border-crimson/40 bg-crimson/15 text-crimson",
  },
  upcoming: { label: "Upcoming", className: "border-ice/40 bg-ice/10 text-ice" },
  completed: {
    label: "Completed",
    className: "border-emerald/40 bg-emerald/10 text-emerald",
  },
  cancelled: { label: "Cancelled", className: "border-line bg-elevated text-meta" },
};

const TIER_STYLES: Record<Tier, string> = {
  S: "border-amber/50 bg-amber/15 text-amber",
  A: "border-ice/50 bg-ice/15 text-ice",
  B: "border-emerald/50 bg-emerald/15 text-emerald",
  C: "border-pewter/50 bg-pewter/15 text-pewter",
  Community: "border-line bg-elevated text-meta",
};

const PLACEMENT_META: Record<
  VisibilityEvaluation["placement"],
  { label: string; className: string }
> = {
  hero: {
    label: "Homepage spotlight",
    className: "border-amber/50 bg-amber/15 text-amber",
  },
  "upcoming-feed": {
    label: "Upcoming feed",
    className: "border-ice/50 bg-ice/15 text-ice",
  },
  "calendar-only": {
    label: "Calendar only",
    className: "border-line bg-elevated text-pewter",
  },
};

const CRITERION_ICONS: Record<string, LucideIcon> = {
  "prize-pool": Trophy,
  "field-strength": Users,
  "format-openness": Layers,
  "event-scale": TrendingUp,
  "production-trust": ShieldCheck,
};

const CRITERION_COLORS = ["#e5a93b", "#38bdf8", "#2ec27e", "#9aa5b6", "#f3f1ea"];

const QUICK_LINK_CLASS =
  "inline-flex items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-chalk transition-colors hover:border-pewter/60 hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber";

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
});
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

const SVG_ALLOWED_TAGS = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "mask",
  "pattern",
  "title",
  "desc",
  "filter",
  "fegaussianblur",
  "feoffset",
  "feblend",
  "fecolormatrix",
  "fecomposite",
  "fedropshadow",
  "feflood",
  "femerge",
  "femergenode",
  "femorphology",
  "feturbulence",
  "fedisplacementmap",
  "fecomponenttransfer",
  "fefuncr",
  "fefuncg",
  "fefuncb",
  "fefunca",
  "symbol",
  "marker",
]);

const SVG_FORBIDDEN_FRAGMENTS = [
  "javascript:",
  "data:",
  "<script",
  "<style",
  "<foreignobject",
  "<iframe",
  "<object",
  "<embed",
  "<use",
  "<animate",
  "<set",
  "<handler",
  "<math",
  "<form",
  "<image",
  "<base",
  "<link",
  "<meta",
  "expression(",
];

const SVG_TAG_PATTERN = /<\s*\/?\s*([a-zA-Z][\w:-]*)/g;
const SVG_EVENT_ATTRIBUTE = /\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const SVG_EXTERNAL_URL = /url\(\s*(?!#)/i;
const SVG_EXTERNAL_HREF = /(?:xlink:)?href\s*=\s*["']\s*(?!#)/i;

function sanitizeLogoSvg(raw: string | undefined): string | null {
  if (!raw) return null;
  const source = raw.trim();
  if (!/^<svg[\s>]/i.test(source) || !/<\/svg>\s*$/i.test(source)) {
    return null;
  }
  if (/<svg[\s>]/i.test(source.slice(4))) return null;
  const lowered = source.toLowerCase();
  if (
    SVG_FORBIDDEN_FRAGMENTS.some((fragment) => lowered.includes(fragment)) ||
    SVG_EXTERNAL_URL.test(source) ||
    SVG_EXTERNAL_HREF.test(source)
  ) {
    return null;
  }
  for (const tag of source.matchAll(SVG_TAG_PATTERN)) {
    if (!SVG_ALLOWED_TAGS.has(tag[1].toLowerCase())) return null;
  }
  return source.replace(SVG_EVENT_ATTRIBUTE, "");
}

function formatUsd(amount: number): string {
  return `US$${amount.toLocaleString("en-US")}`;
}

function formatDateRange(start: string, end: string): string {
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime())
  ) {
    return start;
  }
  const sameYear =
    startDate.getUTCFullYear() === endDate.getUTCFullYear();
  const sameMonth =
    sameYear && startDate.getUTCMonth() === endDate.getUTCMonth();
  if (sameMonth) {
    return `${startDate.getUTCDate()}–${endDate.getUTCDate()} ${MONTH_YEAR.format(endDate)}`;
  }
  if (sameYear) {
    return `${DAY_MONTH.format(startDate)} – ${DAY_MONTH_YEAR.format(endDate)}`;
  }
  return `${DAY_MONTH_YEAR.format(startDate)} – ${DAY_MONTH_YEAR.format(endDate)}`;
}

function StatusBadge({ status }: { status: TournamentStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold tracking-wide ${meta.className}`}
    >
      {meta.live && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-crimson motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-crimson" />
        </span>
      )}
      {meta.label}
    </span>
  );
}

function TierBadge({ tier, score }: { tier: Tier; score: number }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wide ${TIER_STYLES[tier]}`}
    >
      {tier}-Tier · {score}/100
    </span>
  );
}

function GameCrest({ name, accent }: { name: string; accent: string }) {
  return (
    <div
      className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-line bg-elevated"
      style={{
        backgroundImage: `radial-gradient(circle at 30% 25%, ${accent}33, transparent 70%)`,
      }}
    >
      <span
        className="font-display text-lg font-bold tracking-tight"
        style={{ color: accent }}
      >
        {name}
      </span>
    </div>
  );
}

function MetaItem({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-meta" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-xs font-semibold tracking-wider text-meta uppercase">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm font-medium text-chalk">{children}</dd>
      </div>
    </div>
  );
}

function QuickLink({
  href,
  icon: Icon,
  external,
  download,
  children,
}: {
  href: string;
  icon: LucideIcon;
  external?: boolean;
  download?: string;
  children: ReactNode;
}) {
  const content = (
    <>
      <Icon className="h-3.5 w-3.5 text-amber" aria-hidden="true" />
      {children}
    </>
  );
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={QUICK_LINK_CLASS}
      >
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={QUICK_LINK_CLASS} download={download}>
      {content}
    </Link>
  );
}

function ExportMenu({ slug }: { slug: string }) {
  const formats = [
    { id: "json", label: "JSON", icon: FileCode },
    { id: "yaml", label: "YAML", icon: Braces },
    { id: "markdown", label: "Markdown", icon: FileText },
  ];
  return (
    <details className="group relative">
      <summary
        className={`list-none cursor-pointer [&::-webkit-details-marker]:hidden ${QUICK_LINK_CLASS}`}
      >
        <Download className="h-3.5 w-3.5 text-amber" aria-hidden="true" />
        Export
        <ChevronDown
          className="h-3.5 w-3.5 text-meta transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="absolute left-0 top-full z-40 mt-1.5 w-44 rounded-lg border border-line bg-elevated p-1 shadow-2xl shadow-black/70">
        {formats.map((format) => (
          <a
            key={format.id}
            href={`/api/v1/tournaments/${slug}/export?format=${format.id}`}
            download
            className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-pewter transition-colors hover:bg-surface hover:text-chalk"
          >
            <format.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {format.label}
          </a>
        ))}
      </div>
    </details>
  );
}

function QuickLinks({
  tournament,
  links,
}: {
  tournament: TournamentRecord;
  links: ExternalLinks;
}) {
  return (
    <div className="relative z-30 flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-line bg-ground/50 px-6 py-4 lg:px-8">
      <QuickLink href={`/studio/${tournament.slug}`} icon={Pencil}>
        Edit in Studio
      </QuickLink>
      <EmbedCodeDialog
        tournamentSlug={tournament.slug}
        tournamentName={tournament.name}
        accentColor={tournament.accentColor ?? GAMES[tournament.game].accent}
      />
      <QuickLink
        href={`/api/v1/tournaments/${tournament.slug}/ical`}
        icon={CalendarPlus}
        download={`${tournament.slug}.ics`}
      >
        Add to Calendar (.ics)
      </QuickLink>
      <ExportMenu slug={tournament.slug} />
      <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line sm:block" />
      {links.website && (
        <QuickLink href={links.website} icon={Globe} external>
          Official Site
        </QuickLink>
      )}
      {links.matcherinoUrl && (
        <QuickLink href={links.matcherinoUrl} icon={Trophy} external>
          Matcherino{links.matcherinoId ? ` #${links.matcherinoId}` : ""}
        </QuickLink>
      )}
      {links.twitch && (
        <QuickLink href={links.twitch} icon={Twitch} external>
          Twitch
        </QuickLink>
      )}
      {links.youtube && (
        <QuickLink href={links.youtube} icon={Youtube} external>
          YouTube
        </QuickLink>
      )}
      {links.discord && (
        <QuickLink href={links.discord} icon={MessageSquare} external>
          Discord
        </QuickLink>
      )}
      {links.liquipediaUrl && (
        <QuickLink href={links.liquipediaUrl} icon={ExternalLink} external>
          Liquipedia
        </QuickLink>
      )}
      {links.rulebookUrl && (
        <QuickLink href={links.rulebookUrl} icon={BookOpen} external>
          Rulebook
        </QuickLink>
      )}
    </div>
  );
}

function TransparencyBar({
  tier,
  visibility,
}: {
  tier: TierEvaluation;
  visibility: VisibilityEvaluation;
}) {
  const placement = PLACEMENT_META[visibility.placement];
  const days = visibility.daysUntilStart;
  const startLabel =
    days > 0
      ? `${days} ${days === 1 ? "day" : "days"}`
      : days === 0
        ? "Today"
        : "Started";
  const transitionDate = visibility.nextTransitionAt
    ? new Date(visibility.nextTransitionAt)
    : null;

  return (
    <details className="group mt-6 rounded-2xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-3 p-5 [&::-webkit-details-marker]:hidden lg:px-8">
        <div className="flex items-center gap-3">
          <TierBadge tier={tier.tier} score={tier.totalScore} />
          <span className="text-sm text-pewter">
            Deterministic, versioned scoring. Nothing is a black box.
          </span>
        </div>
        <div
          className="flex h-2 flex-1 min-w-40 overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={`Tier score ${tier.totalScore} out of ${tier.maxScore}`}
        >
          {tier.criteria.map((criterion, index) => (
            <span
              key={criterion.id}
              className="relative block h-full"
              style={{ width: `${criterion.maxScore}%` }}
            >
              <span
                className="absolute inset-y-0 left-0"
                style={{
                  width: `${(criterion.score / criterion.maxScore) * 100}%`,
                  backgroundColor:
                    CRITERION_COLORS[index % CRITERION_COLORS.length],
                }}
              />
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-meta uppercase">
            Homepage
          </span>
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${placement.className}`}
          >
            {placement.label}
          </span>
        </div>
        <ChevronDown
          className="h-4 w-4 text-meta transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="grid gap-8 border-t border-line p-5 lg:grid-cols-2 lg:p-8">
        <section aria-labelledby="tier-breakdown-heading">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="tier-breakdown-heading"
              className="text-sm font-semibold text-chalk"
            >
              Tier score breakdown
            </h2>
            <span className="font-mono text-xs text-meta tabular-nums">
              Formula v{tier.formulaVersion}
            </span>
          </div>
          <ol className="mt-4 space-y-3">
            {tier.criteria.map((criterion, index) => {
              const Icon = CRITERION_ICONS[criterion.id] ?? ShieldCheck;
              const ratio =
                criterion.maxScore > 0
                  ? criterion.score / criterion.maxScore
                  : 0;
              return (
                <li
                  key={criterion.id}
                  className="rounded-lg border border-line bg-elevated p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm font-medium text-chalk">
                      <Icon
                        className="h-4 w-4"
                        style={{
                          color:
                            CRITERION_COLORS[index % CRITERION_COLORS.length],
                        }}
                        aria-hidden="true"
                      />
                      {criterion.label}
                    </span>
                    <span className="font-mono text-xs text-pewter tabular-nums">
                      {criterion.score}/{criterion.maxScore}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${ratio * 100}%`,
                        backgroundColor:
                          CRITERION_COLORS[index % CRITERION_COLORS.length],
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-pewter">{criterion.detail}</p>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-meta">
            <span className="font-mono">Thresholds:</span>
            {TIERS.map((threshold) => (
              <span
                key={threshold}
                className="rounded border border-line px-1.5 py-0.5 font-mono tabular-nums"
              >
                {threshold} ≥ {tier.thresholds[threshold]}
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs text-meta">
            {tier.rationale}{" "}
            <Link href="/rules" className="text-amber hover:underline">
              Read the full rules
            </Link>
          </p>
        </section>

        <section aria-labelledby="visibility-heading">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="visibility-heading"
              className="text-sm font-semibold text-chalk"
            >
              Homepage visibility
            </h2>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${placement.className}`}
            >
              {placement.label}
            </span>
          </div>
          <dl className="mt-4 divide-y divide-line rounded-lg border border-line bg-elevated text-sm">
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-pewter">Visible on homepage</dt>
              <dd
                className={
                  visibility.visibleOnHomepage
                    ? "font-medium text-emerald"
                    : "font-medium text-meta"
                }
              >
                {visibility.visibleOnHomepage ? "Yes" : "No"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-pewter">Starts in</dt>
              <dd className="font-mono text-chalk tabular-nums">
                {startLabel}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-pewter">{tier.tier}-Tier lead window</dt>
              <dd className="font-mono text-chalk tabular-nums">
                {visibility.windowDaysForTier} days
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-pewter">Next transition</dt>
              <dd className="font-mono text-chalk tabular-nums">
                {transitionDate && !Number.isNaN(transitionDate.getTime())
                  ? DAY_MONTH_YEAR.format(transitionDate)
                  : "—"}
              </dd>
            </div>
          </dl>
          <p className="mt-3 rounded-lg border border-line bg-elevated p-3 text-sm text-pewter">
            {visibility.reason}
          </p>
          <p className="mt-2 text-xs text-meta">
            Rule reference:{" "}
            <Link href={visibility.ruleRef} className="text-amber hover:underline">
              {visibility.ruleRef}
            </Link>
          </p>
        </section>
      </div>
    </details>
  );
}

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tournament = await loadTournament(slug);
  if (!tournament) notFound();

  const revisions = await listRevisions(slug);
  const tier = calculateTier(tournament);
  const visibility = evaluateHomepageVisibility({
    game: tournament.game,
    tier: tier.tier,
    startDate: tournament.startDate,
    endDate: tournament.endDate,
    status: tournament.status,
  });

  const game = GAMES[tournament.game];
  const accent = tournament.accentColor ?? game.accent;
  const logoSvg = sanitizeLogoSvg(tournament.logoSvg);
  const crowdfundingGoal = tournament.crowdfundingGoalUsd ?? 0;
  const crowdfundingPercent =
    tournament.crowdfundingEnabled && crowdfundingGoal > 0
      ? Math.min(100, Math.round((tournament.prizePoolUsd / crowdfundingGoal) * 100))
      : 0;
  const paidPlaces = tournament.prizeDistribution.reduce(
    (total, row) => total + row.players,
    0
  );

  return (
    <div className="mx-auto w-full max-w-[1380px] px-4 py-8 sm:px-6 lg:px-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex items-center gap-1.5 text-xs text-meta"
      >
        <Link href="/" className="transition-colors hover:text-chalk">
          Explore
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <Link
          href={`/?game=${tournament.game}`}
          className="transition-colors hover:text-chalk"
        >
          {game.shortName}
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <span className="truncate text-pewter">
          {tournament.shortName ?? tournament.name}
        </span>
      </nav>

      <header className="relative z-20 rounded-2xl border border-line bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
          style={{
            backgroundImage: `radial-gradient(55% 90% at 0% 0%, ${accent}24, transparent 60%)`,
          }}
        />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-8 lg:p-8">
          <div>
            {tournament.logoUrl &&
            (tournament.logoUrl.startsWith("https://") ||
              tournament.logoUrl.startsWith("http://") ||
              tournament.logoUrl.startsWith("/") ||
              /^data:image\/(?:png|jpeg|webp);base64,/i.test(tournament.logoUrl)) ? (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-elevated p-2">
                <img
                  src={tournament.logoUrl}
                  alt={`${tournament.name} logo`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
            ) : logoSvg ? (
              <div
                className="h-20 w-20 shrink-0 rounded-2xl border border-line bg-elevated p-2 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: logoSvg }}
              />
            ) : (
              <GameCrest name={game.shortName} accent={accent} />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1"
                style={{ backgroundColor: game.accentSoft }}
              >
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ backgroundColor: game.accent }}
                />
                <span className="font-mono text-xs font-medium tracking-wide text-pewter">
                  {game.name}
                  {tournament.gameVersion && (
                    <span className="text-meta"> · {tournament.gameVersion}</span>
                  )}
                </span>
              </span>
              <StatusBadge status={tournament.status} />
              <TierBadge tier={tier.tier} score={tier.totalScore} />
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl">
              {tournament.name}
            </h1>
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-pewter">
              {tournament.summary}
            </p>

            <dl className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
              <MetaItem icon={CalendarDays} label="Dates">
                {formatDateRange(tournament.startDate, tournament.endDate)}
              </MetaItem>
              <MetaItem icon={MapPin} label="Location">
                {tournament.location}
                {tournament.isLan && (
                  <span className="ml-2 rounded border border-amber/40 bg-amber/10 px-1.5 py-px font-mono text-[10px] font-semibold text-amber">
                    LAN
                  </span>
                )}
              </MetaItem>
              <MetaItem icon={GitFork} label="Format">
                {TOURNAMENT_FORMAT_LABEL[tournament.format]}
                <span className="text-meta"> · </span>
                {QUALIFICATION_MODEL_LABEL[tournament.qualificationModel]}
              </MetaItem>
              <MetaItem icon={Users} label="Field">
                {tournament.participantCount} participants
                {tournament.topRankedCount > 0 && (
                  <span className="text-meta">
                    {" "}
                    · {tournament.topRankedCount} top-ranked
                  </span>
                )}
              </MetaItem>
              <MetaItem icon={Mic} label="Casters">
                {tournament.casters.length > 0
                  ? tournament.casters.join(", ")
                  : "To be announced"}
              </MetaItem>
              <MetaItem icon={UserCog} label="Admins">
                {tournament.admins.length > 0
                  ? tournament.admins.join(", ")
                  : "—"}
              </MetaItem>
            </dl>

            <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
              <div className="rounded-xl border border-line bg-elevated p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold tracking-wider text-meta uppercase">
                    Prize pool
                  </span>
                  {tournament.links.matcherinoUrl && (
                    <a
                      href={tournament.links.matcherinoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-amber hover:underline"
                    >
                      Matcherino
                      {tournament.links.matcherinoId
                        ? ` #${tournament.links.matcherinoId}`
                        : ""}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <p className="mt-1 font-mono text-2xl font-bold text-chalk tabular-nums">
                  {formatUsd(tournament.prizePoolUsd)}
                </p>
                <p className="text-xs text-meta">
                  {paidPlaces > 0
                    ? `${paidPlaces} paid places`
                    : "Distribution not published"}
                  {tournament.crowdfundingEnabled &&
                    ` · Community crowdfunding enabled`}
                </p>
                {tournament.crowdfundingEnabled && crowdfundingGoal > 0 && (
                  <div className="mt-3">
                    <div
                      className="h-2 overflow-hidden rounded-full bg-line"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={crowdfundingPercent}
                      aria-label="Crowdfunding progress"
                    >
                      <div
                        className="h-full rounded-full bg-amber"
                        style={{ width: `${crowdfundingPercent}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-pewter">
                      <span className="font-mono tabular-nums">
                        {crowdfundingPercent}% of {formatUsd(crowdfundingGoal)}{" "}
                        goal
                      </span>
                      {tournament.links.matcherinoUrl && (
                        <a
                          href={tournament.links.matcherinoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-amber hover:underline"
                        >
                          Support on Matcherino
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-line bg-elevated p-4">
                <ShieldCheck
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    tournament.verifiedOrganizer
                      ? "text-emerald"
                      : "text-meta"
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold tracking-wider text-meta uppercase">
                    Organizer
                  </p>
                  <p className="mt-1 text-sm font-semibold text-chalk">
                    {tournament.organizers.join(" · ")}
                  </p>
                  {tournament.verifiedOrganizer ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      Verified organizer
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-meta">
                      Community organizer · not yet verified
                    </p>
                  )}
                  <p className="mt-2 text-xs text-meta">
                    Last updated{" "}
                    <span className="font-mono tabular-nums">
                      {DAY_MONTH_YEAR.format(new Date(tournament.updatedAt))}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <QuickLinks tournament={tournament} links={tournament.links} />
      </header>

      <TransparencyBar tier={tier} visibility={visibility} />

      <div className="mt-6">
        <TournamentDetailTabs tournament={tournament} revisions={revisions} />
      </div>
    </div>
  );
}
