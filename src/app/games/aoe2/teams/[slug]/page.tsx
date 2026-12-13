import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { oldClubs } from "@/lib/aoe2/team-history.server";
import { TeamFinishes } from "@/components/aoe2/team-standings";
import { ScoreToggle } from "@/components/aoe2/follow-controls";
import { Follow } from "@/components/aoe2/follow-controls";
import { teamKey } from "@/lib/aoe2/follow";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asOf, teams, events } from "@/lib/aoe2/catalog";
import { HUB } from "@/lib/aoe2/calendar";
import { teamPath } from "@/lib/aoe2/identity";
import { PageHead, RankingTable, SectionHead, Source } from "@/components/aoe2/elements";
import { History } from "@/components/aoe2/history";

export const dynamicParams = false;
export function generateStaticParams() {
  return [...teams.keys(), ...oldClubs.keys()].map((slug) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const name = teams.get(slug)?.name ?? oldClubs.get(slug);
  if (!name) notFound();
  return pageMetadata({
    description:
      "Discover " +
      name +
      " in the Age of Empires II team directory. Find sourced rosters, lineups and tournament records.",
    title: name + " · AoE2 team rosters and results",
    alternates: { canonical: teamPath(name) },
  });
}
export default async function Team({ params }: Props) {
  const { slug } = await params;
  const team = teams.get(slug);
  if (!team) {
    const historical = oldClubs.get(slug);
    if (!historical) notFound();
    return (
      <>
        <StructuredData subject={{ type: "SportsTeam", name: historical, path: teamPath(historical) }} />
        <PageHead back={[HUB + "/teams", "Teams"]} title={historical} actions={<ScoreToggle />}>
          Historical lineups. No current affiliation is listed for this team.
        </PageHead>
        <TeamFinishes club={slug} />
        <PageNotes page={teamPath(historical)} />
      </>
    );
  }
  const ids = new Set(team.players.map((p) => p.id));
  const recent = events
    .filter((e) => e.roster.some((id) => ids.has(id)))
    .slice(0, 12)
    .map(({ id, name, start, end }) => ({ id, name, start, end }));
  return (
    <>
      <StructuredData subject={{ type: "SportsTeam", name: team.name, path: teamPath(team.name) }} />
      <PageHead
        back={[HUB + "/teams", "Teams"]}
        title={team.name}
        actions={
          <div className="flex flex-wrap gap-4">
            <Source date={asOf} />
            <Follow keys={[teamKey(team.name)]} name={team.name} />
          </div>
        }
      >
        {ids.size} listed {ids.size === 1 ? "player" : "players"} · {team.players.filter((p) => p.rank).length}{" "}
        currently ranked
      </PageHead>
      <section>
        <SectionHead title="Roster" />
        <RankingTable players={team.players} />
      </section>
      <div className="mt-10">
        <TeamFinishes club={slug} />
      </div>
      <div className="mt-10">
        <History events={recent} title="Recent events featuring these players" />
        <p className="mt-3 text-sm text-pewter">
          These are individual appearances. Team affiliations may have changed since each event.
        </p>
      </div>
      <PageNotes page={teamPath(team.name)} />
    </>
  );
}
