import { gauntletStages, guestStandings } from "@/lib/aoe2/guest-events";
import { GuestResults } from "./guest-standings";
import { TeamStandings } from "./team-standings";
import { leagueFinal, teamEditions } from "@/lib/aoe2/team-history";
import { seriesByNotice, seriesPath } from "@/lib/aoe2/tournament-series";
import { Follow } from "./follow-controls";
import { eventKeys } from "@/lib/aoe2/follow";
import { CalendarDownload } from "./calendar-download";
import { ArrowRight, ArrowUpRight, CalendarDays, MapPin, Trophy, Users } from "lucide-react";
import { HUB, range, number, day } from "@/lib/aoe2/calendar";
import { byListing, listingDates, listingPath, type Listing } from "@/lib/aoe2/listings";
import { ListingActions } from "./local-links";
import { PageHead, SectionHead, Source } from "./elements";
import { Subscribe } from "./navigation";

export function Announcement({ item }: { item: Listing }) {
  const guest = guestStandings.get(item.slug);
  const stages = gauntletStages.some(([key]) => key === item.slug) ? gauntletStages : undefined;
  const archived = guest || teamEditions.has(item.slug) || item.slug === leagueFinal;
  const series = seriesByNotice.get(item.slug);
  const linked = item.related && byListing.get(item.related);
  const facts = [
    [CalendarDays, "Dates", listingDates(item)],
    [Users, "Format", item.format],
    [Trophy, "Prize pool", item.prize ? "$" + number(item.prize) + " USD" : undefined],
    [MapPin, "Location", item.location],
  ] as const;
  return (
    <>
      {archived ? (
        <header className="flex flex-wrap items-end justify-between gap-3 pt-4 pb-4 sm:pt-7 sm:pb-6">
          <div>
            <a className="quiet-link mb-1" href={HUB + "/tournaments"}>
              Tournament calendar <ArrowRight size={14} aria-hidden />
            </a>
            <h1 className="page-title">{item.name}</h1>
            {item.host && <p className="mt-1 text-sm text-pewter">Hosted by {item.host}</p>}
          </div>
          <Follow keys={eventKeys({ listing: item.slug })} name={item.name} />
        </header>
      ) : (
        <PageHead
          back={[HUB + "/tournaments", "Tournament calendar"]}
          title={item.name}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Follow keys={eventKeys({ listing: item.slug, slug: item.native })} name={item.name} />
              <Subscribe />
            </div>
          }
        >
          {item.kind === "official" ? "World’s Edge calendar" : "Community tournament"}
          {item.host ? " · Hosted by " + item.host : " · Listed by " + item.sourceName}
        </PageHead>
      )}
      <dl className="flex flex-wrap gap-x-6 gap-y-2 border-y border-line py-3 sm:gap-x-12 sm:gap-y-5 sm:py-5">
        {facts.map(
          ([Icon, name, value]) =>
            value && (
              <div key={name}>
                <dt className="table-label mb-1 flex items-center gap-2">
                  <Icon size={15} aria-hidden />
                  {name}
                </dt>
                <dd className="text-[15px] font-medium">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {stages && (
        <nav aria-label="Tournament stages" className="mt-3 flex flex-wrap gap-2">
          {stages.map(([slug, label]) => (
            <a
              key={slug}
              href={listingPath(byListing.get(slug)!)}
              aria-current={slug === item.slug ? "page" : undefined}
              className={"control" + (slug === item.slug ? " primary" : "")}
            >
              {label}
            </a>
          ))}
        </nav>
      )}
      <div className="split mt-4 sm:mt-8">
        <div className="space-y-8">
          {archived && series && (
            <a className="more-link" href={seriesPath(series.slug)}>
              Explore the {series.name} series <ArrowRight size={14} />
            </a>
          )}
          {guest ? (
            <GuestResults record={guest} slug={item.slug} />
          ) : (
            archived && <TeamStandings slug={item.slug} />
          )}
          {!archived && (
            <section>
              <h2 className="section-title">Event information</h2>
              <div className="mt-3 space-y-3 text-[15px] leading-6 text-pewter">
                {series && (
                  <a className="more-link" href={seriesPath(series.slug)}>
                    Explore the {series.name} series <ArrowRight size={14} />
                  </a>
                )}
                {item.note && <p>{item.note}</p>}
                {item.sourceName !== "Esports Charts" && (
                  <p>Check {item.sourceName} for participation rules, signups and schedule changes.</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <a className="control primary" target="_blank" rel="noreferrer" href={item.source}>
                    View event details <ArrowUpRight size={16} aria-hidden />
                  </a>
                  <CalendarDownload
                    event={{ ...item, slug: item.native, listing: item.slug, href: listingPath(item) }}
                  />
                </div>
              </div>
            </section>
          )}
          {item.stages && (
            <section>
              <SectionHead title="Stages" />
              <ol>
                {item.stages.map((stage) => (
                  <li
                    className="row-link flex flex-wrap items-center justify-between gap-2 py-4 text-sm"
                    key={stage.label}
                  >
                    <span className="font-medium">{stage.label}</span>
                    <span className="text-pewter">{range(stage.start, stage.end)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {linked && (
            <section>
              <SectionHead title="Related stage" />
              <a className="row-link flex items-center justify-between gap-4 py-4" href={listingPath(linked)}>
                <div>
                  <h3 className="row-title">{linked.name}</h3>
                  <p className="mt-1 text-sm text-pewter">{listingDates(linked)}</p>
                </div>
                <ArrowRight size={16} className="shrink-0 text-amber" aria-hidden />
              </a>
            </section>
          )}
        </div>
        <aside className="aside">
          {guest && item.note && (
            <section className="text-sm leading-6 text-pewter">
              <h2 className="small-title mb-2 text-chalk">Prizes by stage</h2>
              <p>{item.note}</p>
            </section>
          )}
          {item.kind !== "team" && !archived && (
            <section>
              <ListingActions slug={item.slug} />
            </section>
          )}
          <section className="space-y-3">
            <h2 className="small-title">Source & corrections</h2>
            <Source href={item.source} date={item.checked}>
              {item.sourceName}
            </Source>
            {item.supportingSource && (
              <a className="quiet-link" href={item.supportingSource.href} target="_blank" rel="noreferrer">
                {item.supportingSource.label}
                <ArrowUpRight size={14} aria-hidden />
              </a>
            )}
            {item.detailsChecked && item.checked !== item.detailsChecked && (
              <p className="text-sm text-pewter">Additional details reviewed {day(item.detailsChecked)}.</p>
            )}
            <a className="more-link" href={HUB + "/coverage?listing=" + item.slug + "#suggest"}>
              Suggest a correction <ArrowRight size={15} />
            </a>
          </section>
        </aside>
      </div>
    </>
  );
}
