import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { teamHistory } from "@/lib/aoe2/team-history";
import { oldClubs, finishesByClub } from "@/lib/aoe2/team-history.server";
import { SectionHead } from "@/components/aoe2/elements";
import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { asOf, teams } from "@/lib/aoe2/catalog";
import { HUB } from "@/lib/aoe2/calendar";
import { teamPath } from "@/lib/aoe2/identity";
import { PageHead, PlayerFace, Source } from "@/components/aoe2/elements";

export const metadata: Metadata = pageMetadata({
  description:
    "Find AoE2 teams and their current tournament players, compare ranked rosters and review historical lineups.",
  title: "Age of Empires II teams and rosters",
  alternates: { canonical: HUB + "/teams" },
});

function Teams() {
  const records = [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <>
      <PageHead
        title="Teams"
        actions={
          <a href={teamHistory} className="control">
            Team event archive <ChevronRight size={16} />
          </a>
        }
      >
        {records.length} teams with players in the tournament index. Rosters reflect the latest listed
        affiliations and may omit team-only players.
      </PageHead>
      <SectionHead title="Listed rosters">
        <Source date={asOf} />
      </SectionHead>
      <div className="grid gap-x-10 md:grid-cols-2 xl:grid-cols-3">
        {records.map((t) => (
          <a
            key={t.name}
            href={teamPath(t.name)}
            className="row-link flex min-w-0 items-center justify-between gap-3 py-5"
          >
            <div className="min-w-0">
              <h2 className="row-title text-[17px]">{t.name}</h2>
              <p className="table-label mt-1">
                {t.players.length} listed {t.players.length === 1 ? "player" : "players"}
              </p>
            </div>
            <div className="flex shrink-0 -space-x-2">
              {t.players.slice(0, 3).map((p) => (
                <PlayerFace key={p.id} player={p} size={36} />
              ))}
            </div>
            <ChevronRight className="shrink-0 text-meta" size={16} aria-hidden />
          </a>
        ))}
      </div>
      {!!oldClubs.size && (
        <section className="mt-12">
          <SectionHead title="Historical lineups" href={teamHistory} link="All team events" />
          <div className="mt-2 grid gap-x-10 md:grid-cols-2 xl:grid-cols-3">
            {Array.from(oldClubs, ([slug, name]) => (
              <a
                key={slug}
                href={teamPath(name)}
                className="row-link flex items-center justify-between gap-3 py-4"
              >
                <span className="row-title">{name}</span>
                <span className="flex items-center gap-2 text-sm text-pewter">
                  {finishesByClub.get(slug)?.length}{" "}
                  {finishesByClub.get(slug)?.length === 1 ? "lineup" : "lineups"}{" "}
                  <ChevronRight size={16} aria-hidden />
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default withPageSchema(Teams, metadata, "CollectionPage");
