import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { Members, Squad } from "@/components/aoe2/team-standings";
import { teamArchived, teamResultPath, teamTitle, type TeamEdition } from "@/lib/aoe2/team-history";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight, Trophy } from "lucide-react";
import { seriesBySlug, seriesIndex, seriesPath, tournamentSeries } from "@/lib/aoe2/tournament-series";
import { seriesKey } from "@/lib/aoe2/follow";
import { HUB, number, range } from "@/lib/aoe2/calendar";
import { asOf, byPlayer, type Competition } from "@/lib/aoe2/catalog";
import { editions } from "@/lib/aoe2/editions.server";
import { archiveEvent } from "@/lib/aoe2/identity";
import { listingPath } from "@/lib/aoe2/listings";
import { PageHead, PlayerName, SectionHead, Source, Stats } from "@/components/aoe2/elements";
import { Follow, ScoreCover, ScoreToggle } from "@/components/aoe2/follow-controls";
import { History } from "@/components/aoe2/history";

export const dynamicParams = false;
export function generateStaticParams() {
  return tournamentSeries.map(({ slug }) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const group = seriesBySlug.get((await params).slug);
  if (!group) notFound();
  return pageMetadata({
    title: group.name + " · AoE2 tournament history",
    alternates: { canonical: seriesPath(group.slug) },
    description: group.name + " in Age of Empires II. Main events, competitors, results and past winners.",
  });
}

function TeamSeason({ event: e, rated }: { event: TeamEdition; rated?: number }) {
  const title = teamTitle(e);
  return (
    <li className="border-b border-line py-5">
      <a
        className="group flex items-center justify-between gap-3 hover:text-amber"
        href={teamResultPath(e).split("#")[0]}
      >
        <div className="min-w-0">
          <time dateTime={e.start} className="mb-1 block text-[13px] text-pewter tabular-nums">
            {range(e.start, e.end)}
          </time>
          <h3 className="font-display text-xl leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">
            {title}
          </h3>
          <p className="mt-1 text-[13px] text-pewter">
            {e.format} · {e.placements.length} listed teams · ${number(e.prize)} USD
          </p>
        </div>
        <ChevronRight className="shrink-0 text-meta group-hover:text-amber" size={18} aria-hidden />
      </a>
      <ScoreCover label={e.start.slice(0, 4) + " teams"}>
        <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          {e.placements.slice(0, 2).map((row, i) => (
            <div className="min-w-0" key={i}>
              <div className="table-label mb-1 flex items-center gap-1">
                {i ? (
                  "Runner-up"
                ) : (
                  <>
                    <Trophy className="text-amber" size={14} aria-hidden /> Winner
                  </>
                )}
              </div>
              <Squad row={row} />
              {row[2].length > 7 ? (
                <details>
                  <summary className="py-2 text-pewter">{row[2].length} players</summary>
                  <Members row={row} event={e} />
                </details>
              ) : (
                <Members row={row} event={e} />
              )}
            </div>
          ))}
        </div>
      </ScoreCover>
      <div className="mt-2 flex flex-wrap gap-x-4 text-[13px]">
        <a href={teamResultPath(e)} className="more-link">
          Team standings <ArrowRight size={14} aria-hidden />
        </a>
        {rated ? (
          <a href={teamResultPath(e).split("#")[0] + "#rated"} className="quiet-link">
            Rated 1v1 results ({number(rated)})
          </a>
        ) : null}
      </div>
    </li>
  );
}

function MainEvent({ event: e }: { event: Competition }) {
  const team = teamArchived.get(e.id);
  const results = e.outcomes ?? e.recorded;
  if (team) return <TeamSeason event={team} rated={results} />;
  const [winner, runner] = (e.podium ?? []).map((id) => (id ? byPlayer.get(id) : null));
  const details = [
    e.roster.length ? number(e.roster.length) + " players" : "",
    results ? number(results) + " results" : "",
    e.prize ? "$" + number(e.prize) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className="border-b border-line py-5">
      <a className="group flex items-center justify-between gap-3 hover:text-amber" href={archiveEvent(e.id)}>
        <div className="min-w-0">
          <time dateTime={e.start} className="mb-1 block text-[13px] text-pewter tabular-nums">
            {range(e.start, e.end)}
          </time>
          <h3 className="font-display text-xl leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">
            {e.name}
          </h3>
          {details && <p className="mt-1 text-[13px] text-pewter">{details}</p>}
        </div>
        <ChevronRight className="shrink-0 text-meta group-hover:text-amber" size={18} aria-hidden />
      </a>
      {winner && (
        <ScoreCover label={e.start.slice(0, 4) + " placements"}>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="min-w-0">
              <span className="table-label mb-1.5 flex items-center gap-1 text-amber">
                <Trophy size={13} aria-hidden /> Winner
              </span>
              <PlayerName player={winner} flag={false} />
            </div>
            {runner && (
              <div className="min-w-0">
                <span className="table-label mb-1.5 block">Runner-up</span>
                <PlayerName player={runner} flag={false} />
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px] text-pewter">
            <span>
              {e.placement === "final"
                ? "From the recorded final"
                : e.evidence
                  ? "Checked with " + e.evidence.source
                  : "Published placements"}
            </span>
            {runner && (
              <a className="more-link" href={HUB + "/players/compare?a=" + winner.id + "&b=" + runner.id}>
                Head to head <ArrowRight size={14} aria-hidden />
              </a>
            )}
          </div>
        </ScoreCover>
      )}
      {e.placement === "conflict" && <p className="mt-2 text-sm text-amber">Placements under review</p>}
    </li>
  );
}

export default async function SeriesPage({ params }: Props) {
  const s = seriesBySlug.get((await params).slug);
  if (!s) notFound();
  const { main, related, competitors, series, dates, winners, notices, teamMains, teamOther, lineups } =
    editions(s);
  const leaders = [...winners].sort((a, b) => b[1] - a[1]);
  return (
    <>
      <StructuredData subject={{ type: "EventSeries", name: s.name, path: seriesPath(s.slug) }} />
      <PageHead
        title={s.name}
        back={[seriesIndex, "Tournament series"]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Follow keys={[seriesKey(s.slug)]} name={s.name} />
            <ScoreToggle />
          </div>
        }
      >
        {s.note ??
          "Explore recorded editions of " +
            s.name +
            " in Age of Empires II. Select an event for its roster, scores and sources."}
      </PageHead>
      <Stats
        items={[
          ["Main events", main.length + teamMains.length],
          ["Other events", related.length + teamOther.length],
          ["Linked players", competitors.size || null],
          lineups ? ["Team lineups", lineups] : ["Series results", series || null],
          ["Years", dates[0] === dates.at(-1) ? dates[0] : dates[0] + "–" + dates.at(-1)],
        ]}
      />
      <div className="split mt-8">
        <div className="min-w-0 space-y-9">
          {notices.length > 0 && (
            <section>
              <SectionHead title="Announcements" />
              {notices.map((item) => (
                <a
                  className="row-link flex flex-wrap items-center justify-between gap-2 py-4 text-sm"
                  href={listingPath(item)}
                  key={item.slug}
                >
                  <span className="row-title text-base">{item.name}</span>
                  <span className="flex items-center gap-1 text-pewter">
                    {range(item.start, item.end)}
                    <ChevronRight size={14} aria-hidden />
                  </span>
                </a>
              ))}
            </section>
          )}
          <section>
            <SectionHead title="Main events">
              {related.length > 0 && (
                <a className="more-link" href="#related">
                  Other events ↓
                </a>
              )}
            </SectionHead>
            <ol>
              {[...teamMains, ...main]
                .sort((a, b) => b.start.localeCompare(a.start))
                .map((event) =>
                  "id" in event ? (
                    <MainEvent event={event} key={event.id} />
                  ) : (
                    <TeamSeason key={event.slug} event={event} />
                  ),
                )}
            </ol>
          </section>
          {teamOther.length > 0 && (
            <section>
              <SectionHead title="Related team events" />
              <ol>
                {teamOther.map((event) => (
                  <TeamSeason key={event.slug} event={event} />
                ))}
              </ol>
            </section>
          )}
          {related.length > 0 && (
            <div id="related" className="scroll-mt-24">
              <History
                title="Other events"
                events={related.map(({ name, id, start, end }) => ({ name, id, start, end }))}
              />
            </div>
          )}
        </div>
        <aside className="aside">
          {leaders.length > 0 && (
            <ScoreCover label="past winners">
              <section>
                <h2 className="small-title mb-2">Main event winners</h2>
                {leaders.map(([id, n]) => (
                  <div key={id} className="row-link flex items-center justify-between gap-2 py-3 text-sm">
                    <PlayerName player={byPlayer.get(id)!} />
                    <span className="shrink-0 font-mono text-amber">
                      {n} {n === 1 ? "win" : "wins"}
                    </span>
                  </div>
                ))}
              </section>
            </ScoreCover>
          )}
          <section>
            <h2 className="small-title mb-3">How we count results</h2>
            <p className="mb-3 text-sm leading-6 text-pewter">
              We count the main events listed here. A finish comes from published placements or a single
              decisive championship series. We omit conflicting finishes, other divisions and qualifiers.
            </p>
            {lineups > 0 && (
              <p className="mb-3 text-sm leading-6 text-pewter">
                Team wins belong to the listed squads. Linked players count distinct tournament IDs. Unconfirmed
                names stay in the lineups.
              </p>
            )}
            <p className="mb-3 text-sm leading-6 text-pewter">
              Early editions and matches can be missing. Each event links to its source.
            </p>
            {main.length + related.length > 0 && <Source date={asOf} />}
            <a className="more-link mt-3" href={HUB + "/coverage"}>
              Report a missing edition <ArrowRight size={14} />
            </a>
          </section>
        </aside>
      </div>
      <PageNotes page={seriesPath(s.slug)} />
    </>
  );
}
