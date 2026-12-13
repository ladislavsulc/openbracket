import { withPageSchema } from "@/components/structured-data";
import { DateChecks } from "@/components/aoe2/date-checks";
import { RecentNotes } from "@/components/aoe2/page-notes";
import { pageMetadata } from "@/lib/social";
import { SourceComparison } from "@/components/aoe2/source-comparison";
import { teamEvents, teamHistory } from "@/lib/aoe2/team-history";
import { activeAccounts, accountReference, accountCheck } from "@/lib/aoe2/accounts";
import { lobbyGames } from "@/lib/aoe2/map-activity";
import { stats, statsDates, statsPath, teamStats, teamStatsPath } from "@/lib/aoe2/stats";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { asOf, players, events, teams, civs, techSource, patch } from "@/lib/aoe2/catalog";
import { boards, ladderDate, ladderProfiles, rankedSource } from "@/lib/aoe2/ladder";
import { listings, officialCalendar, officialChecked } from "@/lib/aoe2/listings";
import { getArchive } from "@/lib/aoe2/results.server";
import { competitionCoverage, deCoverage } from "@/lib/aoe2/coverage";
import { HUB, number } from "@/lib/aoe2/calendar";
import { newsChecked, newsSourceReleases, releases } from "@/lib/aoe2/news";
import { MAP_CATALOG } from "@/lib/maps";
import tree from "@/content/aoe2/tech-tree.json";
import { PageHead, Source } from "@/components/aoe2/elements";
import { CorrectionForm } from "@/components/aoe2/correction-form";
import { SourceStatus } from "@/components/aoe2/source-status";

export const metadata: Metadata = pageMetadata({
  description:
    "Check where OpenBracket gets its AoE2 data, when results were last checked and how to submit a sourced correction.",
  title: "AoE2 data sources, coverage and corrections",
  alternates: { canonical: HUB + "/coverage" },
});

async function Coverage() {
  const { archive } = await getArchive();
  const { checked, total, pairings, tables, scored, partial, latest, rosterPlayers } = competitionCoverage(
    events,
    asOf,
  );
  return (
    <>
      <PageHead
        title="Sources & coverage"
        actions={
          <a className="control primary" href="/studio">
            <Plus size={16} aria-hidden /> Add a tournament
          </a>
        }
      >
        See what the archive covers, when a source was checked and where your contribution can help.
      </PageHead>
      <div className="split">
        <div className="space-y-8">
          <SourceStatus
            de={deCoverage(events, players, asOf)}
            asOf={asOf}
            players={players.length}
            events={events.length}
            teams={teams.size}
            weekly={archive.weeklyChecked?.slice(0, 10)}
            trends={archive.weekly.length}
            snapshot={{ checked, total, pairings, tables, scored, partial, latest, rosterPlayers }}
          />
          <SourceComparison />
          <DateChecks />
          <section>
            <h2 className="section-title">What’s included</h2>
            <div className="mt-3 space-y-3 text-sm leading-6 text-pewter">
              <p>
                <strong className="text-chalk">Organizer pages</strong> carry schedules, rules, prize pools,
                streams and scored matches. Tournament edits appear in the page history. Only an organizer
                listing can display a live marker.
              </p>
              <p>
                <strong className="text-chalk">Other calendars</strong> add official announcements, qualifiers
                and community events. We list {listings.filter((e) => e.kind !== "team").length} sourced
                announcements including stages and events that also have a results page. Dates can change. Check
                the linked organizer page before making plans.
              </p>
              <Source href={officialCalendar} date={officialChecked}>
                World’s Edge event calendar
              </Source>
              <p>
                <a className="text-amber underline underline-offset-4" href={teamHistory}>
                  Team results
                </a>{" "}
                cover {teamEvents.length} selected competitions and divisions. We check historical lineups
                against event standings on Esports Earnings. A listed substitute may have played no games.
                Mixed-format events keep rated 1v1 scores separate from team placements.
              </p>
              <p>
                <strong className="text-chalk">The archive</strong> includes selective 1v1 results from before
                and after Definitive Edition. Smaller events, qualifiers, team games and players who only play
                on the ranked ladder may be missing.
              </p>
              <p>
                <strong className="text-chalk">Freshness</strong> depends on the source. On Cloudflare, visits
                can refresh player ratings and the event list at most once per hour per feed. The site keeps the
                last usable data if a check fails. New entries link to the source until their own pages are
                built.
              </p>
              <p>
                For active tournaments, a visit can also check one public score sheet. The site checks up to
                five events per hour. A new sheet must preserve recorded pairings and use known competitors. We
                publish rosters, game data and final placements separately.
              </p>
              <p>
                Main event totals use published standings or an unambiguous championship score. If the two
                disagree, we leave the event out until independent standings agree with the recorded final.
                Reviewed events link to the second source. When recorded matches fall outside the listed dates,
                the event page shows both periods.
              </p>
              <p>
                Calendar subscriptions use the dated catalog and organizer schedules. Check the tournament page
                for late changes.
              </p>
              <div className="flex flex-wrap gap-4">
                <a className="more-link" href="/api/v1/aoe2/catalog">
                  Published catalog (JSON) →
                </a>
                <a className="more-link" href="/api/v1/aoe2/series">
                  Series & weekly ratings (JSON) →
                </a>
              </div>
            </div>
          </section>
          <section>
            <h2 className="section-title">Ranked matchmaking</h2>
            <p className="mt-3 mb-2 text-sm leading-6 text-pewter">
              <a className="text-chalk underline underline-offset-4" href={HUB + "/ladder"}>
                {number(ladderProfiles)} distinct DE accounts
              </a>{" "}
              appear across {boards.length} ladders. We use active ranks from the provider’s daily download and
              show its date on the boards. One player can use several accounts. Tournament profiles and game
              accounts have separate IDs, even when the names match.{" "}
              <a className="text-amber underline underline-offset-4" href={statsPath}>
                Ranked statistics
              </a>{" "}
              cover {stats.games.toLocaleString("en-US")} qualifying public Random Map 1v1 games from{" "}
              {statsDates()}, including {stats.civs.length} civilizations.{" "}
              <a className="text-amber underline underline-offset-4" href={teamStatsPath}>
                Team statistics
              </a>{" "}
              cover {number(teamStats.games)} games with two equal teams of two to four players. Each side
              counts once per distinct pick or pairing. We also count {number(lobbyGames)} public unranked games
              on recognized maps. The sample requires two minutes of play and at least two accounts. Lobby
              settings vary.
            </p>
            <p className="mb-3 text-sm leading-6 text-pewter">
              We linked {number(activeAccounts.length)} active accounts using reviewed pairs of public
              tournament and DE IDs. We hide the link for review if the ladder handle or country changes. A
              shared name alone never creates a link.
            </p>
            <div className="mb-2">
              <Source href={accountReference} date={accountCheck}>
                Siege Engineers · Public player identifiers
              </Source>
            </div>
            <Source href={rankedSource} date={ladderDate}>
              AoE II Companion · Ranked ladders and match files
            </Source>
          </section>
          <section>
            <h2 className="section-title">Game reference</h2>
            <p className="mt-3 mb-2 text-sm leading-6 text-pewter">
              {civs.length} civilizations, {tree.length} tech tree entries and{" "}
              {MAP_CATALOG.filter((m) => m.game === "aoe2").length} curated maps. Map illustrations show typical
              layouts or regions. Balance data is tied to a specific game update.
            </p>
            <div className="space-y-2">
              <Source href={techSource}>Siege Engineers · Update {patch} · MIT</Source>
              <Source href={newsSourceReleases} date={newsChecked}>
                World’s Edge · {releases.length} numbered releases
              </Source>
              <a className="more-link" href={HUB + "/updates"}>
                Browse patch notes →
              </a>
            </div>
            <p className="mt-4 text-xs leading-5 text-pewter">
              Age of Empires II © Microsoft Corporation. OpenBracket is an independent fan project under the{" "}
              <a className="underline" href="https://www.xbox.com/en-us/developers/rules">
                Game Content Usage Rules
              </a>{" "}
              and is not affiliated with or endorsed by Microsoft.
            </p>
          </section>
        </div>
        <aside className="aside">
          <CorrectionForm />
          <a className="quiet-link" href="/studio/review">
            Editor review inbox →
          </a>
        </aside>
      </div>
      <RecentNotes />
    </>
  );
}

export default withPageSchema(Coverage, metadata, "WebPage");
