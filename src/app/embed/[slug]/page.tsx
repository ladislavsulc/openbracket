import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ExternalLink, MapPin, Radio } from "lucide-react";
import { getTournamentBySlug } from "@/db/repository";
import { GAMES } from "@/lib/games";
import { calculateTier } from "@/lib/rules/tier-calculator";
import type { Tier } from "@/lib/types";
import { BracketTree } from "@/components/bracket/bracket-tree";

export const dynamic = "force-dynamic";

type EmbedTheme = "dark" | "light";

const PALETTES: Record<
  EmbedTheme,
  { page: string; panel: string; border: string; muted: string; meta: string }
> = {
  dark: {
    page: "bg-[#0b0e13] text-[#f3f1ea]",
    panel: "bg-[#121720]",
    border: "border-[#263042]",
    muted: "text-[#9aa5b6]",
    meta: "text-[#6e7b8f]",
  },
  light: {
    page: "bg-[#f4f1ea] text-[#15181e]",
    panel: "bg-[#fffdf8]",
    border: "border-[#d9d3c6]",
    muted: "text-[#5a6373]",
    meta: "text-[#8a93a3]",
  },
};

const TIER_COLORS: Record<EmbedTheme, Record<Tier, string>> = {
  dark: {
    S: "border-[#e5a93b]/50 bg-[#e5a93b]/15 text-[#e5a93b]",
    A: "border-[#38bdf8]/50 bg-[#38bdf8]/15 text-[#38bdf8]",
    B: "border-[#2ec27e]/50 bg-[#2ec27e]/15 text-[#2ec27e]",
    C: "border-[#9aa5b6]/50 bg-[#9aa5b6]/15 text-[#9aa5b6]",
    Community: "border-[#263042] bg-[#1a212e] text-[#9aa5b6]",
  },
  light: {
    S: "border-[#9a6b10]/40 bg-[#e5a93b]/15 text-[#7a5408]",
    A: "border-[#0369a1]/40 bg-[#38bdf8]/15 text-[#0369a1]",
    B: "border-[#047857]/40 bg-[#2ec27e]/15 text-[#047857]",
    C: "border-[#5a6373]/40 bg-[#5a6373]/10 text-[#4b5463]",
    Community: "border-[#d9d3c6] bg-[#ece7dc] text-[#5a6373]",
  },
};

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDateRange(start: string, end: string): string {
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime())
  ) {
    return start;
  }
  const sameYear = startDate.getUTCFullYear() === endDate.getUTCFullYear();
  if (!sameYear) {
    return `${DAY_MONTH_YEAR.format(startDate)} – ${DAY_MONTH_YEAR.format(endDate)}`;
  }
  return `${DAY_MONTH.format(startDate)} – ${DAY_MONTH_YEAR.format(endDate)}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) return { title: "Bracket not found" };
  return {
    title: `${tournament.name} bracket`,
    description: `${tournament.name} live bracket powered by OpenBracket.`,
  };
}

export default async function EmbedBracketPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ theme?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();

  const theme: EmbedTheme = query.theme === "light" ? "light" : "dark";
  const palette = PALETTES[theme];
  const tier = calculateTier(tournament);
  const game = GAMES[tournament.game];
  const accent = tournament.accentColor ?? game.accent;
  const isLive = tournament.status === "live";
  const streamUrl = tournament.links.twitch ?? tournament.links.youtube;

  return (
    <div className={`min-h-screen ${palette.page}`}>
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-3 sm:p-4">
        <header
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${palette.panel} ${palette.border}`}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <span
              className="inline-flex items-center gap-2 font-mono text-xs font-medium tracking-wide"
              style={{ color: accent }}
            >
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: accent }}
              />
              {game.shortName}
            </span>
            <h1 className="truncate text-sm font-semibold">
              {tournament.name}
            </h1>
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${TIER_COLORS[theme][tier.tier]}`}
            >
              {tier.tier}-Tier · {tier.totalScore}/100
            </span>
            {isLive && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider text-[#e5484d]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#e5484d] motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#e5484d]" />
                </span>
                LIVE
              </span>
            )}
          </div>

          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${palette.muted}`}>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDateRange(tournament.startDate, tournament.endDate)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {tournament.location}
            </span>
            {streamUrl && (
              <a
                href={streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#e5484d] hover:underline"
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                Watch
              </a>
            )}
            <Link
              href={`/tournaments/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${palette.border} hover:bg-[#263042]/10`}
            >
              View on OpenBracket
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <BracketTree
          rounds={tournament.bracket}
          theme={theme}
          accentColor={accent}
          compact
          tournamentSlug={slug}
        />
      </div>
    </div>
  );
}
