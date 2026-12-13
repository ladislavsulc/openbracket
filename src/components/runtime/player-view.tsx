import { ArchiveLineups } from "@/components/aoe2/appearance-links";
import { buildProfileLinks, safeHttpUrl } from "@/lib/profile-links";
import type { PublicViews } from "@/lib/public-views";
import { archiveProfile, reviewedEloId } from "@/lib/aoe2/identity";
import type { ReactNode } from "react";
import Image from "next/image";
import { ChevronRight, ExternalLink, Flag, MapPin, Shield, Users, type LucideIcon } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { GamePill } from "@/components/ui/game-pill";
import { MatchSpotlight, PlayerProfileSections } from "@/components/players/player-profile-sections";
import { formatUsd, MEDAL_STYLES, NEUTRAL_BADGE_CLASS } from "@/components/players/player-profile-format";
import { getCountryName } from "@/lib/countries";
import { GAMES } from "@/lib/games";
import {
  computePlayerProfileStats,
  type PlayerActivityStatus,
  type PlayerProfileStats,
  type RecentFormItem,
  type RosterMember,
} from "@/lib/player-stats";
import type { PlayerRecord } from "@/lib/types";

const MONOGRAM_SIZE = 96;

const ACTIVITY_META: Record<PlayerActivityStatus, { label: string; className: string; live?: boolean }> = {
  live: {
    label: "LIVE NOW",
    live: true,
    className: "border-crimson/40 bg-crimson/15 text-[#ff7a80]",
  },
  upcoming: {
    label: "UPCOMING EVENT",
    className: "border-ice/40 bg-ice/10 text-ice",
  },
  active: {
    label: "ACTIVE",
    className: "border-emerald/40 bg-emerald/10 text-emerald",
  },
};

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

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function PlayerAvatar({
  person,
  variant,
  alt,
}: {
  person: Pick<RosterMember, "avatarUrl" | "name" | "game">;
  variant: "hero" | "roster";
  alt?: string;
}) {
  const config = GAMES[person.game];
  const localAvatar =
    person.avatarUrl && person.avatarUrl.startsWith("/") && !person.avatarUrl.startsWith("//")
      ? person.avatarUrl
      : null;
  const remoteAvatar = person.avatarUrl && /^https?:\/\//i.test(person.avatarUrl) ? person.avatarUrl : null;
  const pixels = variant === "hero" ? MONOGRAM_SIZE : 40;
  const frame =
    variant === "hero"
      ? "size-24 rounded-xl object-cover object-[50%_18%]"
      : "size-10 rounded-lg object-cover object-[50%_18%]";

  if (localAvatar) {
    return <Image src={localAvatar} alt={alt ?? ""} width={pixels} height={pixels} className={frame} />;
  }
  if (remoteAvatar) {
    return <img src={remoteAvatar} alt={alt ?? ""} referrerPolicy="no-referrer" className={frame} />;
  }
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center font-display font-bold tracking-tight ${
        variant === "hero" ? "size-24 rounded-xl text-3xl" : "size-10 rounded-lg text-sm"
      }`}
      style={{ backgroundColor: config.accentSoft, color: config.accent }}
    >
      {initialsOf(person.name)}
    </div>
  );
}

function ActivityPill({ status }: { status: PlayerActivityStatus }) {
  const meta = ACTIVITY_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider uppercase ${meta.className}`}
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

function MetaItem({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2.5">
      <dt className="col-span-2 flex items-start gap-2.5 text-xs font-semibold tracking-wider text-meta uppercase">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-meta" aria-hidden="true" />
        <span>{label}</span>
      </dt>
      <dd className="col-start-2 mt-0.5 min-w-0 text-sm font-medium text-chalk">{children}</dd>
    </div>
  );
}

const META_LINK_CLASS = "transition-colors hover:text-amber hover:underline";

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
      <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-meta uppercase">{label}</p>
      {children}
    </div>
  );
}

function KpiBar({ stats, player }: { stats: PlayerProfileStats; player: PlayerRecord }) {
  const played = stats.seriesWins + stats.seriesLosses;
  const winRate = stats.seriesWinRate;
  const winning = winRate === null ? true : winRate >= 50;
  const activeCount = stats.liveCount + stats.upcomingCount;
  const tournamentSubtitle =
    stats.sTierCount > 0 || stats.lanCount > 0
      ? `${stats.sTierCount} S-Tier · ${stats.lanCount} LAN`
      : activeCount > 0
        ? `${activeCount} active`
        : `${stats.completedCount} completed`;
  const mapSubtitle =
    stats.gameWinRate !== null
      ? `${stats.gameWins}–${stats.gameLosses} maps · ${stats.gameWinRate}%`
      : `${stats.gameWins}–${stats.gameLosses} maps`;
  const bestSeed = stats.results
    .map((result) => result.seed)
    .filter((seed): seed is string => Boolean(seed))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))[0];

  let earnings: { value: string; caption: string };
  if (player.earningsUsd !== undefined) {
    earnings = { value: formatUsd(player.earningsUsd), caption: "Career earnings" };
  } else if (stats.prizeEarnedUsd > 0) {
    earnings = {
      value: formatUsd(stats.prizeEarnedUsd),
      caption: "Recorded on OpenBracket",
    };
  } else if (stats.prizePoolCompetedUsd > 0) {
    earnings = {
      value: formatUsd(stats.prizePoolCompetedUsd),
      caption: "Across entered pools",
    };
  } else {
    earnings = { value: "—", caption: "No prize data recorded" };
  }

  return (
    <div className="relative border-t border-line bg-ground/50">
      <div className="grid grid-cols-2 md:grid-cols-4">
        <KpiCard label="Tournaments" className="border-b border-r border-line md:border-b-0">
          <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-3xl">
            {stats.tournamentCount}
          </p>
          <p className="text-xs text-pewter">{tournamentSubtitle}</p>
        </KpiCard>

        <KpiCard label="Match record" className="border-b border-line md:border-b-0 md:border-r">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-chalk sm:text-3xl">
              {played > 0 ? `${stats.seriesWins}–${stats.seriesLosses}` : "—"}
            </p>
            {winRate !== null && (
              <span
                className={`rounded-full border px-2 py-px font-mono text-[11px] font-semibold tabular-nums ${
                  winning
                    ? "border-emerald/40 bg-emerald/10 text-emerald"
                    : "border-crimson/40 bg-crimson/15 text-[#ff7a80]"
                }`}
              >
                {winRate}%
              </span>
            )}
          </div>
          {played > 0 ? (
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-crimson/40"
              role="img"
              aria-label={`Series win rate ${winRate ?? 0}%`}
            >
              <div className="h-full rounded-full bg-emerald" style={{ width: `${winRate ?? 0}%` }} />
            </div>
          ) : (
            <div className="h-1.5 w-full rounded-full bg-line" />
          )}
          <p className="text-xs text-pewter">{mapSubtitle}</p>
        </KpiCard>

        <KpiCard label="Best finish" className="border-r border-line">
          {stats.bestFinish ? (
            <>
              <div>
                <span
                  className={`inline-flex items-center rounded-md border px-2.5 py-1 font-mono text-base font-semibold tracking-wide ${
                    stats.bestFinish.medal !== null ? MEDAL_STYLES[stats.bestFinish.medal] : NEUTRAL_BADGE_CLASS
                  }`}
                >
                  {stats.bestFinish.label}
                </span>
              </div>
              <p className="text-xs text-pewter">
                {plural(stats.titles, "title")} · {plural(stats.podiums, "podium")}
              </p>
            </>
          ) : (
            <>
              <p className="font-mono text-2xl leading-none font-semibold tracking-tight text-chalk sm:text-3xl">
                {bestSeed ? `Seed ${bestSeed}` : "—"}
              </p>
              <p className="text-xs text-pewter">
                {activeCount > 0
                  ? `${plural(stats.liveCount, "live event")} · ${plural(stats.upcomingCount, "upcoming event")}`
                  : "No completed finishes yet"}
              </p>
            </>
          )}
        </KpiCard>

        <KpiCard label="Prize earnings">
          <p className="font-mono text-2xl leading-none font-semibold tracking-tight tabular-nums text-amber sm:text-3xl">
            {earnings.value}
          </p>
          <p className="text-xs text-pewter">{earnings.caption}</p>
        </KpiCard>
      </div>

      {stats.recentForm.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 lg:px-8">
          <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-meta uppercase">
            Recent form
          </span>
          <ol className="flex flex-wrap items-center gap-1.5">
            {stats.recentForm.map((item, index) => (
              <RecentFormPill key={`${item.tournamentSlug}:${item.dateKey}:${index}`} item={item} />
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function RecentFormPill({ item }: { item: RecentFormItem }) {
  const win = item.outcome === "win";
  const score =
    item.playerScore !== null && item.opponentScore !== null ? `${item.playerScore}–${item.opponentScore}` : "";
  const detail = `${item.opponent}${score ? ` ${score}` : ""} · ${item.tournamentName} · ${item.round}`;
  return (
    <li title={detail}>
      <span
        className={`inline-flex size-6 items-center justify-center rounded border font-mono text-[11px] font-bold ${
          win
            ? "border-emerald/50 bg-emerald/15 text-emerald"
            : "border-crimson/50 bg-crimson/15 text-[#ff7a80]"
        }`}
      >
        <span aria-hidden="true">{win ? "W" : "L"}</span>
        <span className="sr-only">{detail}</span>
      </span>
    </li>
  );
}

function SectionHeading({ id, title, summary }: { id: string; title: string; summary?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-4">
      <h2 id={id} className="font-display text-xl font-semibold text-chalk">
        {title}
      </h2>
      {summary ? <p className="font-mono text-xs text-meta tabular-nums">{summary}</p> : null}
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
      {external && <ExternalLink className="h-3 w-3 text-meta" aria-hidden="true" />}
    </>
  );
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={HERO_LINK_CLASS}>
        {content}
      </a>
    );
  }
  return (
    <a href={href} className={HERO_LINK_CLASS} download={download}>
      {content}
    </a>
  );
}

export function PlayerView({ player, history, allPlayers }: PublicViews["player"]) {
  const game = GAMES[player.game];
  const accent = game.accent;
  const stats = computePlayerProfileStats(player, history, allPlayers);
  const eloId = player.game === "aoe2" ? reviewedEloId(player.slug) : undefined;
  const links = buildProfileLinks(player.game, player.links);
  const fullName = player.fullName && player.fullName !== player.name ? player.fullName : null;
  const tournamentSummary = `${stats.liveCount} live · ${stats.upcomingCount} upcoming · ${stats.completedCount} completed`;

  return (
    <div className="mx-auto w-full max-w-[1380px] px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-meta">
        <a href="/" className="transition-colors hover:text-chalk">
          Explore
        </a>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <a href="/players" className="transition-colors hover:text-chalk">
          Players
        </a>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <a href={`/players?game=${player.game}`} className="transition-colors hover:text-chalk">
          {game.shortName}
        </a>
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
            <PlayerAvatar person={player} variant="hero" alt={`Portrait of ${player.name}`} />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <GamePill game={player.game} linked />
              <ActivityPill status={stats.status} />
              {eloId && (
                <a className="text-sm font-medium text-amber hover:underline" href={archiveProfile(eloId)}>
                  Tournament Elo & full event history →
                </a>
              )}
            </div>

            <h1 className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 font-display text-3xl font-bold tracking-tight text-chalk sm:text-4xl lg:text-5xl">
              {player.name}
              <CountryFlag code={player.country} size="md" title={player.countryName} />
            </h1>
            {fullName && <p className="mt-1 font-mono text-sm tracking-wide text-pewter">{fullName}</p>}
            <p className="mt-3 max-w-3xl text-base leading-relaxed text-pewter">{player.bio}</p>

            <dl className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <MetaItem icon={MapPin} label="Nationality">
                <a
                  href={`/players?country=${encodeURIComponent(player.country)}`}
                  className={`inline-flex items-center gap-2 ${META_LINK_CLASS}`}
                >
                  <CountryFlag code={player.country} size="sm" title={player.countryName} />
                  <span className="truncate">{player.countryName}</span>
                  <span className="font-mono text-pewter">{player.country}</span>
                </a>
              </MetaItem>
              <MetaItem icon={Flag} label="Region">
                <a href={`/players?region=${encodeURIComponent(player.region)}`} className={META_LINK_CLASS}>
                  {player.region}
                </a>
              </MetaItem>
              <MetaItem icon={Users} label="Team">
                {player.team ? (
                  <a href={`/players?q=${encodeURIComponent(player.team)}`} className={META_LINK_CLASS}>
                    {player.team}
                  </a>
                ) : (
                  "Free agent"
                )}
              </MetaItem>
              {player.role ? (
                <MetaItem icon={Shield} label="Role">
                  {player.role}
                </MetaItem>
              ) : null}
            </dl>
          </div>
        </div>

        {stats.nextMatch && (
          <div className="relative border-t border-line p-4 sm:p-6">
            <MatchSpotlight nextMatch={stats.nextMatch} />
          </div>
        )}

        <KpiBar stats={stats} player={player} />

        <div className="relative flex flex-wrap items-center gap-2 border-t border-line bg-ground/50 px-6 py-4 lg:px-8">
          {links.map((link) => (
            <HeroLink key={link.badge} href={link.url} badge={link.badge} label={link.label} external />
          ))}
          <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line sm:block" />
          {player.game === "aoe2" && (
            <>
              <HeroLink
                href={"/studio/players/new?slug=" + player.slug + "&name=" + encodeURIComponent(player.name)}
                badge="EDIT"
                label="Suggest profile edit"
              />
              {player.links.rankedId && (
                <HeroLink
                  href={"/games/aoe2/ladder?mode=rm_1v1&profile=" + player.links.rankedId}
                  badge="DE"
                  label={"Ranked #" + player.links.rankedId}
                />
              )}
              {safeHttpUrl(player.links.sourceUrl) && (
                <HeroLink
                  href={safeHttpUrl(player.links.sourceUrl)!}
                  badge="SOURCE"
                  label="Profile evidence"
                  external
                />
              )}
            </>
          )}
          <HeroLink href={`/api/v1/players/${player.slug}`} badge="JSON" label="Player API" />
          <HeroLink
            href={`/api/v1/players/${player.slug}?format=markdown`}
            badge="MD"
            label="Markdown dossier"
            download
          />
        </div>
      </header>

      <section aria-labelledby="tournaments-heading" className="mt-10">
        <SectionHeading id="tournaments-heading" title="Tournaments & Matches" summary={tournamentSummary} />
        {stats.results.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
            No OpenBracket tournament entries yet.
          </p>
        ) : (
          <div className="mt-4">
            <PlayerProfileSections results={stats.results} matches={stats.matches} />
          </div>
        )}
      </section>

      {player.game === "aoe2" && <ArchiveLineups ids={player.links.lineupIds} />}
      <section aria-labelledby="achievements-heading" className="mt-10">
        <SectionHeading
          id="achievements-heading"
          title="Achievements & Milestones"
          summary={`${player.achievements.length} recorded`}
        />
        {player.achievements.length === 0 ? (
          <p className="mt-4 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center text-sm text-pewter">
            No achievements recorded yet.
          </p>
        ) : (
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {player.achievements.map((achievement, index) => (
              <li
                key={`${index}:${achievement}`}
                className="flex gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-pewter/50"
              >
                <span className="font-mono text-sm font-semibold text-amber tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm leading-relaxed text-chalk">{achievement}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {stats.headToHead.length > 0 && (
        <section aria-labelledby="head-to-head-heading" className="mt-10">
          <SectionHeading
            id="head-to-head-heading"
            title="Head-to-Head Opponents"
            summary={`${stats.headToHead.length} opponents · completed series`}
          />
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {stats.headToHead.map((entry) => {
              const total = entry.seriesWins + entry.seriesLosses;
              const rate = Math.round((entry.seriesWins / total) * 100);
              const leading = entry.seriesWins >= entry.seriesLosses;
              return (
                <li key={entry.opponent} className="rounded-card border border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      {entry.opponentCountry && (
                        <CountryFlag
                          code={entry.opponentCountry}
                          size="sm"
                          title={getCountryName(entry.opponentCountry) ?? entry.opponentCountry}
                        />
                      )}
                      {entry.opponentSlug ? (
                        <a
                          href={`/players/${entry.opponentSlug}`}
                          className="truncate font-medium text-chalk transition-colors hover:text-amber"
                        >
                          {entry.opponent}
                        </a>
                      ) : (
                        <span className="truncate font-medium text-chalk">{entry.opponent}</span>
                      )}
                    </span>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        leading ? "text-emerald" : "text-crimson"
                      }`}
                    >
                      {entry.seriesWins}–{entry.seriesLosses}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-crimson/40"
                      role="img"
                      aria-label={`${rate}% series win rate against ${entry.opponent}`}
                    >
                      <div className="h-full rounded-full bg-emerald" style={{ width: `${rate}%` }} />
                    </div>
                    <span className="shrink-0 font-mono text-xs text-meta tabular-nums">
                      {rate}% · maps {entry.gameWins}–{entry.gameLosses}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {stats.roster.players.length > 0 && (
        <section aria-labelledby="roster-heading" className="mt-10">
          <SectionHeading
            id="roster-heading"
            title={
              stats.roster.kind === "teammates"
                ? `${player.team ?? stats.roster.label} roster`
                : "Regional peers"
            }
            summary={
              stats.roster.kind === "teammates" ? "Same organization on OpenBracket" : stats.roster.label
            }
          />
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.roster.players.map((member) => (
              <li key={member.slug}>
                <a
                  href={`/players/${member.slug}`}
                  className="flex h-full items-center gap-3 rounded-card border border-line bg-surface p-3 transition-colors hover:border-pewter/60"
                >
                  <span className="shrink-0 rounded-lg border border-line bg-elevated">
                    <PlayerAvatar person={member} variant="roster" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <CountryFlag code={member.country} size="xs" title={member.countryName} />
                      <span className="truncate font-medium text-chalk">{member.name}</span>
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      <GamePill game={member.game} />
                      {member.role ? <span className="truncate text-xs text-meta">{member.role}</span> : null}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
