import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ArrowUpRight, BookOpen, Calendar, ChartNoAxesColumn, ExternalLink, Library } from "lucide-react";
import { day, HUB } from "@/lib/aoe2/calendar";
import { ReleaseIndex } from "@/components/aoe2/release-index";
import { patch } from "@/lib/aoe2/catalog";
import {
  highlights,
  releases,
  latestRelease,
  newsChecked,
  newsSourceReleases,
  newsSource,
} from "@/lib/aoe2/news";
import { PageHead, SectionHead, Source } from "@/components/aoe2/elements";

export const metadata: Metadata = pageMetadata({
  description:
    "Browse official Age of Empires II release dates, builds and patch notes. Filter changes by map, civilization and topic.",
  title: "Age of Empires II news and patch notes",
  alternates: { canonical: HUB + "/updates" },
});
const resources = [
  { icon: ChartNoAxesColumn, label: "Ranked leaderboards", url: "https://www.ageofempires.com/stats/ageiide/" },
  { icon: Calendar, label: "Official events calendar", url: "https://www.ageofempires.com/eventscalendar/" },
  {
    icon: BookOpen,
    label: "Tournament handbook",
    url: "https://www.ageofempires.com/news/tournament_handbook_ageiide/",
  },
  { icon: Library, label: "AoE2 Tech Tree", url: "https://aoe2techtree.net/" },
];

function GameUpdates() {
  return (
    <>
      <PageHead
        title="Game updates"
        actions={
          <Source href={newsSourceReleases} date={newsChecked}>
            World’s Edge
          </Source>
        }
      >
        Search the official patch notes by build, topic and civilization. Check the tournament rulebook for the
        version in play.
      </PageHead>
      <div className="split">
        <div className="min-w-0">
          <ReleaseIndex rows={releases} />
        </div>
        <aside className="aside">
          <section>
            <SectionHead title="Game version" />
            <p className="mt-3 text-sm leading-6 text-pewter">
              The latest listed release is{" "}
              <a className="text-amber underline underline-offset-4" href={latestRelease.url}>
                {latestRelease.version}
              </a>
              . Our{" "}
              <a href={HUB + "/tech-tree"} className="text-amber underline underline-offset-4">
                tech tree
              </a>{" "}
              uses build {patch}.
              {String(patch) !== latestRelease.version && " Changes from newer releases may be missing."}
            </p>
          </section>
          <section>
            <SectionHead title="Announcements" />
            {highlights
              .filter((item) => !item.version)
              .map((entry) => (
                <article key={entry.url} className="my-4">
                  <time className="text-xs text-pewter" dateTime={entry.date}>
                    {day(entry.date)}
                  </time>
                  <h3 className="mt-1 text-[15px] font-semibold">
                    <a className="hover:text-amber" target="_blank" rel="noreferrer" href={entry.url}>
                      {entry.title} <ArrowUpRight size={14} className="inline text-amber" />
                    </a>
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-pewter">{entry.summary}</p>
                </article>
              ))}
            <a className="more-link" href={newsSource}>
              All official news <ExternalLink size={14} aria-hidden />
            </a>
          </section>
          <section>
            <SectionHead title="Player resources" />
            <div className="mt-2">
              {resources.map(({ icon: Icon, label, url }) => (
                <a
                  key={url}
                  href={url}
                  className="row-link flex items-center gap-3 py-4 text-sm"
                  rel="noreferrer"
                  target="_blank"
                >
                  <Icon size={18} className="text-pewter" aria-hidden />
                  <span className="row-title">{label}</span>
                  <ArrowUpRight size={15} className="ml-auto text-meta" aria-hidden />
                </a>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}

export default withPageSchema(GameUpdates, metadata, "CollectionPage");
