import { ArrowRight, ArrowUpRight, Trophy } from "lucide-react";
import { HUB, number, range } from "@/lib/aoe2/calendar";
import { getCatalogMapBySlug, mapSlugFromName } from "@/lib/maps";
import {
  league,
  leagueFinal,
  leagueDivisionOne,
  leagueReport,
  leagueSeries,
  teamAnchor,
  teamEditions,
  teamHistory,
  teamResultPath,
  teamTitle,
  type TeamEdition,
  type TeamPlace,
} from "@/lib/aoe2/team-history";
import {
  finishesByClub,
  finishesByMember,
  finishesByNation,
  squadMember,
  squadPath,
} from "@/lib/aoe2/team-history.server";
import { CountryFlag } from "@/components/ui/country-flag";
import { SectionHead, Source } from "./elements";
import { ScoreCover, ScoreToggle } from "./follow-controls";
import { LineupMember } from "./lineup-names";
import { GameByGame } from "./team-series";

export function Members({ row, event }: { row: TeamPlace; event: TeamEdition }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
      {row[2].map((id) => {
        const member = squadMember(id);
        return (
          <li key={id} className="max-w-full break-words text-sm leading-7 text-pewter">
            {member.href ? (
              <a
                href={member.href}
                className="inline-block max-w-full decoration-line underline-offset-4 hover:text-amber hover:underline"
              >
                {member.name}
              </a>
            ) : (
              <LineupMember handle={member.name} reference={event.slug + "/" + teamAnchor(event)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Squad({ row }: { row: TeamPlace }) {
  const [, team, , code] = row;
  const href = squadPath(row);
  return (
    <div className="flex items-center gap-2 font-semibold leading-7">
      {code && <CountryFlag code={code} decorative />}
      {href ? (
        <a className="row-title" href={href}>
          {team}
        </a>
      ) : (
        team
      )}
    </div>
  );
}

function Division({ event: e }: { event: TeamEdition }) {
  const count = e.placements.length;
  return (
    <section id={teamAnchor(e)} className="scroll-mt-24">
      <SectionHead title={e.division ? "Division " + e.division : "Team standings"} />
      <p className="mt-1 mb-3 text-sm leading-6 text-pewter">
        {range(e.start, e.end)} · {e.format} · ${number(e.prize)} USD ·{" "}
        {count === e.field ? "All " + count + " teams" : "Top " + count + " teams"}
      </p>
      <ScoreCover label={(e.division ? "Division " + e.division : "team") + " standings"}>
        <ol className="border-t border-line">
          {e.placements.map((row) => (
            <li key={row[1] + "-" + row[2][0]} className="row-link flex items-start gap-2 py-3.5 sm:gap-4">
              <span
                className={
                  "inline-flex min-h-7 w-11 shrink-0 items-center gap-1 text-sm font-semibold tabular-nums " +
                  (row[0] === 1 ? "text-amber" : "text-pewter")
                }
              >
                <span className="sr-only">Place </span>
                {row[0]}
                {row[0] === 1 && <Trophy aria-hidden size={15} />}
              </span>
              <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(130px,35%)_1fr] sm:gap-3">
                <Squad row={row} />
                <Members row={row} event={e} />
              </div>
            </li>
          ))}
        </ol>
      </ScoreCover>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Source href={e.source} date={e.checked}>
          Esports Earnings · Standings
        </Source>
        {e.rules && (
          <a className="more-link" href={e.rules} rel="noreferrer" target="_blank">
            Event format <ArrowUpRight size={14} aria-hidden />
          </a>
        )}
      </div>
    </section>
  );
}

export function TeamStandings({ slug }: { slug: string }) {
  const editions = teamEditions.get(slug);
  const final = slug === leagueFinal;
  if (!editions && !final) return null;
  const first = leagueDivisionOne;
  const sides = first.placements.slice(0, 2);
  return (
    <div className="space-y-4 sm:space-y-7">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <a className="more-link" href={teamHistory}>
            Team event archive <ArrowRight size={15} aria-hidden />
          </a>
          <ScoreToggle />
        </div>
        {!final && (
          <p className="mt-3 text-sm leading-6 text-pewter">
            Lineups may include substitutes.{" "}
            {editions?.[0]?.archive && (
              <a className="underline underline-offset-4 hover:text-amber" href="#rated">
                Jump to rated 1v1s
              </a>
            )}
            {slug === league && (
              <>
                The organizer’s dates above cover the online stage. Division 1 includes the{" "}
                <a
                  className="underline underline-offset-4 hover:text-amber"
                  href={HUB + "/tournaments/" + leagueFinal}
                >
                  LAN final
                </a>
                .
              </>
            )}
          </p>
        )}
      </div>
      {editions?.map((e) => (
        <Division key={e.source} event={e} />
      ))}
      {final && (
        <>
          <section>
            <SectionHead title="Grand final" />
            <p className="mt-2 mb-4 text-sm text-pewter">
              Best of nine · 3v3 · Game times as reported by the community
            </p>
            <GameByGame
              sides={sides.map((row) => row[1])}
              games={leagueSeries.map(([map, duration, side]) => {
                const slug = mapSlugFromName(map);
                const href = getCatalogMapBySlug(slug)?.game === "aoe2" ? "/maps/" + slug : undefined;
                return { map, duration, side, href };
              })}
            />
            <div className="mt-4">
              <Source href={leagueReport} date={first.checked}>
                Community match report
              </Source>
            </div>
          </section>
          <section>
            <SectionHead title="Division 1 lineups" href={teamResultPath(first)} link="Season standings" />
            {sides
              .slice()
              .sort((a, b) => a[1].localeCompare(b[1], "en"))
              .map((row) => (
                <div key={row[1]} className="row-link py-3">
                  <Squad row={row} />
                  <Members row={row} event={first} />
                </div>
              ))}
            <p className="mt-2 mb-1 text-sm leading-6 text-pewter">
              The season roster includes substitutes. It does not identify who played on each map.
            </p>
            <Source href={first.source} date={first.checked}>
              Esports Earnings · Division 1
            </Source>
          </section>
        </>
      )}
    </div>
  );
}

export function TeamFinishes({ player, club, country }: { player?: number; club?: string; country?: string }) {
  const finishes = player
    ? finishesByMember.get(player)
    : club
      ? finishesByClub.get(club)
      : finishesByNation.get(country ?? "");
  if (!finishes?.length) return null;
  return (
    <section className="scroll-mt-24" id="team-results">
      <SectionHead title={country ? "National teams" : "Team results"} href={teamHistory} link="Team archive" />
      <p className="mt-2 mb-3 text-sm leading-6 text-pewter">
        Selected events · Rosters at the time of each competition
      </p>
      <ScoreCover label="team results">
        {finishes.map(({ event, row }) => (
          <div key={event.source + row[1] + "-" + row[2][0]} className="row-link flex items-start gap-3 py-3.5">
            <strong
              className={
                "flex min-h-7 w-11 shrink-0 items-center gap-1 text-sm tabular-nums " +
                (row[0] === 1 ? "text-amber" : "text-pewter")
              }
            >
              <span className="sr-only">Place </span>
              {row[0]}
              {row[0] === 1 && <Trophy size={14} aria-hidden />}
            </strong>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <a className="row-title inline-block leading-7" href={teamResultPath(event)}>
                  {teamTitle(event)}
                </a>
                <span className="text-[13px] text-pewter">{range(event.start, event.end)}</span>
              </div>
              {player ? (
                <Squad row={row} />
              ) : (
                <>
                  <p className="my-1 text-xs text-pewter">
                    {row[1]} · {event.format}
                  </p>
                  <Members row={row} event={event} />
                </>
              )}
            </div>
          </div>
        ))}
      </ScoreCover>
    </section>
  );
}
