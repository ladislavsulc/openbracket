"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { number } from "@/lib/aoe2/calendar";
import { civPath, slugifyName } from "@/lib/aoe2/identity";
import {
  getForm,
  rate,
  stats,
  teamStats,
  teamStatsPath,
  statsDates,
  statsPath,
  type RecentForm,
} from "@/lib/aoe2/stats";

export function PlayerForm({ profile, team = false }: { profile: number; team?: boolean }) {
  const [results, set] = useState<RecentForm | null>();
  const [failed, fail] = useState(false);
  async function load() {
    fail(false);
    try {
      set(await getForm(profile, team));
    } catch {
      fail(true);
    }
  }
  return (
    <details
      className="group border-y border-line py-1.5 text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open && results === undefined) void load();
      }}
    >
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 font-medium text-chalk hover:text-amber [&::-webkit-details-marker]:hidden">
        <ChevronDown size={16} aria-hidden className="group-open:rotate-180" />
        Recent civilizations and maps{" "}
        <span className="text-[13px] font-normal text-pewter">{statsDates()}</span>
      </summary>
      {failed ? (
        <p className="py-2 text-pewter" role="alert">
          Couldn’t load the account breakdown.{" "}
          <button className="more-link" onClick={load}>
            Retry
          </button>
        </p>
      ) : results === null ? (
        <p className="py-2 text-pewter">No qualifying games in this period.</p>
      ) : !results ? (
        <p className="py-2 text-pewter" role="status">
          Loading recent games…
        </p>
      ) : (
        <div className="mt-2 mb-4">
          <p>
            {number(results[1])} qualifying {results[1] === 1 ? "game" : "games"} · {number(results[2])} W –{" "}
            {number(results[1] - results[2])} L · {rate(results[2], results[1])} wins
          </p>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:gap-10">
            {(["Civilizations", "Maps"] as const).map((label, i) => (
              <div key={label}>
                <h3 className="table-label">Most played · {label}</h3>
                {(i ? results[4] : results[3]).map(([id, total, wins]) => {
                  const name = i ? (team ? teamStats : stats).mapNames[id] : stats.civs[id];
                  return (
                    <a
                      key={id}
                      href={i ? "/maps/" + slugifyName(name) : civPath(name)}
                      className="row-link flex min-h-11 items-center gap-2 text-[13px] hover:text-amber"
                    >
                      <span className="min-w-0 flex-1 font-medium">{name}</span>
                      <span className="text-pewter tabular-nums">
                        {number(total)} {total === 1 ? "game" : "games"}
                      </span>
                      <span className="w-[5.5rem] text-right tabular-nums">{rate(wins, total)} wins</span>
                    </a>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-pewter">
            {team ? "Results include each team game you played." : "Player records include mirror games."}{" "}
            <a className="text-amber underline underline-offset-4" href={team ? teamStatsPath : statsPath}>
              How games qualify →
            </a>
          </p>
        </div>
      )}
    </details>
  );
}
