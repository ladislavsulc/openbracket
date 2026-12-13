import { EntryLink } from "@/components/tournament/entry-link";
import { CalendarDownload } from "./calendar-download";
import {
  CalendarPlus,
  Castle,
  ChevronRight,
  Crown,
  Flag,
  Landmark,
  Play,
  Shield,
  Swords,
  Trophy,
} from "lucide-react";
import { day, period, range, number, type CalendarEntry } from "@/lib/aoe2/calendar";

const symbols = [Castle, Flag, Trophy, Crown, Landmark, Swords];
const palette = ["#ecc078", "#a9c5e8", "#99daca", "#df9a7e", "#c4abf7"];

// Decorative index marks, distinct from logos supplied by tournament organizers.
export function EventMark({ row, size = 52 }: { row: CalendarEntry; size?: number }) {
  const index = row.eloId ?? row.name.length;
  const Symbol = row.name.includes("Titans League")
    ? Crown
    : row.name.includes("Garrison")
      ? Castle
      : symbols[index % symbols.length];
  const color = palette[index % palette.length];
  return row.logo ? (
    <img
      alt=""
      width={size}
      height={size}
      src={row.logo}
      loading="lazy"
      className="shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="relative grid shrink-0 place-items-center"
      aria-hidden
      style={{ width: size, height: size, color }}
    >
      <Shield className="absolute inset-0 size-full fill-current/10" strokeWidth={1} />
      <Symbol className="mb-[8%] size-[46%]" strokeWidth={1.7} />
    </span>
  );
}

export function EventRow({ row, today, dense }: { row: CalendarEntry; today: string; dense?: boolean }) {
  const status = period(row, today);
  const current = status === "current";
  const live = current && row.liveAt?.slice(0, 10) === today;
  const add = status === "upcoming";
  const sub = [
    row.format,
    row.time ? row.time + " UTC" : null,
    row.slug && row.verified === false
      ? "Community"
      : row.kind === "official"
        ? "World’s Edge"
        : row.kind === "community"
          ? "Community"
          : row.kind === "team"
            ? "Team results"
            : null,
    row.tier ? row.tier + " tier" : null,
    row.participants
      ? number(row.participants) + (row.kind === "team" || (row.size ?? 1) > 1 ? " teams" : " players")
      : null,
    !row.format && row.series !== null ? number(row.series) + " series" : null,
  ]
    .filter(Boolean)
    .join("\u00a0· ");
  return (
    <div className={"row-link relative flex items-center gap-3 sm:gap-4 " + (dense ? "py-2.5" : "py-4")}>
      <div className="hidden min-[380px]:block">
        <EventMark row={row} size={dense ? 40 : 52} />
      </div>
      <div className="min-w-0 flex-1">
        <a href={row.href} className="row-title block leading-snug after:absolute after:inset-0">
          {row.name}
        </a>
        <div className="mt-1 text-[12.5px] leading-5 text-pewter">
          {sub || "Tournament archive"}
          {row.registrationDeadline && row.slug && (
            <div>
              <EntryLink deadline={row.registrationDeadline} name={row.name} slug={row.slug} />
            </div>
          )}
          <span className="block min-[780px]:hidden">
            {range(row.start, row.end)}
            {row.prize ? "\u00a0· $" + number(row.prize) : ""}
          </span>
        </div>
      </div>
      <div className="hidden w-[136px] shrink-0 border-l border-line pl-4 text-sm tabular-nums min-[780px]:block">
        <div className="table-label">{row.start === row.end ? "Date" : "Dates"}</div>
        {row.end.length === 7 ? (
          range(row.start, row.end)
        ) : row.start.slice(0, 4) !== row.end.slice(0, 4) ? (
          <>
            {day(row.start)}
            <br />
            {day(row.end)}
          </>
        ) : row.start.slice(0, 7) === row.end.slice(0, 7) ? (
          range(row.start, row.end)
        ) : (
          day(row.start, true) + " – " + day(row.end, true)
        )}
      </div>
      {!dense && (
        <div className="hidden w-[90px] shrink-0 border-l border-line pl-4 text-sm tabular-nums min-[780px]:block">
          <div className="table-label">{row.prize ? "Prize pool" : "Season"}</div>
          {row.prize
            ? "$" + number(row.prize)
            : row.start.slice(0, 4) === row.end.slice(0, 4)
              ? row.start.slice(0, 4)
              : row.start.slice(0, 4) + "–" + row.end.slice(2, 4)}
        </div>
      )}
      <div className={"flex shrink-0 flex-col items-end gap-1 " + (dense ? "" : "sm:w-[96px]")}>
        {live && (
          <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#ff8585]">
            <span className="size-2 rounded-full bg-crimson" />
            LIVE
          </span>
        )}
        {current && row.stream ? (
          <a
            className="relative inline-flex min-h-9 items-center gap-1.5 rounded-md bg-amber px-3 text-[13px] font-semibold text-ground hover:bg-[#f5bb52]"
            href={row.stream}
            target="_blank"
            rel="noreferrer"
            aria-label={(live ? "Watch " : "Channel for ") + row.name}
          >
            <Play size={13} fill="currentColor" aria-hidden /> {live ? "Watch" : "Channel"}
          </a>
        ) : add && row.slug ? (
          <a
            href={"/api/v1/tournaments/" + row.slug + "/ical"}
            className="relative inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium hover:border-pewter"
            aria-label={"Add " + row.name + " to calendar"}
            download
          >
            <CalendarPlus size={16} aria-hidden />
            <span className="hidden sm:inline">Calendar</span>
          </a>
        ) : add && (row.listing || row.eloId) ? (
          <CalendarDownload event={row} compact />
        ) : (
          <ChevronRight className="text-meta" size={17} aria-hidden />
        )}
      </div>
    </div>
  );
}
