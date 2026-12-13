import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { teamHistory } from "@/lib/aoe2/team-history";
import type { Metadata } from "next";
import { History, Plus, Users } from "lucide-react";
import { listTournaments } from "@/db/repository";
import { asOf, events } from "@/lib/aoe2/catalog";
import { gameCalendar } from "@/lib/aoe2/listings";
import { HUB, asNative } from "@/lib/aoe2/calendar";
import { PageHead } from "@/components/aoe2/elements";
import { Subscribe } from "@/components/aoe2/navigation";
import { EventIndex } from "@/components/aoe2/event-index";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata({
  title: "AoE2 tournaments · Calendar and archive",
  description:
    "Search the Age of Empires II tournament calendar and 1v1 archive. Find events by year, player, date and source.",
  alternates: { canonical: HUB + "/tournaments" },
});

async function Tournaments() {
  const local = process.env.OPENBRACKET_RENDER_SHELL
    ? []
    : (await listTournaments({ game: "aoe2" })).map(asNative);
  const calendar = gameCalendar(events, local);
  const today = process.env.OPENBRACKET_RENDER_DAY || new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHead
        title="Tournaments"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <a className="control" href={HUB + "/tournaments/series"}>
              <History size={16} /> Tournament series
            </a>
            <a className="control" href={teamHistory}>
              <Users size={16} /> Team results
            </a>
            <Subscribe />
            <a className="control primary" href="/studio">
              <Plus size={16} /> Add event
            </a>
          </div>
        }
      >
        Organizer schedules, official announcements, community tournaments and 1v1 results since 1999. Search by
        event or player.{" "}
        <a className="text-amber underline" href={HUB + "/schedule"}>
          View match schedule
        </a>
      </PageHead>
      <EventIndex
        today={today}
        asOf={asOf}
        local={local}
        initial={calendar.slice(0, 25)}
        count={calendar.length}
      />
    </>
  );
}

export default withPageSchema(Tournaments, metadata, "CollectionPage");
