import { CalendarPlus, ExternalLink, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TierBadge } from "@/components/ui/tier-badge";
import { VisibilityExplainer } from "@/components/ui/visibility-explainer";
import { listTournaments } from "@/db/repository";
import { GAME_LIST, GAMES, isGameSlug } from "@/lib/games";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { calculateTier } from "@/lib/rules/tier-calculator";
import type { Tier, TournamentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const CONTAINER = "mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8";
const BENCHMARK_TIERS = ["S", "A", "B", "C"] as const;
const WINDOW_TIERS: Tier[] = ["S", "A", "B", "C", "Community"];

const STATUS_LABELS: Record<TournamentStatus, string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};
const STATUS_STYLES: Record<TournamentStatus, string> = {
  live: "border-crimson/50 bg-crimson/15 text-[#ff7a80]",
  upcoming: "border-ice/50 bg-ice/15 text-ice",
  completed: "border-line bg-elevated text-pewter",
  cancelled: "border-line bg-elevated text-meta",
};
const STATUS_RANK: Record<TournamentStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function formatDay(iso: string): string {
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface GameHubPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: GameHubPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!isGameSlug(slug)) {
    return { title: "Game not found" };
  }
  const config = GAMES[slug];
  return {
    title: `${config.name} Tournaments`,
    description: `${config.description} Tier benchmarks, homepage lead-time windows, and every ${config.name} tournament on OpenBracket.`,
    alternates: {
      canonical: `/games/${slug}`,
    },
  };
}

export default async function GameHubPage({ params }: GameHubPageProps) {
  const { slug } = await params;
  if (!isGameSlug(slug)) {
    notFound();
  }

  const config = GAMES[slug];
  const tournaments = await listTournaments({ game: slug });

  const items = tournaments
    .map((tournament) => {
      const tier = calculateTier(tournament);
      const visibility = evaluateHomepageVisibility({
        game: tournament.game,
        tier: tier.tier,
        startDate: tournament.startDate,
        endDate: tournament.endDate,
        status: tournament.status,
      });
      return { tournament, tier, visibility };
    })
    .sort((a, b) => {
      const rank =
        STATUS_RANK[a.tournament.status] - STATUS_RANK[b.tournament.status];
      if (rank !== 0) {
        return rank;
      }
      const delta = a.tournament.startDate.localeCompare(
        b.tournament.startDate
      );
      return a.tournament.status === "upcoming" ? delta : -delta;
    });

  const liveCount = items.filter(
    (item) => item.tournament.status === "live"
  ).length;
  const combinedPrize = items.reduce(
    (sum, item) => sum + item.tournament.prizePoolUsd,
    0
  );
  const icalHref = `/api/v1/calendar.ics?game=${slug}`;

  return (
    <div className="pb-20">
      <header
        className="border-b border-line"
        style={{ backgroundColor: config.accentSoft }}
      >
        <div className={CONTAINER}>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 pt-6 text-xs text-pewter"
          >
            <Link href="/" className="transition-colors hover:text-chalk">
              Explore
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-pewter">Game hubs</span>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="text-chalk">
              {config.shortName}
            </span>
          </nav>

          <div className="grid gap-8 py-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-end lg:py-12">
            <div className="border-l-4 pl-5" style={{ borderColor: config.accent }}>
              <p
                className="font-mono text-xs font-semibold tracking-[0.2em] uppercase"
                style={{ color: config.accent }}
              >
                {config.genre} · Game hub
              </p>
              <h1 className="mt-3 font-display text-4xl leading-tight font-semibold tracking-tight text-chalk sm:text-5xl">
                {config.name}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-pewter">
                {config.description}
              </p>
            </div>

            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-card border border-line bg-line">
              <div className="bg-surface p-4">
                <dt className="font-mono text-xs tracking-wider text-meta uppercase">
                  Events
                </dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-chalk">
                  {items.length}
                </dd>
              </div>
              <div className="bg-surface p-4">
                <dt className="font-mono text-xs tracking-wider text-meta uppercase">
                  Live now
                </dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-chalk">
                  {liveCount > 0 ? (
                    <span className="text-crimson">{liveCount}</span>
                  ) : (
                    0
                  )}
                </dd>
              </div>
              <div className="bg-surface p-4">
                <dt className="font-mono text-xs tracking-wider text-meta uppercase">
                  Prize pool
                </dt>
                <dd className="mt-1 font-mono text-2xl font-semibold tabular-nums text-chalk">
                  {usd.format(combinedPrize)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      <div className={CONTAINER}>
        <section
          aria-labelledby="hub-rules-heading"
          className="mt-10 grid gap-5 lg:grid-cols-2"
        >
          <h2 id="hub-rules-heading" className="sr-only">
            Published rules for {config.name}
          </h2>

          <div className="rounded-card border border-line bg-surface p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold text-chalk">
              Prize pool benchmarks
            </h3>
            <p className="mt-1 text-sm text-pewter">
              Published USD thresholds the tier calculator uses to place a{" "}
              {config.name} event in a prize band.
            </p>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-meta">
                  <th scope="col" className="pb-2 font-medium">
                    Band
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    From
                  </th>
                </tr>
              </thead>
              <tbody>
                {BENCHMARK_TIERS.map((tier) => (
                  <tr key={tier} className="border-b border-line last:border-0">
                    <td className="py-2.5">
                      <TierBadge tier={tier} />
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-chalk">
                      {usd.format(config.prizeBenchmarksUsd[tier])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Link
              href="/rules"
              className="mt-4 inline-block text-sm font-medium text-amber hover:underline"
            >
              How tiers are scored →
            </Link>
          </div>

          <div className="rounded-card border border-line bg-surface p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold text-chalk">
              Homepage lead-time windows
            </h3>
            <p className="mt-1 text-sm text-pewter">
              How many days before start date a {config.name} event of each
              tier becomes eligible for the homepage.
            </p>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-meta">
                  <th scope="col" className="pb-2 font-medium">
                    Tier
                  </th>
                  <th scope="col" className="pb-2 text-right font-medium">
                    Window
                  </th>
                </tr>
              </thead>
              <tbody>
                {WINDOW_TIERS.map((tier) => {
                  const days = config.homepageWindowDays[tier];
                  return (
                    <tr
                      key={tier}
                      className="border-b border-line last:border-0"
                    >
                      <td className="py-2.5">
                        <TierBadge tier={tier} />
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-chalk">
                        {days} {days === 1 ? "day" : "days"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Link
              href="/rules#homepage-visibility"
              className="mt-4 inline-block text-sm font-medium text-amber hover:underline"
            >
              Read the visibility rules →
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="hub-resources-heading"
          className="mt-5 grid gap-5 lg:grid-cols-2"
        >
          <h2 id="hub-resources-heading" className="sr-only">
            Stats and feeds for {config.name}
          </h2>

          <div className="rounded-card border border-line bg-surface p-5 sm:p-6">
            <h3 className="font-display text-lg font-semibold text-chalk">
              Stats providers
            </h3>
            <p className="mt-1 text-sm text-pewter">
              Independent {config.name} rankings and match databases.
            </p>
            <ul className="mt-4 space-y-2">
              {config.statsProviders.map((provider) => (
                <li key={provider.url}>
                  <a
                    href={provider.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm text-chalk underline decoration-line underline-offset-4 transition-colors hover:text-amber"
                  >
                    {provider.label}
                    <ExternalLink className="size-3.5 text-meta" />
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={config.officialSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-chalk underline decoration-line underline-offset-4 transition-colors hover:text-amber"
                >
                  Official site
                  <ExternalLink className="size-3.5 text-meta" />
                </a>
              </li>
            </ul>
          </div>

          <div
            className="rounded-card border p-5 sm:p-6"
            style={{
              backgroundColor: config.accentSoft,
              borderColor: config.accent,
            }}
          >
            <h3 className="font-display text-lg font-semibold text-chalk">
              Subscribe to {config.shortName} events
            </h3>
            <p className="mt-1 text-sm text-pewter">
              One iCal feed with every {config.name} tournament on OpenBracket,
              refreshed as organizers publish.
            </p>
            <a
              href={icalHref}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-amber px-4 py-2.5 text-sm font-semibold text-ground transition-colors hover:bg-amber/85"
            >
              <CalendarPlus className="size-4" />
              Add {config.shortName} iCal feed
            </a>
            <p className="mt-3 break-all font-mono text-xs text-pewter">
              {icalHref}
            </p>
          </div>
        </section>

        <section aria-labelledby="hub-events-heading" className="mt-12">
          <h2
            id="hub-events-heading"
            className="font-display text-xl font-semibold text-chalk"
          >
            {config.name} tournaments
          </h2>

          {items.length === 0 ? (
            <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-12 text-center text-sm text-pewter">
              No {config.name} tournaments published yet.{" "}
              <Link
                href="/studio"
                className="font-medium text-amber hover:underline"
              >
                Launch Visual Studio
              </Link>{" "}
              to create the first one.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {items.map(({ tournament, tier, visibility }) => (
                <li
                  key={tournament.id}
                  className="rounded-card border border-line bg-surface p-5 transition-colors hover:border-pewter/50"
                >
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide uppercase ${STATUS_STYLES[tournament.status]}`}
                        >
                          {tournament.status === "live" ? (
                            <span
                              aria-hidden="true"
                              className="size-1.5 animate-pulse rounded-full bg-crimson"
                            />
                          ) : null}
                          {STATUS_LABELS[tournament.status]}
                        </span>
                        <TierBadge tier={tier.tier} score={tier.totalScore} />
                        <VisibilityExplainer visibility={visibility} />
                      </div>
                      <h3 className="mt-3 font-display text-lg leading-snug font-semibold text-chalk">
                        <Link
                          href={`/tournaments/${tournament.slug}`}
                          className="transition-colors hover:text-amber"
                        >
                          {tournament.name}
                        </Link>
                      </h3>
                      <p className="mt-1.5 line-clamp-2 max-w-3xl text-sm leading-relaxed text-pewter">
                        {tournament.summary}
                      </p>
                      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-pewter">
                        <span className="font-mono text-chalk">
                          {formatDay(tournament.startDate)} –{" "}
                          {formatDay(tournament.endDate)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5 text-meta" />
                          {tournament.location}
                          {tournament.isLan ? " · LAN" : ""}
                        </span>
                        <span className="font-mono tabular-nums text-chalk">
                          {tournament.prizePoolUsd > 0
                            ? usd.format(tournament.prizePoolUsd)
                            : "No prize pool"}
                          {tournament.crowdfundingEnabled ? " + crowdfund" : ""}
                        </span>
                        <span>{tournament.organizers.join(", ")}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
                      <Link
                        href={`/tournaments/${tournament.slug}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md bg-amber px-3 py-1.5 text-xs font-semibold text-ground transition-colors hover:bg-amber/85"
                      >
                        View Bracket
                      </Link>
                      <a
                        href={`/api/v1/tournaments/${tournament.slug}/ical`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk"
                      >
                        <CalendarPlus className="size-3.5" />
                        iCal
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="other-hubs-heading" className="mt-12">
          <h2
            id="other-hubs-heading"
            className="text-sm font-semibold tracking-wider text-meta uppercase"
          >
            Other game hubs
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {GAME_LIST.filter((entry) => entry.slug !== slug).map((entry) => (
              <li key={entry.slug}>
                <Link
                  href={`/games/${entry.slug}`}
                  className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-pewter transition-colors hover:border-pewter hover:text-chalk"
                >
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: entry.accent }}
                  />
                  {entry.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
