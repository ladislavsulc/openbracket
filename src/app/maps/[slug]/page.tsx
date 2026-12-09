import { cache, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Sparkles } from "lucide-react";
import {
  formatDateRange,
  formatUsd,
  STATUS_META,
} from "@/components/players/player-profile-format";
import { GamePill } from "@/components/ui/game-pill";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { TierBadge } from "@/components/ui/tier-badge";
import {
  getMapBySlug,
  listMaps,
  type MapTournamentAppearance,
} from "@/db/maps-repository";
import { GAMES } from "@/lib/games";
import type { TournamentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const DESCRIPTION_MAX_LENGTH = 220;
const RELATED_MAP_LIMIT = 8;

const loadMap = cache(async (slug: string) => getMapBySlug(slug));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const map = await loadMap(slug);
  if (!map) {
    return { title: "Map not found" };
  }
  const game = GAMES[map.game];
  const featured =
    map.tournamentCount === 0
      ? "Tracked on OpenBracket; no tournaments feature it yet."
      : `Featured in ${map.tournamentCount} OpenBracket ${
          map.tournamentCount === 1 ? "tournament" : "tournaments"
        }.`;
  const summary = `${map.name} — ${game.name} ${map.custom ? "custom map" : "map"}. ${featured} ${map.description}`;
  const description =
    summary.length <= DESCRIPTION_MAX_LENGTH
      ? summary
      : `${summary.slice(0, DESCRIPTION_MAX_LENGTH - 1).trimEnd()}…`;

  return {
    title: `${map.name} (${game.shortName})`,
    description,
    alternates: { canonical: `/maps/${map.slug}` },
    openGraph: {
      title: `${map.name} (${game.shortName}) · OpenBracket`,
      description,
      type: "article",
      url: `/maps/${map.slug}`,
    },
  };
}

const CATEGORY_PILL =
  "inline-flex items-center rounded-md border border-line bg-ground px-2.5 py-1 text-xs text-pewter";
const MODE_PILL =
  "inline-flex items-center rounded-md border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] font-medium tracking-wide text-pewter";
const TABLE_HEAD_CLASS =
  "border-b border-line bg-ground/60 px-3 py-2.5 font-mono text-[11px] font-semibold tracking-wider text-meta uppercase whitespace-nowrap sm:px-4";

function CustomBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber/40 bg-amber/10 px-2.5 py-1 text-[11px] font-semibold text-amber">
      <Sparkles className="size-3" aria-hidden="true" />
      Custom
    </span>
  );
}

function StatusBadge({ status }: { status: TournamentStatus }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold tracking-wide whitespace-nowrap ${meta.className}`}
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

function LanBadge({ isLan }: { isLan: boolean }) {
  return isLan ? (
    <span className="rounded-sm border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-amber uppercase">
      LAN
    </span>
  ) : (
    <span className="font-mono text-[11px] tracking-wide text-meta uppercase">
      Online
    </span>
  );
}

function KpiCard({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-2 p-5 ${className}`}>
      <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-meta uppercase">
        {label}
      </p>
      {children}
    </div>
  );
}

function SectionHeading({
  id,
  title,
  summary,
}: {
  id: string;
  title: string;
  summary?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-4">
      <h2 id={id} className="font-display text-xl font-semibold text-chalk">
        {title}
      </h2>
      {summary ? (
        <p className="font-mono text-xs text-meta tabular-nums">{summary}</p>
      ) : null}
    </div>
  );
}

const HERO_LINK_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-line bg-elevated px-3 py-1.5 text-xs text-chalk transition-colors hover:border-pewter/60 hover:bg-line";

function HeroLink({
  href,
  badge,
  label,
  download,
}: {
  href: string;
  badge: string;
  label: string;
  download?: boolean;
}) {
  return (
    <Link href={href} className={HERO_LINK_CLASS} download={download}>
      <span className="rounded-sm border border-amber/50 bg-amber/15 px-1.5 py-px font-mono text-[10px] font-semibold tracking-wider text-amber">
        {badge}
      </span>
      <span className="font-medium">{label}</span>
    </Link>
  );
}

function countBy(tournaments: MapTournamentAppearance[], status: TournamentStatus): number {
  return tournaments.filter((tournament) => tournament.status === status).length;
}

export default async function MapPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const map = await loadMap(slug);
  if (!map) notFound();

  const game = GAMES[map.game];
  const accent = game.accent;
  const related = (await listMaps({ game: map.game }))
    .filter((entry) => entry.slug !== map.slug)
    .slice(0, RELATED_MAP_LIMIT);

  const liveCount = countBy(map.tournaments, "live");
  const upcomingCount = countBy(map.tournaments, "upcoming");
  const completedCount = countBy(map.tournaments, "completed");
  const lanCount = map.tournaments.filter((tournament) => tournament.isLan).length;
  const rankedCount = map.tournaments.filter(
    (tournament) => tournament.status !== "cancelled"
  ).length;
  const sTierShare =
    rankedCount > 0 ? Math.round((map.sTierCount / rankedCount) * 100) : 0;
  const tournamentSummary = `${liveCount} live · ${upcomingCount} upcoming · ${completedCount} completed`;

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
        <Link href="/maps" className="transition-colors hover:text-chalk">
          Maps
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <Link
          href={`/maps?game=${map.game}`}
          className="transition-colors hover:text-chalk"
        >
          {game.shortName}
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <span aria-current="page" className="truncate text-pewter">
          {map.name}
        </span>
      </nav>

      <header className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(55% 90% at 0% 0%, ${accent}24, transparent 60%)`,
          }}
        />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:p-8">
          <MapThumbnail
            slug={map.slug}
            name={map.name}
            game={map.game}
            custom={map.custom}
            variant="hero"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <GamePill game={map.game} linked />
              {map.custom ? <CustomBadge /> : null}
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl lg:text-5xl">
              {map.name}
            </h1>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className={CATEGORY_PILL}>{map.category}</span>
              {map.modes.map((mode) => (
                <span key={mode} className={MODE_PILL}>
                  {mode}
                </span>
              ))}
            </div>

            <p className="mt-4 max-w-3xl text-base leading-relaxed text-pewter">
              {map.description}
            </p>
          </div>
        </div>

        <div className="relative border-t border-line bg-ground/50">
          <div className="grid grid-cols-2 md:grid-cols-4">
            <KpiCard
              label="Tournaments Featured"
              className="border-b border-r border-line md:border-b-0"
            >
              <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-3xl">
                {map.tournamentCount}
              </p>
              <p className="text-xs text-pewter">
                {map.tournamentCount === 0
                  ? "Not yet in a published map pool"
                  : `${lanCount} ${lanCount === 1 ? "LAN" : "LANs"} · ${map.modes.length} ${
                      map.modes.length === 1 ? "mode" : "modes"
                    }`}
              </p>
            </KpiCard>

            <KpiCard
              label="Active Events"
              className="border-b border-line md:border-b-0 md:border-r"
            >
              <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-3xl">
                {map.activeTournamentCount}
              </p>
              <p className="text-xs text-pewter">
                {liveCount} live · {upcomingCount} upcoming
              </p>
            </KpiCard>

            <KpiCard label="S-Tier Events" className="border-r border-line">
              <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-3xl">
                {map.sTierCount}
              </p>
              <p className="text-xs text-pewter">
                {sTierShare}% of {rankedCount} ranked {rankedCount === 1 ? "event" : "events"}
              </p>
            </KpiCard>

            <KpiCard label="Combined Prize Pools">
              <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-amber sm:text-3xl">
                {formatUsd(map.totalPrizePoolUsd)}
              </p>
              <p className="text-xs text-pewter">
                {map.totalPrizePoolUsd > 0
                  ? "Across non-cancelled events"
                  : "No prize pools recorded"}
              </p>
            </KpiCard>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 border-t border-line bg-ground/50 px-6 py-4 lg:px-8">
          <HeroLink href={`/api/v1/maps/${map.slug}`} badge="JSON" label="Map API" />
          <HeroLink
            href={`/api/v1/maps/${map.slug}?format=markdown`}
            badge="MD"
            label="Markdown dossier"
            download
          />
        </div>
      </header>

      {map.notes.length > 0 && (
        <section aria-labelledby="notes-heading" className="mt-10">
          <SectionHeading
            id="notes-heading"
            title="Tournament Notes"
            summary={`${map.notes.length} recorded`}
          />
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {map.notes.map((note, index) => (
              <li
                key={`${index}:${note}`}
                className="flex gap-3 rounded-card border border-line bg-surface p-4"
              >
                <span className="font-mono text-sm font-semibold text-amber tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm leading-relaxed text-chalk">{note}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="tournaments-heading" className="mt-10">
        <SectionHeading
          id="tournaments-heading"
          title="Tournaments Featuring This Map"
          summary={tournamentSummary}
        />
        {map.tournaments.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
            No OpenBracket tournaments currently feature this map.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
              <caption className="sr-only">
                Tournaments featuring {map.name}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className={TABLE_HEAD_CLASS}>
                    Event
                  </th>
                  <th scope="col" className={TABLE_HEAD_CLASS}>
                    Dates
                  </th>
                  <th scope="col" className={TABLE_HEAD_CLASS}>
                    Status
                  </th>
                  <th scope="col" className={TABLE_HEAD_CLASS}>
                    Mode &amp; Notes
                  </th>
                  <th scope="col" className={`${TABLE_HEAD_CLASS} text-right`}>
                    Prize Pool
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {map.tournaments.map((tournament) => (
                  <tr
                    key={tournament.slug}
                    className="transition-colors hover:bg-elevated/55"
                  >
                    <td className="px-3 py-3 align-middle sm:px-4">
                      <Link
                        href={`/tournaments/${tournament.slug}#maps-rules`}
                        className="block max-w-[22rem] truncate font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
                      >
                        {tournament.name}
                      </Link>
                      <span className="mt-1.5 flex flex-wrap items-center gap-2">
                        <TierBadge tier={tournament.tier} compact />
                        <LanBadge isLan={tournament.isLan} />
                      </span>
                    </td>
                    <td className="px-3 py-3 align-middle font-mono text-xs whitespace-nowrap text-pewter sm:px-4">
                      {formatDateRange(tournament.startDate, tournament.endDate)}
                    </td>
                    <td className="px-3 py-3 align-middle sm:px-4">
                      <StatusBadge status={tournament.status} />
                    </td>
                    <td className="max-w-[20rem] px-3 py-3 align-middle sm:px-4">
                      <span className="font-mono text-xs text-pewter">
                        {tournament.mode ?? "—"}
                      </span>
                      {tournament.note && (
                        <p className="mt-1 text-xs leading-relaxed text-meta">
                          {tournament.note}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right align-middle font-mono text-sm tabular-nums sm:px-4">
                      {tournament.prizePoolUsd > 0 ? (
                        <span className="text-chalk">
                          {formatUsd(tournament.prizePoolUsd)}
                        </span>
                      ) : (
                        <span className="text-meta">None</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-10">
          <SectionHeading
            id="related-heading"
            title={`More ${game.shortName} Maps`}
          />
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {related.map((other) => (
              <li key={other.slug}>
                <Link
                  href={`/maps/${other.slug}`}
                  className="flex h-full items-center gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-pewter/60"
                >
                  <MapThumbnail
                    slug={other.slug}
                    name={other.name}
                    game={other.game}
                    custom={other.custom}
                    variant="thumb"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-display text-sm font-semibold text-chalk">
                        {other.name}
                      </span>
                      {other.custom ? <CustomBadge /> : null}
                    </span>
                    <span className="block text-xs text-meta">
                      {other.category} · {other.tournamentCount}{" "}
                      {other.tournamentCount === 1 ? "event" : "events"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href={`/maps?game=${map.game}`}
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-amber hover:underline"
          >
            Browse all {game.name} maps →
          </Link>
        </section>
      )}
    </div>
  );
}
