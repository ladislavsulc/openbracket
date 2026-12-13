import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { TeamFinishes } from "@/components/aoe2/team-standings";
import { finishesByMember } from "@/lib/aoe2/team-history.server";
import { LinkedRatings } from "@/components/aoe2/linked-ratings";
import { accountsByElo } from "@/lib/aoe2/accounts";
import { Follow } from "@/components/aoe2/follow-controls";
import { playerRef } from "@/lib/aoe2/follow";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeftRight, ChevronRight, Pencil } from "lucide-react";
import { appearances, asOf, byPlayer, numericRecord, players, teams } from "@/lib/aoe2/catalog";
import { aliasesOf, archiveProfile, slugifyName, teamPath } from "@/lib/aoe2/identity";
import { HUB } from "@/lib/aoe2/calendar";
import { getArchive } from "@/lib/aoe2/results.server";
import { RatingTrend } from "@/components/aoe2/rating-trend";
import { PlayerCareer } from "@/components/aoe2/player-career";
import { appearancesInFinals, playerAppearance } from "@/lib/aoe2/editions.server";
import { ProfileDetails } from "@/components/aoe2/current-records";
import { PlayerFace, PlayerName } from "@/components/aoe2/elements";
import { ProfileLinks } from "@/components/aoe2/local-links";

export const dynamicParams = false;
export function generateStaticParams() {
  return players.map(({ id }) => ({ id: String(id) }));
}

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const player = numericRecord(byPlayer, (await params).id);
  if (!player) notFound();
  return pageMetadata({
    title: player.name + " · AoE2 tournament profile",
    description:
      player.name +
      " in Age of Empires II. Tournament Elo, peak rating, team and recorded 1v1 tournament appearances.",
    alternates: { canonical: archiveProfile(player.id) },
  });
}

export default async function ArchivePlayer({ params }: Props) {
  const p = numericRecord(byPlayer, (await params).id);
  if (!p) notFound();
  const { archive, ongoing, playerMatches, standings } = await getArchive();
  const matches = playerMatches(p.id);
  const active = ongoing.filter((source) => source.people.some((player) => player.id === p.id));
  const weekly = standings.get(p.id);
  const entered = appearances.get(p.id) ?? [];
  const finishes = appearancesInFinals(p.id, entered).map(({ event, won, series }) => ({
    id: event.id,
    year: event.end.slice(0, 4),
    name: event.name,
    won,
    series: series.slug,
    fromFinal: event.placement === "final",
  }));
  const account = accountsByElo.get(p.id);
  const history = entered.map((e) => playerAppearance(e, p.id));
  const teammates = p.team ? (teams.get(slugifyName(p.team))?.players.filter((t) => t.id !== p.id) ?? []) : [];
  return (
    <>
      <StructuredData
        subject={{
          type: "Person",
          name: p.name,
          path: archiveProfile(p.id),
          aliases: aliasesOf(p),
          source: "https://aoe-elo.com" + p.path,
        }}
      />
      <a className="quiet-link mt-4 max-sm:hidden!" href={HUB + "/players"}>
        Players & rankings <ChevronRight size={14} aria-hidden />
      </a>
      <header className="player-profile-head flex flex-wrap items-center justify-between gap-3 pt-4 pb-4 sm:gap-5 sm:pb-6">
        <div className="flex min-w-0 items-center gap-4">
          <PlayerFace player={p} size={80} />
          <div className="min-w-0">
            <h1 className="page-title">{p.name}</h1>
          </div>
        </div>
        <div className="player-profile-actions flex flex-wrap gap-2">
          <Follow keys={[playerRef(p.id)]} name={p.name} />
          <a className="control" href={HUB + "/players/compare?a=" + p.id}>
            <ArrowLeftRight size={16} aria-hidden />
            <span>
              Compare<span className="max-sm:sr-only"> players</span>
            </span>
          </a>
          <a className="control" href={"/studio/players/new?elo=" + p.id}>
            <Pencil size={15} aria-hidden />
            <span>
              Suggest <span className="max-sm:sr-only">profile </span>edit
            </span>
          </a>
        </div>
      </header>
      <ProfileDetails
        account={account?.profile}
        initial={p}
        linked={history.length}
        asOf={asOf}
        latestResult={matches.find((m) => m.date)?.date}
      />
      <div className="split mt-4 sm:mt-8">
        <div className="space-y-9">
          <PlayerCareer
            id={p.id}
            name={p.name}
            initial={matches}
            sources={active}
            events={history}
            finishes={finishes}
          />
          <TeamFinishes player={p.id} />
        </div>
        <aside className="aside">
          {weekly && archive.weeklyChecked && (
            <RatingTrend data={weekly} checked={archive.weeklyChecked.slice(0, 10)} />
          )}
          {finishesByMember.has(p.id) && (
            <a className="more-link" href="#team-results">
              Team results and lineups →
            </a>
          )}
          <LinkedRatings id={p.id} />
          <ProfileLinks id={p.id} linked={account?.profile} />
          {!!teammates.length && p.team && (
            <section>
              <h2 className="small-title mb-3">Also on {p.team}</h2>
              {teammates.slice(0, 5).map((t) => (
                <div key={t.id} className="row-link flex items-center justify-between gap-2 py-2 text-sm">
                  <PlayerName player={t} />
                  <span className="font-mono text-amber">{t.elo}</span>
                </div>
              ))}
              <a className="more-link mt-1" href={teamPath(p.team)}>
                Full team roster →
              </a>
            </section>
          )}
          <section className="text-sm leading-6 text-pewter">
            <h2 className="small-title mb-2 text-chalk">About these ratings</h2>
            <p className="mb-3">
              Elo comes from recorded 1v1 tournament games. Historical results stay visible when a player drops
              out of the active ranking. Some events have partial rosters.
            </p>
            <p className="text-xs">
              Team and event links reflect the {asOf} archive. Match lists include reported decisions and
              verified organizer scores. Only rated series show Elo changes.
            </p>
            <a className="more-link mt-2" href={HUB + "/coverage?player=" + p.id}>
              Suggest a correction
            </a>
          </section>
        </aside>
      </div>
    </>
  );
}
