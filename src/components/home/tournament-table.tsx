"use client";

import { Register } from "@/components/tournament/entry-link";
import { ArrowDown, ArrowUp, ArrowUpDown, BadgeCheck, CalendarPlus, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { TierBadge } from "@/components/ui/tier-badge";
import { TournamentCrest } from "@/components/ui/tournament-crest";
import { GAMES } from "@/lib/games";
import { safeMediaUrl, sanitizeLogoSvg } from "@/lib/svg";
import { TIERS, type TournamentStatus } from "@/lib/types";
import {
  type ExplorerItem,
  type ListedTournament,
  formatDateRange,
  formatLocationLabel,
  formatUsd,
  STATUS_LABELS,
  STATUS_STYLES,
} from "./tournament-format";

type SortKey = "tier" | "name" | "date" | "prize" | "players";
type SortDirection = "asc" | "desc";

interface SortState {
  key: SortKey;
  direction: SortDirection;
}

type ItemComparer = (a: ExplorerItem, b: ExplorerItem) => number;

interface SortColumn {
  first: SortDirection;
  compare: ItemComparer;
  tiebreak?: ItemComparer;
}

// `compare` orders descending; ascending flips its operands.
const SORT_COLUMNS: Record<SortKey, SortColumn> = {
  tier: {
    first: "desc",
    compare: (a, b) => TIERS.indexOf(a.tier.tier) - TIERS.indexOf(b.tier.tier),
    tiebreak: (a, b) => b.tier.totalScore - a.tier.totalScore,
  },
  name: {
    first: "asc",
    compare: (a, b) => b.tournament.name.localeCompare(a.tournament.name),
  },
  date: {
    first: "asc",
    compare: (a, b) => b.tournament.startDate.localeCompare(a.tournament.startDate),
  },
  prize: {
    first: "desc",
    compare: (a, b) => b.tournament.prizePoolUsd - a.tournament.prizePoolUsd,
  },
  players: {
    first: "desc",
    compare: (a, b) => b.tournament.participantCount - a.tournament.participantCount,
  },
};

function nextSort(current: SortState | null, key: SortKey): SortState | null {
  const { first } = SORT_COLUMNS[key];
  if (current?.key !== key) {
    return { key, direction: first };
  }
  if (current.direction === first) {
    return { key, direction: first === "desc" ? "asc" : "desc" };
  }
  return null;
}

function compareItems(a: ExplorerItem, b: ExplorerItem, sort: SortState): number {
  const column = SORT_COLUMNS[sort.key];
  const result = sort.direction === "desc" ? column.compare(a, b) : column.compare(b, a);
  if (result !== 0) {
    return result;
  }
  return column.tiebreak ? column.tiebreak(a, b) : 0;
}

const HEADER_CLASS =
  "border-b border-line bg-ground/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-meta uppercase whitespace-nowrap sm:px-3 sm:text-[11px]";

interface SortHeaderProps {
  label: string;
  sortKey: SortKey;
  sort: SortState | null;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}

function SortHeader({ label, sortKey, sort, onSort, align = "left", className = "" }: SortHeaderProps) {
  const direction = sort?.key === sortKey ? sort.direction : null;
  const SortIcon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
  const ariaSort = direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none";

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`${HEADER_CLASS} ${align === "right" ? "text-right" : ""} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex min-h-10 items-center gap-0.5 rounded-sm tracking-wide uppercase transition-colors sm:gap-1 hover:text-chalk ${
          direction ? "text-chalk" : ""
        }`}
      >
        {label}
        <SortIcon aria-hidden="true" className={`size-3 ${direction ? "text-amber" : "opacity-70"}`} />
      </button>
    </th>
  );
}

function TournamentLogo({ tournament }: { tournament: ListedTournament }) {
  const logoUrl = safeMediaUrl(tournament.logoUrl);
  const svg = sanitizeLogoSvg(tournament.logoSvg);

  if (logoUrl) {
    return (
      <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-elevated p-0.5">
        <img src={logoUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
      </span>
    );
  }

  if (svg) {
    return (
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded border border-line bg-elevated p-0.5 [&>svg]:h-full [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }

  return (
    <TournamentCrest
      name={tournament.name}
      shortName={tournament.shortName}
      slug={tournament.slug}
      game={tournament.game}
      accentColor={tournament.accentColor}
      size={28}
    />
  );
}

function StatusPill({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide whitespace-nowrap uppercase ${STATUS_STYLES[status]}`}
    >
      {status === "live" ? <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald" /> : null}
      {STATUS_LABELS[status]}
    </span>
  );
}

function TournamentRow({ item }: { item: ExplorerItem }) {
  const { tournament: t, tier } = item;
  const game = GAMES[t.game];
  const locationLabel = formatLocationLabel(t.location, t.isLan);
  const detailHref = `/tournaments/${t.slug}`;
  const tierTitle = `Tier ${tier.tier} · ${Math.round(tier.totalScore)}/100`;
  const isLive = t.status === "live";

  return (
    <tr
      className={`transition-colors hover:bg-elevated/55 ${
        isLive ? "border-l-2 border-l-emerald/60 bg-emerald/[0.03]" : ""
      }`}
    >
      <td className="px-1.5 py-3 text-center align-middle sm:px-3 sm:text-left">
        <span title={tierTitle} className="inline-flex">
          {tier.tier === "Community" ? (
            <>
              <span className="inline-flex rounded-md border border-line bg-elevated p-1 text-pewter sm:hidden">
                <UsersRound size={15} aria-hidden />
                <span className="sr-only">Community</span>
              </span>
              <span className="hidden sm:inline-flex">
                <TierBadge tier={tier.tier} compact />
              </span>
            </>
          ) : (
            <TierBadge tier={tier.tier} compact />
          )}
        </span>
      </td>

      <td className="px-1.5 py-3 align-middle [overflow-wrap:anywhere] sm:px-3">
        <div className="flex items-center gap-3">
          <span className="hidden shrink-0 md:inline-flex">
            <TournamentLogo tournament={t} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <a
                href={detailHref}
                className="font-display text-sm font-semibold text-chalk transition-colors hover:text-amber sm:text-[15px]"
              >
                {t.name}
              </a>
              <Register t={t} />
              {t.verifiedOrganizer ? (
                <span className="inline-flex items-center text-emerald">
                  <BadgeCheck className="size-3.5" />
                  <span className="sr-only">Verified organizer</span>
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1 font-mono text-[11px] tracking-wide whitespace-nowrap text-meta uppercase">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: game.accent }}
                />
                {game.shortName}
              </span>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-pewter xl:hidden">
              <span className="sm:hidden">{formatDateRange(t.startDate, t.endDate)}</span>
              {tier.tier === "Community" && (
                <span className="sm:hidden" aria-hidden>
                  Community
                </span>
              )}
              <span className="lg:hidden">
                {locationLabel}
                {t.isLan ? " · LAN" : ""}
              </span>
              <StatusPill status={t.status} />
            </p>
          </div>
        </div>
      </td>

      <td className="hidden px-3 py-3 align-middle font-mono text-xs text-balance tabular-nums text-pewter sm:table-cell">
        {formatDateRange(t.startDate, t.endDate)}
      </td>

      <td className="px-1.5 py-3 text-right align-middle [overflow-wrap:anywhere] sm:px-3">
        <span
          className={`font-mono text-[11px] font-semibold tabular-nums sm:text-xs ${
            t.prizePoolUsd > 0 ? "text-chalk" : "text-meta"
          }`}
        >
          {t.prizePoolUsd > 0 ? formatUsd(t.prizePoolUsd) : "—"}
        </span>
        {t.crowdfundingEnabled ? (
          <span
            title="Crowdfunded prize pool"
            className="mt-1 ml-auto block w-fit rounded-sm border border-amber/50 bg-amber/15 px-1 font-mono text-[10px] font-semibold tracking-wide text-amber uppercase xl:mt-0 xl:ml-1.5 xl:inline-block"
          >
            +CF<span className="sr-only"> crowdfunded</span>
          </span>
        ) : null}
      </td>

      <td className="hidden px-3 py-3 text-right align-middle font-mono text-xs tabular-nums whitespace-nowrap text-pewter lg:table-cell">
        {t.participantCount}
      </td>

      <td className="hidden px-3 py-3 align-middle text-sm text-pewter [overflow-wrap:anywhere] lg:table-cell">
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{locationLabel}</span>
          {t.isLan ? (
            <span className="rounded-sm border border-amber/40 bg-amber/10 px-1 font-mono text-[10px] font-semibold tracking-wide text-amber uppercase">
              LAN
            </span>
          ) : null}
        </span>
      </td>

      <td className="hidden px-3 py-3 align-middle whitespace-nowrap xl:table-cell">
        <StatusPill status={t.status} />
      </td>

      <td className="hidden px-3 py-3 text-right align-middle whitespace-nowrap sm:table-cell">
        <span className="inline-flex items-center gap-1.5">
          <a
            href={t.hasBracket ? detailHref + "#bracket" : detailHref}
            className="hidden min-h-9 items-center rounded-md border border-line px-2.5 py-1 text-xs xl:inline-flex font-medium text-pewter transition-colors hover:border-pewter hover:text-chalk"
          >
            {t.hasBracket ? "Bracket" : "Event"}
          </a>
          <a
            href={`/api/v1/tournaments/${t.slug}/ical`}
            aria-label={`Download iCal for ${t.name}`}
            title="Download iCal"
            className="inline-flex size-10 items-center justify-center rounded-md border border-line text-pewter xl:size-9 transition-colors hover:border-pewter hover:text-chalk"
          >
            <CalendarPlus className="size-3.5" />
          </a>
        </span>
      </td>
    </tr>
  );
}

export function TournamentTable({ items }: { items: ExplorerItem[] }) {
  const [sort, setSort] = useState<SortState | null>(null);
  const handleSort = (key: SortKey) => setSort((current) => nextSort(current, key));

  const rows = useMemo(() => {
    if (!sort) {
      return items;
    }
    return [...items].sort((a, b) => compareItems(a, b, sort));
  }, [items, sort]);

  return (
    <div className="relative mt-5 overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full table-fixed border-collapse text-left">
        <caption className="sr-only">Tournaments table</caption>
        <thead>
          <tr>
            <SortHeader
              label="Tier"
              sortKey="tier"
              sort={sort}
              onSort={handleSort}
              className="w-[3.375rem] text-center sm:w-[6.5rem] sm:text-left"
            />
            <SortHeader label="Tournament" sortKey="name" sort={sort} onSort={handleSort} />
            <SortHeader
              label="Date"
              sortKey="date"
              sort={sort}
              onSort={handleSort}
              className="hidden w-[9.5rem] sm:table-cell xl:w-[11.5rem]"
            />
            <SortHeader
              label="Prize"
              sortKey="prize"
              sort={sort}
              onSort={handleSort}
              align="right"
              className="w-[5.375rem] sm:w-[6.5rem] xl:w-[7.625rem]"
            />
            <SortHeader
              label="Players"
              sortKey="players"
              sort={sort}
              onSort={handleSort}
              align="right"
              className="hidden w-[5.625rem] lg:table-cell"
            />
            <th scope="col" className={`${HEADER_CLASS} hidden w-[9.25rem] lg:table-cell xl:w-[10.5rem]`}>
              Location
            </th>
            <th scope="col" className={`${HEADER_CLASS} hidden w-32 xl:table-cell`}>
              Status
            </th>
            <th scope="col" className={`${HEADER_CLASS} hidden w-[4.25rem] text-right sm:table-cell xl:w-36`}>
              Links
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">
          {rows.map((item) => (
            <TournamentRow key={item.tournament.id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
