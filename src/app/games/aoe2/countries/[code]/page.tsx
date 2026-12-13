import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { TeamFinishes } from "@/components/aoe2/team-standings";
import { finishesByNation } from "@/lib/aoe2/team-history.server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { asOf } from "@/lib/aoe2/catalog";
import { HUB, number } from "@/lib/aoe2/calendar";
import { countriesPath, countryPath } from "@/lib/aoe2/countries";
import { boardsFor, competitors, countryBySlug } from "@/lib/aoe2/countries.server";
import { countryKey } from "@/lib/aoe2/follow";
import { recentFirst, type Match } from "@/lib/aoe2/series";
import { getArchive } from "@/lib/aoe2/results.server";
import { teamPath } from "@/lib/aoe2/identity";
import { CountryFlag } from "@/components/ui/country-flag";
import { Follow, ScoreToggle } from "@/components/aoe2/follow-controls";
import { CountryLadders } from "@/components/aoe2/country-ladders";
import { RankingTable, SectionHead, Source, Stats } from "@/components/aoe2/elements";
import { SeriesList } from "@/components/aoe2/series-list";

export const dynamicParams = false;
export function generateStaticParams() {
  return Array.from(countryBySlug.keys(), (code) => ({ code }));
}
type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const row = countryBySlug.get((await params).code);
  if (!row) notFound();
  return pageMetadata({
    title: row.name + " · Age of Empires II players and rankings",
    description:
      "Explore " +
      row.name +
      " in Age of Empires II, including tournament profiles and active ranked accounts by game mode.",
    alternates: { canonical: countryPath(row.code) },
    ...(!row.entrants && row.profiles < 5 && { robots: { index: false, follow: true } }),
  });
}

async function recentSeries(ids: Set<number>) {
  if (!ids.size) return [];
  const { scoreSheets, eventMatches } = await getArchive();
  const matches: Match[] = [];
  // Read each event once, including a match between two local players once.
  for (const sheet of scoreSheets.values()) {
    if (!sheet.rows.some((row) => ids.has(row[3]) || ids.has(row[4]))) continue;
    const local = eventMatches(sheet.id).filter((m) => m.date && (ids.has(m.left.id) || ids.has(m.right.id)));
    matches.push(...local.slice(0, 6));
  }
  return matches.sort(recentFirst).slice(0, 6);
}

export default async function Country({ params }: Props) {
  const row = countryBySlug.get((await params).code);
  if (!row) notFound();
  const { code, name, region } = row;
  const people = [...(competitors.get(code) ?? [])].sort(
    (a, b) =>
      (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
      (b.elo ?? 0) - (a.elo ?? 0) ||
      a.name.localeCompare(b.name, "en"),
  );
  const teams = new Map<string, number>();
  for (const p of people) if (p.team) teams.set(p.team, (teams.get(p.team) ?? 0) + 1);
  const matches = await recentSeries(new Set(people.map((p) => p.id)));
  const boards = boardsFor(code);
  const results = HUB + "/results?country=" + code;

  return (
    <>
      <StructuredData subject={{ type: "AdministrativeArea", name, path: countryPath(code) }} />
      <header className="pt-4 pb-5 sm:pt-6 sm:pb-7">
        <a className="quiet-link" href={countriesPath + "?region=" + encodeURIComponent(region)}>
          Countries · {region}
          <ChevronRight size={14} aria-hidden />
        </a>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="page-title flex min-w-0 items-center gap-3">
            <CountryFlag code={code} size="lg" className="!h-[1.875rem] !w-10 sm:!h-9 sm:!w-12" />
            <span className="[overflow-wrap:anywhere]">{name}</span>
          </h1>
          {row.entrants > 0 && <Follow keys={[countryKey(code)]} name={name} />}
        </div>
      </header>
      <div className="country-stats">
        <Stats
          items={[
            ["Tournament players", row.entrants],
            ["Ranked players", row.ranked],
            ["DE accounts", row.profiles],
            ["Active ladders", boards.length],
          ]}
        />
      </div>
      {people.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 lg:hidden">
          <a className="more-link" href="#country-players">
            Players
          </a>
          {!!matches.length && (
            <a className="more-link" href="#country-series">
              Recent series
            </a>
          )}
          {finishesByNation.has(code) && (
            <a className="more-link" href="#team-results">
              National teams
            </a>
          )}
          {!!boards.length && (
            <a className="more-link" href="#country-ladders">
              Ranked ladders
            </a>
          )}
        </div>
      )}
      <div className="split mt-6 sm:mt-8">
        <div className="space-y-9">
          {people.length ? (
            <>
              <section id="country-players" className="scroll-mt-24">
                <SectionHead
                  title="Tournament players"
                  href={HUB + "/players?country=" + code}
                  link={"View all " + number(people.length)}
                />
                <RankingTable players={people.slice(0, 10)} />
                <div className="mt-3">
                  <Source date={asOf} />
                </div>
              </section>
              <TeamFinishes country={code} />
              {!!matches.length && (
                <section id="country-series" className="scroll-mt-24">
                  <SectionHead title="Recent series" href={results} link="All results">
                    <ScoreToggle />
                  </SectionHead>
                  <SeriesList context="feed" matches={matches} />
                </section>
              )}
            </>
          ) : (
            <CountryLadders code={code} boards={boards} />
          )}
        </div>
        <aside className="aside">
          {people.length > 0 && <CountryLadders code={code} boards={boards} />}
          {!!teams.size && (
            <section>
              <h2 className="small-title">Team affiliations</h2>
              {[...teams]
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"))
                .map(([team, count]) => (
                  <a
                    key={team}
                    href={teamPath(team)}
                    className="row-link flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <span className="row-title">{team}</span>
                    <span className="flex items-center gap-2 text-pewter">
                      {count} {count === 1 ? "player" : "players"}
                      <ChevronRight size={15} aria-hidden />
                    </span>
                  </a>
                ))}
            </section>
          )}
          <section>
            <h2 className="small-title">About these records</h2>
            <p className="my-2 text-sm leading-6 text-pewter">
              {people.length
                ? "Results include individual matches by players currently listed here. Flags and teams may have changed since the event."
                : "No player in the tournament index has this country code yet. Help us add a documented player or tournament."}
            </p>
            <p className="mb-3 text-sm leading-6 text-pewter">
              Each source reports its own country. A ladder handle alone cannot establish a tournament identity.
            </p>
            <a className="more-link" href="/studio/players/new">
              Suggest a player →
            </a>
          </section>
        </aside>
      </div>
      <PageNotes page={countryPath(code)} />
    </>
  );
}
