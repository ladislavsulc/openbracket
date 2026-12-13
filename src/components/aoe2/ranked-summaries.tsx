import { ArrowRight } from "lucide-react";
import { HUB, number } from "@/lib/aoe2/calendar";
import { civPath } from "@/lib/aoe2/identity";
import { mapActivity } from "@/lib/aoe2/map-activity";
import { releases } from "@/lib/aoe2/news";
import {
  teamStats,
  teamStatsPath,
  leadersFor,
  rate,
  stats,
  statsDates,
  statsLink,
  summaryFor,
} from "@/lib/aoe2/stats";
import { SectionHead } from "./elements";

export function CivilizationStats({ name }: { name: string }) {
  const score = summaryFor(name);
  if (!score) return null;
  const [sides, wins] = teamStats.summaries[stats.civs.indexOf(name)];
  return (
    <section>
      <SectionHead title="Ranked 1v1" href={statsLink(name)} link="Matchups" />
      <p className="mt-1.5 text-[13px] text-pewter">Random Map · {statsDates()}</p>
      <dl className="my-4 grid grid-cols-3 gap-3 tabular-nums">
        {[
          ["Win rate", rate(score.wins, score.games)],
          ["Games", number(score.games)],
          ["Usage", rate(score.picks, 2 * stats.games)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="table-label mb-1">{label}</dt>
            <dd className="text-xl font-semibold text-chalk">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[13px] leading-5 text-pewter">
        {number(score.wins)} wins · {number(score.losses)} losses, excluding mirrors. Usage counts both slots in
        every game.
      </p>
      <a
        className="mt-4 flex flex-wrap items-center justify-between gap-1 border-t border-line pt-3 text-sm hover:underline"
        href={teamStatsPath + "?" + new URLSearchParams({ civ: name })}
      >
        <span className="font-medium text-amber">Team pairings →</span>
        <span className="text-pewter">
          {sides < 10 ? "Small sample" : rate(wins, sides) + " wins"} · {number(sides)} teams
        </span>
      </a>
    </section>
  );
}

export function MapActivity({ name }: { name: string }) {
  const { id, family, team, solo, lobby } = mapActivity(name);
  if (!id) return null;
  const notes = releases.filter((r) => r.maps.includes(name));
  const q = "?" + new URLSearchParams({ map: name });
  const metrics = [
    { label: "Ranked 1v1", n: solo, href: statsLink(name, "map") },
    { label: "Ranked teams", n: team, href: teamStatsPath + q },
    { label: "Unranked", n: lobby, href: "" },
  ].filter((m) => m.n > 0);
  return (
    <section aria-label="Recent map activity" className="mt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-chalk">Recent games</h2>
        <span className="text-sm text-pewter">{statsDates()}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {metrics.map(({ label, n, href }) => (
          <div key={label} className="min-w-[8rem] flex-1 border-l-2 border-line py-1 pl-3">
            <p className="text-xs text-pewter">{label}</p>
            <p className="mt-1 text-xl font-semibold text-chalk tabular-nums">{number(n)}</p>
            {href && (
              <a className="mt-1 inline-block text-[13px] text-amber hover:underline" href={href}>
                {label === "Ranked 1v1" ? "1v1 breakdown" : "Team breakdown"} →
              </a>
            )}
          </div>
        ))}
        {!metrics.length && <p className="text-sm text-pewter">No qualifying games in this period.</p>}
        {!!notes.length && (
          <div className="min-w-[8rem] flex-1 border-l-2 border-line py-1 pl-3">
            <p className="text-xs text-pewter">Latest map mention</p>
            <p className="mt-1 text-xl font-semibold text-chalk tabular-nums">{notes[0].version}</p>
            <a className="mt-1 inline-block text-[13px] text-amber hover:underline" href={HUB + "/updates" + q}>
              Patch notes ({notes.length}) →
            </a>
          </div>
        )}
      </div>
      <p className="mt-4 text-xs leading-5 text-pewter">
        {family} · {id} · Public Random Map games of at least two minutes. Lobby settings vary.{" "}
        <a className="underline underline-offset-4 hover:text-chalk" href={HUB + "/coverage"}>
          Data sources
        </a>
      </p>
    </section>
  );
}

export function MapStats({ name }: { name: string }) {
  const data = leadersFor(name);
  if (!data) return null;
  if (data.count < 100)
    return (
      <p className="mt-6 text-sm text-pewter">
        Ranked 1v1 · {statsDates()} · {number(data.count)} qualifying {data.count === 1 ? "game" : "games"}. We
        need 100 games to rank civilizations on {name}.{" "}
        <a className="text-amber underline underline-offset-4" href={statsLink(name, "map")}>
          View sample →
        </a>
      </p>
    );
  return (
    <section
      aria-label="Ranked map statistics"
      className="mt-8 border-y border-line py-6 lg:flex lg:items-center lg:gap-10"
    >
      <div className="mb-5 lg:mb-0 lg:w-1/3">
        <h2 className="font-display text-xl font-semibold text-chalk">Most played on {name}</h2>
        <p className="mt-1 text-[13px] text-pewter">
          {number(data.count)} ranked 1v1 games · {statsDates()}
        </p>
        <a
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-amber hover:underline"
          href={statsLink(name, "map")}
        >
          All civilization stats <ArrowRight size={15} aria-hidden />
        </a>
      </div>
      <ol className="grid min-w-0 flex-1 gap-4 sm:grid-cols-3 sm:gap-6">
        {data.leaders.map(({ name: civ, picks, wins, games }, i) => (
          <li key={civ} className="min-w-0">
            <a
              className="flex items-center gap-2 font-semibold text-chalk hover:text-amber"
              href={civPath(civ)}
            >
              <span className="font-mono text-sm text-amber">{i + 1}</span> {civ}
            </a>
            <p className="mt-0.5 text-[13px] text-pewter">
              {rate(picks, 2 * data.count)} usage · {rate(wins, games)} wins
            </p>
            <p className="text-[13px] text-pewter">{number(games)} non-mirror games</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
