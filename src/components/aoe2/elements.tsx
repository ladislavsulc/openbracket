import { ArrowRight, ArrowUpRight, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { Competitor } from "@/lib/aoe2/catalog";
import { archiveProfile, countryOf, identities, teamPath } from "@/lib/aoe2/identity";
import { day, EO, HUB, number } from "@/lib/aoe2/calendar";
import { CountryFlag } from "@/components/ui/country-flag";

export function PageHead({
  title,
  children,
  actions,
  back,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  back?: [string, string];
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-5 pt-7 pb-7 sm:pt-9">
      <div className="max-w-3xl min-w-0">
        {back && (
          <a className="quiet-link mb-1" href={back[0]}>
            {back[1]} <ChevronRight size={14} aria-hidden />
          </a>
        )}
        <h1 className="page-title">{title}</h1>
        {children && <div className="mt-2 text-[15px] leading-relaxed text-pewter">{children}</div>}
      </div>
      {actions}
    </header>
  );
}

export function SectionHead({
  title,
  href,
  link,
  children,
}: {
  title: string;
  href?: string;
  link?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="section-title">{title}</h2>
      {href && (
        <a className="more-link" href={href}>
          {link ?? "View all"} <ArrowRight size={15} aria-hidden />
        </a>
      )}
      {children}
    </div>
  );
}

export function Source({
  href,
  children,
  date,
}: {
  href?: string;
  children?: ReactNode;
  date?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 text-pewter">
      <a
        className="inline-flex min-h-6 items-center gap-1 underline-offset-4 hover:text-chalk hover:underline"
        href={href ?? EO + "/about"}
        rel="noreferrer"
        target="_blank"
      >
        {children ?? "AoE Tournament Elo"} <ArrowUpRight size={13} aria-hidden />
      </a>
      {date && (
        <span>
          · Checked <time dateTime={date}>{day(date)}</time>
        </span>
      )}
    </div>
  );
}

export function PlayerFace({ player, size = 34 }: { player: Pick<Competitor, "id" | "name">; size?: number }) {
  const avatar = identities[player.id]?.portrait;
  return avatar ? (
    <img
      alt=""
      src={"/images/players/" + avatar}
      width={size}
      height={size}
      loading="lazy"
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full border border-line bg-elevated object-cover object-[50%_20%]"
    />
  ) : (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-elevated font-display font-semibold text-pewter"
      style={{ width: size, height: size, fontSize: Math.floor(size * 0.39) }}
      aria-hidden
    >
      {Array.from(player.name).slice(0, 2).join("").toUpperCase()}
    </span>
  );
}

export function PlayerName({
  player,
  flag = true,
  avatar = true,
}: {
  player: Competitor;
  flag?: boolean;
  avatar?: boolean;
}) {
  const country = countryOf(player);
  return (
    <a
      className="inline-flex max-w-full min-w-0 items-center gap-2.5 hover:text-amber"
      href={player.sourceOnly ? EO + player.path : archiveProfile(player.id)}
    >
      {avatar && <PlayerFace player={player} />}
      <span className="row-title">{player.name}</span>
      {flag && country && <CountryFlag code={country} decorative={false} />}
    </a>
  );
}

export function RankingTable({ players, compact }: { players: Competitor[]; compact?: boolean }) {
  return (
    <table className="mt-2 w-full table-fixed text-left text-[15px] tabular-nums">
      <thead>
        <tr className="border-b border-line">
          <th className="table-label w-10 py-2 pl-1" scope="col">
            #
          </th>
          <th className="table-label" scope="col">
            Player
          </th>
          {!compact && (
            <th className="table-label hidden w-[25%] sm:table-cell" scope="col">
              Team
            </th>
          )}
          {compact ? (
            <th className="table-label w-20 text-center" scope="col">
              Country
            </th>
          ) : (
            <th className="table-label hidden w-32 md:table-cell" scope="col">
              Last series
            </th>
          )}
          <th className="table-label w-16 pr-1 text-right" scope="col">
            Elo
          </th>
          {!compact && (
            <th className="table-label w-16 pr-1 text-right sm:w-24" scope="col">
              Peak
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {players.map((p) => {
          const country = countryOf(p);
          return (
            <tr className="row-link" key={p.id}>
              <td className="py-2 pl-1 text-sm text-pewter">{p.rank ?? "–"}</td>
              <th className="py-[7px] text-left font-medium" scope="row">
                <PlayerName player={p} flag={!compact} />
                {!compact && p.team && (
                  <a
                    className="ml-11 flex min-h-7 items-center text-xs text-pewter hover:underline sm:hidden"
                    href={p.newTeam ? HUB + "/players?team=" + encodeURIComponent(p.team) : teamPath(p.team)}
                  >
                    {p.team}
                  </a>
                )}
              </th>
              {!compact && (
                <td className="hidden text-sm text-pewter sm:table-cell">
                  {p.team ? (
                    <a
                      href={p.newTeam ? HUB + "/players?team=" + encodeURIComponent(p.team) : teamPath(p.team)}
                      className="hover:text-amber"
                    >
                      {p.team}
                    </a>
                  ) : (
                    "–"
                  )}
                </td>
              )}
              {compact ? (
                <td className="text-center">
                  {country ? (
                    <CountryFlag code={country} className="inline-block w-[23px]" decorative={false} />
                  ) : (
                    <span className="text-meta">–</span>
                  )}
                </td>
              ) : (
                <td className="hidden text-sm text-pewter md:table-cell">
                  {p.lastPlayed ? day(p.lastPlayed) : "–"}
                </td>
              )}
              <td className="pr-1 text-right font-mono font-medium text-amber">{p.elo ?? "–"}</td>
              {!compact && <td className="pr-1 text-right font-mono text-sm text-pewter">{p.peak ?? "–"}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Stats({
  items,
  compact = false,
}: {
  items: [string, string | number | null][];
  compact?: boolean;
}) {
  return (
    <dl
      className={
        "grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:flex sm:flex-wrap sm:gap-x-12" +
        (compact ? " compact-stats" : "")
      }
    >
      {items.map(([label, amount]) => (
        <div key={label}>
          <dt className="table-label">{label}</dt>
          <dd className="mt-0.5 font-display text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
            {typeof amount === "number" ? number(amount) : (amount ?? "–")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CoverageLink() {
  return (
    <a className="quiet-link" href={HUB + "/coverage"}>
      How we track events <ArrowRight size={14} aria-hidden />
    </a>
  );
}
