import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { TeamStandings } from "@/components/aoe2/team-standings";
import { seriesByEvent, seriesPath } from "@/lib/aoe2/tournament-series";
import { Follow, ScoreCover } from "@/components/aoe2/follow-controls";
import { eventKeys } from "@/lib/aoe2/follow";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowUpRight, ChevronRight, Trophy } from "lucide-react";
import { asOf, byEvent, byPlayer, events, numericRecord, type Competitor } from "@/lib/aoe2/catalog";
import { archiveEvent } from "@/lib/aoe2/identity";
import { archiveEntry, resultCoverage, EO, HUB } from "@/lib/aoe2/calendar";
import { getArchive } from "@/lib/aoe2/results.server";
import { CurrentScores } from "@/components/aoe2/current-scores";
import { PlayerName, RankingTable, SectionHead, Source, Stats } from "@/components/aoe2/elements";
import { byListing, listingByArchive, listingPath, noticePages } from "@/lib/aoe2/listings";
import { Announcement } from "@/components/aoe2/announcement";
import { EventMark } from "@/components/aoe2/event-row";
import { EventDates } from "@/components/aoe2/current-records";
import { EventActions } from "@/components/aoe2/local-links";

export const dynamicParams = false;
export function generateStaticParams() {
  return [...events.map(({ id }) => ({ id: String(id) })), ...noticePages.map((item) => ({ id: item.slug }))];
}

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = byListing.get(id);
  if (item)
    return pageMetadata({
      title: item.name + " · AoE2 event",
      description:
        [item.name, item.format, item.host, item.location].filter(Boolean).join(" · ") +
        ". Find the announced dates and event source.",
      alternates: { canonical: listingPath(item) },
    });
  const event = numericRecord(byEvent, id);
  if (!event) notFound();
  return pageMetadata({
    title:
      (listingByArchive.get(event.id)?.kind === "team" ? listingByArchive.get(event.id)!.name : event.name) +
      " · AoE2 tournament",
    description:
      "Dates, player profiles and sources for " + event.name + " in the Age of Empires II tournament archive.",
    alternates: { canonical: archiveEvent(event.id) },
    ...(event.emptyRecord && { robots: { index: false, follow: true } }),
  });
}

export default async function ArchiveTournament({ params }: Props) {
  const { id } = await params;
  const notice = byListing.get(id);
  if (notice && !notice.archive)
    return (
      <>
        <StructuredData
          subject={{
            type: "SportsEvent",
            path: listingPath(notice),
            name: notice.name,
            start: notice.start,
            end: notice.end,
          }}
        />
        <Announcement item={notice} />
        <PageNotes page={listingPath(notice)} />
      </>
    );
  const e = numericRecord(byEvent, id);
  if (!e) notFound();
  if (e.emptyRecord) {
    const target = e.emptyRecord.target && byEvent.get(e.emptyRecord.target);
    return (
      <section className="my-8 max-w-2xl space-y-4">
        <a className="quiet-link" href={HUB + "/tournaments"}>
          Tournament archive <ChevronRight size={14} aria-hidden />
        </a>
        <h1 className="page-title">{e.name}</h1>
        <p className="leading-7 text-pewter">
          This source record has no participants or results. We’ve left it out of the tournament calendar.
        </p>
        {target && (
          <a className="control primary" href={archiveEvent(target.id)}>
            Open {target.name} <ChevronRight size={16} aria-hidden />
          </a>
        )}
        <div>
          <Source href={EO + e.path} date={e.checked}>
            Original source record
          </Source>
        </div>
        <a className="more-link" href={HUB + "/coverage?event=" + e.id}>
          Report a correction →
        </a>
      </section>
    );
  }
  const onlyStandings = e.placement === "standings";
  const players = e.roster
    .map((id) => byPlayer.get(id))
    .filter((p): p is Competitor => !!p)
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const linked = listingByArchive.get(e.id);
  const mixed = linked?.kind === "team";
  const segment = mixed || e.placement === "team";
  const series = seriesByEvent.get(e.id);
  const source = EO + e.path;
  const differentPrize = !!linked?.prize && !!e.prize && e.prize !== linked.prize;
  const { eventMatches, ongoing, scoreSheets } = await getArchive();
  const sheet = scoreSheets.get(e.id);
  const heldDates =
    sheet?.heldFields?.flatMap((item) => {
      if (!item.date) return [];
      const row = sheet.rows[item.row];
      return [{ day: item.date, a: byPlayer.get(row[3])?.name, b: byPlayer.get(row[4])?.name }];
    }) ?? [];
  const matches = eventMatches(e.id);
  const active = ongoing.filter((row) => row.id === e.id);
  const finalists = e.podium?.map((id) => (id ? byPlayer.get(id) : null)) ?? [];
  return (
    <>
      <StructuredData
        subject={{
          type: "SportsEvent",
          name: mixed ? linked.name : e.name,
          path: archiveEvent(e.id),
          source: mixed ? undefined : source,
          start: mixed ? linked.start : e.start,
          end: mixed ? linked.end : e.end,
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 sm:mt-5">
        <a className={"quiet-link" + (series ? " max-sm:!hidden" : "")} href={HUB + "/tournaments"}>
          Tournament archive <ChevronRight size={14} aria-hidden />
        </a>
        {series && (
          <a className="quiet-link" href={seriesPath(series.slug)}>
            {series.name} series <ChevronRight size={14} aria-hidden />
          </a>
        )}
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3 pt-1.5 pb-3.5 sm:gap-4 sm:pt-3 sm:pb-6">
        <div className="flex max-w-3xl min-w-0 items-center gap-4">
          <div className="hidden sm:block">
            <EventMark row={archiveEntry(e)} size={76} />
          </div>
          <div>
            <h1 className="page-title">{mixed ? linked.name : e.name}</h1>
            {segment && <span className="table-label">Rated 1v1 segment</span>}
            <EventDates
              initial={{
                id: e.id,
                start: e.start,
                end: e.end,
                name: e.name,
                path: e.path,
                listedEnd: e.listedEnd,
                firstSeries: e.firstSeries,
                lastSeries: e.lastSeries,
                evidence: e.evidence,
              }}
              asOf={asOf}
            />
          </div>
        </div>
        <div className="event-actions flex flex-wrap gap-2">
          <Follow
            keys={eventKeys({ eloId: e.id, listing: linked?.slug, slug: linked?.native })}
            name={e.name}
          />
          {!segment && <EventActions id={e.id} name={e.name} start={e.start} />}
        </div>
      </header>
      <div className="event-stats">
        <Stats
          items={[
            [
              onlyStandings ? "Known finishers" : segment ? "1v1 players" : "Players",
              e.checked ? players.length : null,
            ],
            [onlyStandings ? "Rated series" : segment ? "1v1 series" : "Series", e.series],
            ...(!onlyStandings && e.games != null ? [["Games", e.games] as [string, number]] : []),
            ...(e.prize
              ? [
                  [differentPrize ? "1v1 prize" : "Prize pool", "$" + e.prize.toLocaleString("en-US")] as [
                    string,
                    string,
                  ],
                ]
              : []),
          ]}
        />
      </div>
      {heldDates.length > 0 && (
        <details className="mt-3 rounded-lg border border-line bg-elevated p-3 text-sm text-pewter">
          <summary className="cursor-pointer font-medium text-chalk">
            {heldDates.length === 1
              ? "One series date needs review"
              : heldDates.length + " series dates need review"}
          </summary>
          <p className="my-2">
            These dates fall more than 90 days outside the listed event. We kept each pairing in the event and
            left its match day open.
          </p>
          <ul className="list-inside list-disc">
            {heldDates.map((item, i) => (
              <li key={i}>
                {item.a} vs {item.b} · Source date <time dateTime={item.day}>{item.day}</time>
              </li>
            ))}
          </ul>
        </details>
      )}
      {(!!active.length || (e.state && e.state !== "done_full" && resultCoverage(e) !== "Recorded series")) && (
        <p className="mt-2 text-xs leading-5 text-pewter">
          {resultCoverage(e)}
          {!!active.length && " · Counts as of the last release"}
        </p>
      )}
      <div className="split mt-2 sm:mt-8">
        <div className="space-y-9">
          {mixed && <TeamStandings slug={linked.slug} />}
          {e.id === 102 && (
            <p className="mt-4 text-sm leading-6 text-pewter">
              This team tournament also included 2v2 games. The archive covers the rated 1v1 matches only.{" "}
              <a
                className="text-amber underline underline-offset-2"
                href="https://www.youtube.com/watch?v=PTkXviHJHW8"
                rel="noreferrer"
              >
                Watch a 2v2 group match
              </a>
            </p>
          )}
          {segment && (
            <h2 className="section-title mb-2 scroll-mt-24" id="rated">
              Rated 1v1 matches
            </h2>
          )}
          {!onlyStandings && <CurrentScores initial={matches} sources={active} />}
          <section>
            <SectionHead
              title={onlyStandings ? "Known finishers" : segment ? "1v1 participants" : "Participants"}
            />
            {players.length ? (
              <>
                <p className="mt-2 text-sm leading-6 text-pewter">
                  {onlyStandings
                    ? "These are the players in the payout table. Other participants and individual scores are unknown."
                    : "Listed alphabetically. Ratings and teams reflect the latest index, independent of event placement."}
                </p>
                <RankingTable players={players} />
              </>
            ) : (
              <p className="mt-3 text-sm text-pewter">
                No participant list is available yet. Check the tournament source for updates.
              </p>
            )}
          </section>
        </div>
        <aside className="aside">
          {e.placement === "conflict" && (
            <section>
              <h2 className="small-title mb-2">Standings under review</h2>
              <p className="text-sm leading-6 text-pewter">
                The reported placements and the score sheet disagree. We’ve left this result out of title
                counts.
              </p>
              <a className="more-link mt-2" href={HUB + "/coverage?event=" + e.id}>
                Submit a source →
              </a>
            </section>
          )}
          {finalists[0] && (
            <ScoreCover label="final standings">
              <section>
                <h2 className="small-title mb-2">
                  <Trophy className="text-amber" size={18} aria-hidden />
                  {e.placement === "final" ? "Championship series" : "Final standings"}
                </h2>
                {finalists.map(
                  (player, index) =>
                    player && (
                      <div className="row-link flex items-center justify-between gap-3 py-3" key={index}>
                        <PlayerName player={player} />
                        <span className="table-label shrink-0">
                          {["Winner", "Runner-up", "3rd", "4th"][index] ?? "Place " + (index + 1)}
                        </span>
                      </div>
                    ),
                )}
                {e.evidence && (
                  <div className="mt-2 space-y-2 text-xs leading-5 text-pewter">
                    {!onlyStandings && (
                      <p>The recorded final and the independent standings agree on the winner and runner-up.</p>
                    )}
                    {!onlyStandings && e.evidence.note && <p>{e.evidence.note}</p>}
                    <Source href={e.evidence.url} date={e.evidence.checked}>
                      {e.evidence.source} · Placements
                    </Source>
                  </div>
                )}
                {e.placement === "final" && (
                  <p className="mt-2 text-xs leading-5 text-pewter">
                    Based on the recorded final. Separate placements were not published.
                  </p>
                )}
              </section>
            </ScoreCover>
          )}
          <section>
            <h2 className="small-title mb-2">Results & sources</h2>
            <p className="mb-3 text-sm leading-6 text-pewter">
              {matches.length
                ? "Scores count rated games. A bracket advantage or an excluded game can change the official score. Select a series to see rating changes."
                : "Visit the tournament source for game scores and match history."}
            </p>
            {differentPrize && (
              <p className="mb-3 text-sm leading-6 text-pewter">
                {linked.sourceName} lists ${linked.prize!.toLocaleString("en-US")} for the event. The 1v1
                archive lists ${e.prize!.toLocaleString("en-US")}. The figures are shown separately.
              </p>
            )}
            <a className="control mb-3" href={source} rel="noreferrer" target="_blank">
              View source <ArrowUpRight size={16} />
            </a>
            <p className="mb-1 text-[13px] text-pewter">Coverage · {resultCoverage(e)}</p>
            {onlyStandings && e.evidence && (
              <Source date={e.evidence.checked} href={e.evidence.url}>
                Payout table
              </Source>
            )}
            {e.resultsChecked && (
              <Source date={e.resultsChecked} href={source}>
                {onlyStandings ? "Rating archive" : "Score table"}
              </Source>
            )}
            {linked && (
              <Source date={linked.checked} href={linked.source}>
                {linked.sourceName} event listing
              </Source>
            )}
            {!onlyStandings && (
              <Source date={e.checked} href={source}>
                Tournament roster
              </Source>
            )}
          </section>
          <section className="border-t border-line pt-5">
            <h2 className="small-title mb-1">Missing an event detail?</h2>
            <a className="more-link" href={HUB + "/coverage?event=" + e.id}>
              Suggest a correction →
            </a>
          </section>
        </aside>
      </div>
      <PageNotes page={archiveEvent(e.id)} />
    </>
  );
}
