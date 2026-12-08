import { cache, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ChevronRight,
  ExternalLink,
  Flag,
  MapPin,
  Users,
} from "lucide-react";
import { GamePill } from "@/components/ui/game-pill";
import { TierBadge } from "@/components/ui/tier-badge";
import {
  getPlayerBySlug,
  getPlayerTournamentHistory,
} from "@/db/players-repository";
import type { PlayerTournamentAppearance } from "@/db/players-repository";
import { GAMES } from "@/lib/games";
import type {
  BracketMatch,
  GameSlug,
  PlayerLinks,
  PlayerRecord,
  TournamentStatus,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const SITE_URL = "https://openbrackets.org";
const DESCRIPTION_MAX_LENGTH = 220;
const MONOGRAM_SIZE = 96;

const loadPlayer = cache(async (slug: string) => getPlayerBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const player = await loadPlayer(slug);
  if (!player) {
    return { title: "Player not found" };
  }
  const game = GAMES[player.game];
  const summary = `${player.name}${player.fullName ? ` (${player.fullName})` : ""} — ${game.name} player from ${player.countryName}${player.team ? ` for ${player.team}` : ""}. ${player.bio}`;
  const description =
    summary.length <= DESCRIPTION_MAX_LENGTH
      ? summary
      : `${summary.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;

  return {
    title: `${player.name} (${game.shortName})`,
    description,
    alternates: { canonical: `/players/${player.slug}` },
    openGraph: {
      title: `${player.name} (${game.shortName}) · OpenBracket`,
      description,
      type: "profile",
      url: `/players/${player.slug}`,
    },
  };
}

const STATUS_META: Record<
  TournamentStatus,
  { label: string; className: string; live?: boolean }
> = {
  live: {
    label: "LIVE",
    live: true,
    className: "border-crimson/40 bg-crimson/15 text-[#ff7a80]",
  },
  upcoming: { label: "Upcoming", className: "border-ice/40 bg-ice/10 text-ice" },
  completed: {
    label: "Completed",
    className: "border-emerald/40 bg-emerald/10 text-emerald",
  },
  cancelled: { label: "Cancelled", className: "border-line bg-elevated text-meta" },
};

const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};

const MATCH_STATUS_RANK: Record<BracketMatch["status"], number> = {
  live: 0,
  pending: 1,
  completed: 2,
};

const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
});
const MATCH_DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const TWITCH_CHANNEL =
  /^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([a-z0-9_]{3,25})/i;
const TWITCH_HANDLE = /^[a-z0-9_]{3,25}$/i;
const YOUTUBE_HANDLE = /^@[\w.-]{2,100}$/;
const X_HANDLE = /^@?([a-z0-9_]{1,15})$/i;

function initialsOf(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9]/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) {
    return "?";
  }
  if (words.length === 1) {
    return (words[0] ?? "").slice(0, 2).toUpperCase();
  }
  return `${(words[0] ?? "")[0]}${(words[1] ?? "")[0]}`.toUpperCase();
}

function formatUsd(amount: number): string {
  return `US$${amount.toLocaleString("en-US")}`;
}

function formatDateRange(start: string, end: string): string {
  if (start === end) {
    return `${MONTH_DAY.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))}, ${end.slice(0, 4)}`;
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear
    ? `${MONTH_DAY.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))} – ${MONTH_DAY.format(new Date(`${end.slice(0, 10)}T00:00:00Z`))}, ${end.slice(0, 4)}`
    : `${DAY_MONTH_YEAR.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))} – ${DAY_MONTH_YEAR.format(new Date(`${end.slice(0, 10)}T00:00:00Z`))}`;
}

function matchDateLabel(when: string | undefined, fallback: string): string {
  if (when) {
    const date = new Date(when);
    if (!Number.isNaN(date.getTime())) {
      return `${MATCH_DATE_TIME.format(date)} UTC`;
    }
  }
  const date = new Date(`${fallback.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? fallback : DAY_MONTH_YEAR.format(date);
}

function roundLabel(roundId: string): string {
  return roundId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

function safeHttpUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
    );
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    if (/liquipedia/i.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

interface ProfileLink {
  badge: string;
  label: string;
  url: string;
}

function buildProfileLinks(game: GameSlug, links: PlayerLinks): ProfileLink[] {
  const result: ProfileLink[] = [];
  const add = (badge: string, label: string, url: string | null) => {
    if (url) result.push({ badge, label, url });
  };

  const twitch = links.twitch?.trim() ?? "";
  const twitchChannel =
    twitch.match(TWITCH_CHANNEL)?.[1] ??
    (TWITCH_HANDLE.test(twitch) ? twitch : null);
  add(
    "TWITCH",
    twitchChannel ?? "Twitch",
    twitchChannel ? `https://twitch.tv/${twitchChannel}` : safeHttpUrl(twitch)
  );

  const youtube = links.youtube?.trim() ?? "";
  if (YOUTUBE_HANDLE.test(youtube)) {
    add("YOUTUBE", youtube, `https://youtube.com/${youtube}`);
  } else {
    const url = safeHttpUrl(youtube);
    add("YOUTUBE", url ? hostOf(url) : "YouTube", url);
  }

  const website = safeHttpUrl(links.website);
  add("WEB", website ? hostOf(website) : "Website", website);

  const x = links.x?.trim() ?? "";
  const xHandle = x.match(X_HANDLE)?.[1];
  if (xHandle) {
    add("X", `@${xHandle}`, `https://x.com/${xHandle}`);
  } else {
    const url = safeHttpUrl(x);
    add("X", url ? hostOf(url) : "X", url);
  }

  const ownStats = safeHttpUrl(links.statsUrl);
  if (ownStats) {
    add("STATS", links.statsLabel?.trim() || hostOf(ownStats), ownStats);
  } else {
    const fallback = GAMES[game].statsProviders[0];
    const url = fallback ? safeHttpUrl(fallback.url) : null;
    if (fallback && url) add("STATS", fallback.label, url);
  }

  return result;
}

function isPlayerLabel(label: string, player: PlayerRecord): boolean {
  const value = label.trim().toLowerCase();
  const names = [player.name, player.fullName ?? ""].map((name) =>
    name.trim().toLowerCase()
  );
  return (
    names.includes(value) ||
    names.some((name) => name !== "" && value.includes(name))
  );
}

type Outcome = "win" | "loss" | null;

function resolveOutcome(match: BracketMatch, playerIsB: boolean): Outcome {
  if (match.status !== "completed") return null;
  const mine = playerIsB ? match.entrantB : match.entrantA;
  const theirs = playerIsB ? match.entrantA : match.entrantB;
  if (mine.winner === true) return "win";
  if (theirs.winner === true) return "loss";
  if (mine.score === null || mine.score === undefined) return null;
  if (theirs.score === null || theirs.score === undefined) return null;
  if (mine.score === theirs.score) return null;
  return mine.score > theirs.score ? "win" : "loss";
}

interface ProfileMatch {
  id: string;
  status: BracketMatch["status"];
  round: string;
  opponent: string;
  bestOf: number;
  playerScore: number | null;
  opponentScore: number | null;
  outcome: Outcome;
  dateLabel: string;
  sortKey: string;
}

function toProfileMatches(
  appearance: PlayerTournamentAppearance,
  player: PlayerRecord
): ProfileMatch[] {
  const startDate = appearance.tournament.startDate;
  return appearance.matches
    .filter((match) => match.status !== "pending" || Boolean(match.scheduledAt))
    .map((match) => {
      const playerIsB =
        !isPlayerLabel(match.entrantA.label, player) &&
        isPlayerLabel(match.entrantB.label, player);
      const mine = playerIsB ? match.entrantB : match.entrantA;
      const theirs = playerIsB ? match.entrantA : match.entrantB;
      return {
        id: `${appearance.tournament.slug}:${match.id}`,
        status: match.status,
        round: roundLabel(match.roundId),
        opponent: theirs.label,
        bestOf: match.bestOf,
        playerScore: mine.score ?? null,
        opponentScore: theirs.score ?? null,
        outcome: resolveOutcome(match, playerIsB),
        dateLabel: matchDateLabel(match.scheduledAt, startDate),
        sortKey: match.scheduledAt ?? startDate,
      };
    })
    .sort((a, b) => {
      const rank = MATCH_STATUS_RANK[a.status] - MATCH_STATUS_RANK[b.status];
      if (rank !== 0) return rank;
      const delta = a.sortKey.localeCompare(b.sortKey);
      return a.status === "completed" ? -delta : delta;
    });
}

function compareAppearances(
  a: PlayerTournamentAppearance,
  b: PlayerTournamentAppearance
): number {
  const rank =
    STATUS_RANK[a.tournament.status] - STATUS_RANK[b.tournament.status];
  if (rank !== 0) return rank;
  const delta = a.tournament.startDate.localeCompare(b.tournament.startDate);
  return a.tournament.status === "upcoming" ? delta : -delta;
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

function MatchStatusChip({ status }: { status: BracketMatch["status"] }) {
  const meta =
    status === "live"
      ? { label: "Live", className: "text-crimson" }
      : status === "completed"
        ? { label: "Final", className: "text-meta" }
        : { label: "Scheduled", className: "text-ice" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-wider uppercase ${meta.className}`}
    >
      {status === "live" && (
        <span
          className="size-1.5 animate-pulse rounded-full bg-crimson"
          aria-hidden="true"
        />
      )}
      {meta.label}
    </span>
  );
}

function MetaItem({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2.5">
      <dt className="col-span-2 flex items-start gap-2.5 text-xs font-semibold tracking-wider text-meta uppercase">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-meta" aria-hidden="true" />
        <span>{label}</span>
      </dt>
      <dd className="col-start-2 mt-0.5 min-w-0 text-sm font-medium text-chalk">
        {children}
      </dd>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="px-5 py-4">
      <p className="font-mono text-xs tracking-wider text-meta uppercase">
        {label}
      </p>
      <p className="mt-1 font-mono text-xl font-semibold text-chalk tabular-nums sm:text-2xl">
        {value}
      </p>
    </div>
  );
}

const HERO_LINK_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs text-chalk transition-colors hover:border-pewter/60 hover:bg-line";

function HeroLink({
  href,
  badge,
  label,
  external,
  download,
}: {
  href: string;
  badge: string;
  label: string;
  external?: boolean;
  download?: boolean;
}) {
  const content = (
    <>
      <span className="rounded-sm border border-amber/50 bg-amber/15 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wider text-amber">
        {badge}
      </span>
      <span className="font-medium">{label}</span>
      {external && (
        <ExternalLink className="h-3 w-3 text-meta" aria-hidden="true" />
      )}
    </>
  );
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={HERO_LINK_CLASS}
      >
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={HERO_LINK_CLASS} download={download}>
      {content}
    </Link>
  );
}

function MatchTable({
  title,
  matches,
}: {
  title: string;
  matches: ProfileMatch[];
}) {
  return (
    <div className="overflow-x-auto border-t border-line">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{title} match schedule</caption>
        <thead className="font-mono text-[11px] tracking-wider text-meta uppercase">
          <tr>
            <th scope="col" className="px-5 py-2.5 font-medium">
              Status
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Round
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Opponent
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Format
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">
              Score
            </th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium">
              Date
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {matches.map((match) => (
            <tr
              key={match.id}
              className="transition-colors hover:bg-elevated/60"
            >
              <td className="px-5 py-2.5">
                <MatchStatusChip status={match.status} />
              </td>
              <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-pewter">
                {match.round}
              </td>
              <td className="max-w-[16rem] px-3 py-2.5">
                <span className="text-meta">vs </span>
                <span className="truncate font-medium text-chalk">
                  {match.opponent}
                </span>
              </td>
              <td className="px-3 py-2.5 font-mono text-xs whitespace-nowrap text-pewter">
                Bo{match.bestOf}
              </td>
              <td
                className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                  match.outcome === "win"
                    ? "text-emerald"
                    : match.outcome === "loss"
                      ? "text-crimson"
                      : "text-chalk"
                }`}
              >
                {match.status === "pending"
                  ? "—"
                  : `${match.playerScore ?? 0} – ${match.opponentScore ?? 0}`}
              </td>
              <td className="px-5 py-2.5 text-right font-mono text-xs whitespace-nowrap text-meta">
                {match.dateLabel}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AppearanceCard({
  appearance,
  matches,
}: {
  appearance: PlayerTournamentAppearance;
  matches: ProfileMatch[];
}) {
  const { tournament } = appearance;
  return (
    <li className="rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={tournament.status} />
            <TierBadge tier={tournament.computedTier} compact />
            {appearance.seed && (
              <span className="rounded-md border border-line px-2 py-0.5 font-mono text-[11px] tracking-wider text-pewter uppercase">
                Seed {appearance.seed}
              </span>
            )}
            {!appearance.confirmed && (
              <span className="font-mono text-[11px] tracking-wider text-meta uppercase">
                Entry unconfirmed
              </span>
            )}
          </div>
          <h3 className="mt-2 font-display text-lg leading-snug font-semibold text-chalk">
            <Link
              href={`/tournaments/${tournament.slug}`}
              className="transition-colors hover:text-amber"
            >
              {tournament.name}
            </Link>
          </h3>
        </div>
        <dl className="flex shrink-0 flex-wrap gap-x-6 gap-y-1 text-sm">
          <div>
            <dt className="text-xs tracking-wider text-meta uppercase">
              Dates
            </dt>
            <dd className="font-mono text-chalk tabular-nums">
              {formatDateRange(tournament.startDate, tournament.endDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs tracking-wider text-meta uppercase">
              Prize pool
            </dt>
            <dd className="font-mono text-chalk tabular-nums">
              {tournament.prizePoolUsd > 0
                ? formatUsd(tournament.prizePoolUsd)
                : "None"}
            </dd>
          </div>
        </dl>
      </div>
      {matches.length > 0 ? (
        <MatchTable title={tournament.name} matches={matches} />
      ) : (
        <p className="border-t border-line px-5 py-3 text-sm text-meta">
          No matches scheduled yet.
        </p>
      )}
    </li>
  );
}

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const player = await loadPlayer(slug);
  if (!player) notFound();

  const game = GAMES[player.game];
  const accent = game.accent;
  const history = (await getPlayerTournamentHistory(player)).sort(
    compareAppearances
  );
  const sections = history.map((appearance) => ({
    appearance,
    matches: toProfileMatches(appearance, player),
  }));
  const allMatches = sections.flatMap((section) => section.matches);
  const wins = allMatches.filter((match) => match.outcome === "win").length;
  const losses = allMatches.filter((match) => match.outcome === "loss").length;
  const completedMatches = allMatches.filter(
    (match) => match.status === "completed"
  ).length;
  const links = buildProfileLinks(player.game, player.links);
  const fullName =
    player.fullName && player.fullName !== player.name ? player.fullName : null;
  const liveCount = history.filter(
    (item) => item.tournament.status === "live"
  ).length;
  const upcomingCount = history.filter(
    (item) => item.tournament.status === "upcoming"
  ).length;
  const completedCount = history.filter(
    (item) => item.tournament.status === "completed"
  ).length;

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Person",
    name: player.fullName || player.name,
    alternateName: player.name,
    url: `${SITE_URL}/players/${player.slug}`,
    description: player.bio,
    image: player.avatarUrl
      ? player.avatarUrl.startsWith("http")
        ? player.avatarUrl
        : `${SITE_URL}${player.avatarUrl}`
      : undefined,
    jobTitle: player.role,
    nationality: { "@type": "Country", name: player.countryName },
    homeLocation: { "@type": "Place", name: player.region },
    affiliation: player.team ? { "@type": "SportsTeam", name: player.team } : undefined,
    knowsAbout: [game.name],
    award: player.achievements,
    sameAs: links.map((link) => link.url),
  });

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
        <Link href="/players" className="transition-colors hover:text-chalk">
          Players
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <Link
          href={`/players?game=${player.game}`}
          className="transition-colors hover:text-chalk"
        >
          {game.shortName}
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <span className="truncate text-pewter">{player.name}</span>
      </nav>

      <header className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(55% 90% at 0% 0%, ${accent}24, transparent 60%)`,
          }}
        />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-8 lg:p-8">
          <div
            className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border-2 bg-elevated p-1"
            style={{ borderColor: accent }}
          >
            {player.avatarUrl &&
            player.avatarUrl.startsWith("/") &&
            !player.avatarUrl.startsWith("//") ? (
              <Image
                src={player.avatarUrl}
                alt={`Portrait of ${player.name}`}
                width={MONOGRAM_SIZE}
                height={MONOGRAM_SIZE}
                className="size-24 rounded-xl object-cover object-[50%_18%]"
              />
            ) : player.avatarUrl && /^https?:\/\//i.test(player.avatarUrl) ? (
              <img
                src={player.avatarUrl}
                alt={`Portrait of ${player.name}`}
                referrerPolicy="no-referrer"
                className="size-24 rounded-xl object-cover object-[50%_18%]"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex size-24 items-center justify-center rounded-xl font-display text-3xl font-bold tracking-tight"
                style={{ backgroundColor: game.accentSoft, color: accent }}
              >
                {initialsOf(player.name)}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <GamePill game={player.game} linked />
              {player.team && (
                <span className="inline-flex items-center rounded-md border border-line bg-elevated px-2 py-0.5 font-mono text-[11px] font-medium tracking-wider text-pewter uppercase">
                  {player.team}
                </span>
              )}
              {player.role && (
                <span className="text-sm text-pewter">{player.role}</span>
              )}
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl lg:text-5xl">
              {player.name}
            </h1>
            {fullName && (
              <p className="mt-1 font-mono text-sm tracking-wide text-pewter">
                {fullName}
              </p>
            )}
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-pewter">
              {player.bio}
            </p>

            <dl className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
              <MetaItem icon={MapPin} label="Country">
                {player.countryName}{" "}
                <span className="font-mono text-pewter">{player.country}</span>
              </MetaItem>
              <MetaItem icon={Flag} label="Region">
                {player.region}
              </MetaItem>
              <MetaItem icon={Users} label="Team">
                {player.team ?? "Free agent"}
              </MetaItem>
            </dl>
          </div>
        </div>

        <div className="relative grid grid-cols-2 border-t border-line bg-ground/50 md:grid-cols-4">
          <div className="border-b border-line md:border-b-0">
            <Stat label="Tournaments" value={history.length} />
          </div>
          <div className="border-b border-l border-line md:border-b-0">
            <Stat
              label="Record"
              value={completedMatches > 0 ? `${wins}–${losses}` : "—"}
            />
          </div>
          <div className="md:border-l md:border-line">
            <Stat label="Achievements" value={player.achievements.length} />
          </div>
          <div className="border-l border-line">
            <Stat
              label="Earnings"
              value={
                player.earningsUsd !== undefined
                  ? formatUsd(player.earningsUsd)
                  : "—"
              }
            />
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 border-t border-line bg-ground/50 px-6 py-4 lg:px-8">
          {links.map((link) => (
            <HeroLink
              key={link.badge}
              href={link.url}
              badge={link.badge}
              label={link.label}
              external
            />
          ))}
          <span
            aria-hidden="true"
            className="mx-1 hidden h-5 w-px bg-line sm:block"
          />
          <HeroLink href={`/api/v1/players/${player.slug}`} badge="JSON" label="Player API" />
          <HeroLink
            href={`/api/v1/players/${player.slug}?format=markdown`}
            badge="MD"
            label="Markdown dossier"
            download
          />
        </div>
      </header>

      <section aria-labelledby="achievements-heading" className="mt-10">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="achievements-heading"
            className="font-display text-xl font-semibold text-chalk"
          >
            Achievements &amp; Highlights
          </h2>
          <p className="font-mono text-xs text-meta tabular-nums">
            {player.achievements.length} recorded
          </p>
        </div>
        {player.achievements.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
            No achievements recorded yet.
          </p>
        ) : (
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {player.achievements.map((achievement, index) => (
              <li
                key={`${index}:${achievement}`}
                className="flex gap-3 rounded-card border border-line bg-surface p-4"
              >
                <span className="font-mono text-sm font-semibold text-amber tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm leading-relaxed text-chalk">
                  {achievement}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="schedule-heading" className="mt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2
            id="schedule-heading"
            className="font-display text-xl font-semibold text-chalk"
          >
            OpenBracket Tournaments &amp; Schedule
          </h2>
          <p className="font-mono text-xs text-meta tabular-nums">
            {liveCount} live · {upcomingCount} upcoming · {completedCount}{" "}
            completed
          </p>
        </div>
        {sections.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
            No OpenBracket tournament entries yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {sections.map((section) => (
              <AppearanceCard
                key={section.appearance.tournament.slug}
                appearance={section.appearance}
                matches={section.matches}
              />
            ))}
          </ul>
        )}
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: structuredData.replace(/</g, "\\u003c"),
        }}
      />
    </div>
  );
}
