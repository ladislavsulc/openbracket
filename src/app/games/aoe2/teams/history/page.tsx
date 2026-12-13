import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { HUB } from "@/lib/aoe2/calendar";
import { teamEvents, teamHistory, teamResultPath, teamTitle } from "@/lib/aoe2/team-history";
import { teamSearch } from "@/lib/aoe2/team-history.server";
import { PageHead } from "@/components/aoe2/elements";
import { TeamEventIndex } from "@/components/aoe2/team-event-index";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 team event archive · Rosters and results",
  description:
    "Find historical Age of Empires II lineups and team standings by tournament, player, team, format or year.",
  alternates: { canonical: teamHistory },
});

function History() {
  const rows = teamEvents.map((e) => ({
    href: teamResultPath(e),
    title: teamTitle(e),
    start: e.start,
    end: e.end,
    size: e.size,
    format: e.format,
    field: e.field,
    prize: e.prize,
    teams: e.placements.length,
    winner: e.placements[0][1],
    runner: e.placements[1][1],
    search: teamSearch(e),
  }));
  return (
    <>
      <PageHead
        title="Team event archive"
        back={[HUB + "/teams", "Teams"]}
        actions={
          <a className="control" href={HUB + "/tournaments?coverage=team"}>
            <CalendarDays size={16} aria-hidden /> Team calendar
          </a>
        }
      >
        Find who played together at selected AoE2 events. Each result links to the listed lineup and the source
        for that finish.
      </PageHead>
      <TeamEventIndex rows={rows} />
      <p className="mt-6 text-sm leading-6 text-pewter">
        Missing a result?{" "}
        <a className="more-link" href={HUB + "/coverage#suggest"}>
          Send a source for review
        </a>
      </p>
    </>
  );
}

export default withPageSchema(History, metadata, "CollectionPage");
