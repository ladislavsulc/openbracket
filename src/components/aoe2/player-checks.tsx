"use client";

import { ArrowUpRight } from "lucide-react";
import { day, EO, HUB, number, searchText } from "@/lib/aoe2/calendar";
import { archiveEvent, archiveProfile } from "@/lib/aoe2/identity";
import { lineupDirectory } from "@/lib/aoe2/lineup-names";
import { playerChecks, type HistoryCheck, type PlayerCheck } from "@/lib/aoe2/player-coverage";
import { Choice, Count, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";
import { PlayerFace } from "./elements";

const help: Record<PlayerCheck, string> = {
  profile:
    "This ID has no recorded 1v1 roster or activity date. Check a public entry list or a team lineup before linking a profile.",
  missing:
    "The player has an activity date or recorded series. A matching roster is missing from this edition.",
  dates:
    "The profile’s activity date differs from the score tables. Check the original event before suggesting a change.",
  blank:
    "The most recent activity is an unscored pairing. Look for an official result, forfeit or cancellation.",
  scores:
    "The player appears in a roster without a recorded 1v1 outcome. A published bracket or decision can help.",
  undated:
    "There are results without a reliable play date. Check recordings or a dated score sheet. A scheduled time alone does not confirm the day.",
};

export function PlayerChecks({ rows, counts }: { rows: HistoryCheck[]; counts: Record<PlayerCheck, number> }) {
  const { values, change, filtered, reset } = useFilters({ q: "", reason: "", page: "1" });
  const selected = Object.hasOwn(playerChecks, values.reason) ? (values.reason as PlayerCheck) : undefined;
  const tokens = values.q.split(/\s+/).map(searchText).filter(Boolean);
  const items = rows.filter((row) => {
    if (selected && row.reason !== selected) return false;
    const value = searchText([row.name, row.id, row.event?.name, ...(row.aliases ?? [])].join(" "));
    return tokens.every((token) => value.includes(token));
  });
  const page = pageSlice(items, values.page, 15);
  const choices = (Object.keys(playerChecks) as PlayerCheck[]).filter((key) => counts[key] || key === selected);
  return (
    <div id="directory" tabIndex={-1} className="scroll-mt-24 focus:outline-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Records to check</h2>
        <a className="more-link min-h-9" href={lineupDirectory}>
          Explore team and guest lineups →
        </a>
      </div>
      <p className="mt-2 mb-4 max-w-3xl text-sm leading-6 text-pewter">
        A gap can mean an unfinished match, a missing date or a partial roster. The two dates below can
        legitimately differ. Please include a public source with each correction.
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          label="Search records by player, ID or event"
          placeholder="Player, ID or event"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Choice
          label="Record to check"
          options={[
            ["", "All checks"],
            ...choices.map((key): [string, string] => [
              key,
              playerChecks[key] + " (" + number(counts[key]) + ")",
            ]),
          ]}
          value={selected ?? ""}
          onChange={(reason) => change({ reason })}
        />
      </div>
      {selected && <p className="mt-3 text-sm leading-6 text-pewter">{help[selected]}</p>}
      <Count unit="player" count={items.length} reset={filtered ? reset : undefined} />
      {!items.length && (
        <p className="py-4 text-sm text-pewter" role="status">
          No records match these filters.
        </p>
      )}
      <ul className="border-t border-line">
        {page.shown.map((row) => (
          <li
            key={row.id}
            className="grid items-center gap-x-6 gap-y-3 border-b border-line py-4 text-sm sm:grid-cols-[1fr_auto] lg:grid-cols-[minmax(160px,1fr)_minmax(220px,1.4fr)_auto_auto]"
          >
            <a className="flex min-w-0 items-center gap-3 hover:text-amber" href={archiveProfile(row.id)}>
              <PlayerFace player={row} />
              <span className="min-w-0">
                <span className="block font-semibold [overflow-wrap:anywhere]">{row.name}</span>
                <span className="mt-0.5 block text-xs text-pewter">Elo ID {row.id}</span>
              </span>
            </a>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <div className="font-medium">{playerChecks[row.reason]}</div>
              {row.event && (
                <a
                  className="mt-0.5 inline-block min-h-6 text-[13px] leading-5 text-pewter underline underline-offset-4 hover:text-chalk"
                  href={archiveEvent(row.event.id) + "?player=" + row.id}
                >
                  {row.event.name}
                </a>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-5 text-[13px]">
              <div>
                <dt className="table-label mb-1">Activity</dt>
                <dd>{row.activity ? day(row.activity) : "Unknown"}</dd>
              </div>
              <div>
                <dt className="table-label mb-1">Latest result</dt>
                <dd>{row.result ? day(row.result) : "Unknown"}</dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-4 text-[13px] lg:justify-end">
              <a className="quiet-link min-h-10" href={EO + row.source} rel="noreferrer" target="_blank">
                Source<span className="sr-only"> for {row.name}</span>
                <ArrowUpRight size={14} aria-hidden />
              </a>
              <a
                className="control"
                href={HUB + "/coverage?player=" + row.id + (row.event ? "&appearance=" + row.event.id : "")}
              >
                Add evidence<span className="sr-only"> for {row.name}</span>
              </a>
            </div>
          </li>
        ))}
      </ul>
      <Pager {...page} onChange={(next) => selectPage(next, change)} />
    </div>
  );
}
