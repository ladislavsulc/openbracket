import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ExternalLink, MapPin, Radio } from "lucide-react";
import { listPlayers } from "@/db/players-repository";
import { getTournamentBySlug } from "@/db/repository";
import { GAMES } from "@/lib/games";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { enrichTournamentEntrants } from "@/lib/tournament-enrichment";
import type { Tier } from "@/lib/types";
import {
  BracketTree,
  type BracketTheme,
} from "@/components/bracket/bracket-tree";
import { LiveAutoRefresh } from "@/components/bracket/live-auto-refresh";

export const dynamic = "force-dynamic";

type EmbedTheme = BracketTheme;

const OPENBRACKET_ORIGIN = "https://openbrackets.org";
const KOE_GOLD = "#dfc28d";

const THEMES: readonly EmbedTheme[] = ["dark", "light", "koe"];

function resolveTheme(value: string | string[] | undefined): EmbedTheme {
  const candidate = Array.isArray(value) ? value[0] : value;
  return THEMES.find((theme) => theme === candidate) ?? "dark";
}

const PALETTES: Record<
  EmbedTheme,
  { page: string; panel: string; border: string; muted: string; meta: string }
> = {
  dark: {
    page: "bg-[#0b0e13] text-[#f3f1ea]",
    panel: "bg-[#121720]",
    border: "border-[#263042]",
    muted: "text-[#9aa5b6]",
    meta: "text-[#93a3ba]",
  },
  light: {
    page: "bg-[#f4f1ea] text-[#15181e]",
    panel: "bg-[#fffdf8]",
    border: "border-[#d9d3c6]",
    muted: "text-[#5a6373]",
    meta: "text-[#596272]",
  },
  koe: {
    page: "bg-[#0c1720] text-[#f0ede4]",
    panel: "bg-[#122430]",
    border: "border-[#3b4b53]",
    muted: "text-[#aebbc1]",
    meta: "text-[#9fb2bd]",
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
  koe: {
    S: "border-[#c3a56c]/60 bg-[#c3a56c]/15 text-[#dfc28d]",
    A: "border-[#3b4b53] bg-[#172c3a] text-[#f0ede4]",
    B: "border-[#3b4b53] bg-[#122430] text-[#aebbc1]",
    C: "border-[#3b4b53] bg-transparent text-[#aebbc1]",
    Community: "border-[#3b4b53] bg-transparent text-[#7f8f98]",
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
  if (!tournament) {
    return {
      title: "Bracket not found",
      robots: { index: false, follow: true },
    };
  }
  return {
    title: `${tournament.name} bracket`,
    description: `${tournament.name} live bracket powered by OpenBracket.`,
    robots: { index: false, follow: true },
    alternates: { canonical: `/tournaments/${slug}` },
  };
}

export default async function EmbedBracketPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ theme?: string; hideHeader?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const rawTournament = await getTournamentBySlug(slug);
  if (!rawTournament) notFound();

  const players = await listPlayers({ game: rawTournament.game });
  const tournament = enrichTournamentEntrants(rawTournament, players);

  const theme = resolveTheme(query.theme);
  const palette = PALETTES[theme];
  const tier = calculateTier(tournament);
  const game = GAMES[tournament.game];
  const accent = theme === "koe" ? KOE_GOLD : (tournament.accentColor ?? game.accent);
  const accentText = theme === "light" ? "#7a5408" : accent;
  const liveText = theme === "light" ? "text-[#b91c1c]" : "text-[#ff7a80]";
  const hideHeader = query.hideHeader === "1";
  const square = theme === "koe";
  const frame = square ? "rounded-none" : "rounded-xl";
  const isLive = tournament.status === "live";
  const streamUrl = tournament.links.twitch ?? tournament.links.youtube;

  return (
    <div className={`flex min-h-screen flex-col ${palette.page}`}>
      <LiveAutoRefresh active={isLive} />
      <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-3 p-3 sm:p-4">
        {!hideHeader && (
          <header
            className={`flex flex-wrap items-center justify-between gap-3 ${frame} border px-4 py-3 ${palette.panel} ${palette.border}`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                className="inline-flex items-center gap-2 font-mono text-xs font-medium tracking-wide"
                style={{ color: accentText }}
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
                className={`inline-flex items-center ${frame} border px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${TIER_COLORS[theme][tier.tier]}`}
              >
                {tier.tier}-Tier · {tier.totalScore}/100
              </span>
              {isLive && (
                <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tracking-wider ${liveText}`}>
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
                  className={`inline-flex items-center gap-1.5 font-medium ${liveText} hover:underline`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Watch
                </a>
              )}
              <Link
                href={`/tournaments/${slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 ${frame} border px-2.5 py-1.5 font-medium transition-colors ${palette.border} hover:bg-[#263042]/10`}
              >
                View on OpenBracket
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </header>
        )}

        <BracketTree
          rounds={tournament.bracket}
          theme={theme}
          accentColor={accent}
          compact
          tournamentSlug={slug}
        />
      </div>
      {hideHeader && (
        <footer className={`border-t ${palette.border} ${palette.panel}`}>
          <p className={`mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-4 py-2 text-[11px] ${palette.meta}`}>
            <span>Live interactive bracket powered by OpenBracket</span>
            <span aria-hidden="true">·</span>
            <a
              href={`${OPENBRACKET_ORIGIN}/tournaments/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 font-medium ${palette.muted} transition-colors hover:text-[#dfc28d]`}
            >
              View full event &amp; player profiles
              <span aria-hidden="true">→</span>
            </a>
          </p>
        </footer>
      )}
    </div>
  );
}
