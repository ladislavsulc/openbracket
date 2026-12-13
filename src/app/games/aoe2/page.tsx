import { GAMES } from "@/lib/games";
import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ArrowRight, Newspaper } from "lucide-react";
import { listTournaments } from "@/db/repository";
import { asOf, events, ranked } from "@/lib/aoe2/catalog";
import { gameCalendar } from "@/lib/aoe2/listings";
import { HUB, asNative, day } from "@/lib/aoe2/calendar";
import { latestRelease as latest } from "@/lib/aoe2/news";
import { OverviewTables } from "@/components/aoe2/overview";
import { SectionHead } from "@/components/aoe2/elements";
import { MapThumbnail } from "@/components/ui/map-thumbnail";
import { MAP_CATALOG } from "@/lib/maps";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata({
  title: "Age of Empires II DE · Tournament calendar and player rankings",
  description:
    "Follow AoE2 events, tournament Elo, results, teams, competitive maps and civilization tech trees. Add your own event or subscribe to the calendar.",
  alternates: { canonical: HUB },
});

const maps = ["arabia", "arena", "hideout", "four-lakes", "steppe"].map((slug) =>
  MAP_CATALOG.find((m) => m.slug === slug)!,
);

async function Overview() {
  const local = process.env.OPENBRACKET_RENDER_SHELL ? [] : await listTournaments({ game: "aoe2" });
  const today = process.env.OPENBRACKET_RENDER_DAY || new Date().toISOString().slice(0, 10);
  const native = local.map(asNative);
  const recent = events.filter((event, index) => index < 12 || event.end >= today);
  const calendar = gameCalendar(recent, native).map((row) => ({
    ...row,
    entrants: [],
    entrantNames: undefined,
  }));
  return (
    <OverviewTables
      today={today}
      local={native}
      initial={{ calendar, leaders: ranked.slice(0, 8), ratingsDay: asOf, eventDay: asOf }}
    >
      <section>
        <SectionHead title="Tournament maps" href={HUB + "/maps"} link="All maps" />
        <div className="mt-3 grid grid-cols-5 gap-2">
          {maps.map((m) => (
            <a
              className="group text-center text-xs [overflow-wrap:anywhere] text-pewter hover:text-amber"
              key={m.slug}
              href={"/maps/" + m.slug}
            >
              <MapThumbnail
                slug={m.slug}
                name={m.name}
                game={m.game}
                className="mb-1.5 aspect-square w-full rounded-md border border-line bg-elevated group-hover:border-amber"
              />
              {m.name}
            </a>
          ))}
        </div>
      </section>
      <section className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-4">
        <div className="flex items-center gap-3">
          <Newspaper className="text-pewter" size={21} aria-hidden />
          <div className="text-sm">
            <h2 className="font-semibold">{latest.title}</h2>
            <p className="table-label">{day(latest.date)}</p>
          </div>
        </div>
        <a className="more-link" href={HUB + "/updates"}>
          Patch notes <ArrowRight size={15} aria-hidden />
        </a>
      </section>
    </OverviewTables>
  );
}

export default withPageSchema(Overview, metadata, "CollectionPage", {
  "@type": "VideoGame",
  name: GAMES.aoe2.name,
});
