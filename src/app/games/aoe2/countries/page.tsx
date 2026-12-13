import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { asOf } from "@/lib/aoe2/catalog";
import { number } from "@/lib/aoe2/calendar";
import { countriesPath } from "@/lib/aoe2/countries";
import { countries, countryDate } from "@/lib/aoe2/countries.server";
import { rankedSource } from "@/lib/aoe2/ladder";
import { PageHead, Source } from "@/components/aoe2/elements";
import { CountryIndex } from "@/components/aoe2/country-index";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 players by country and region",
  description:
    "Find national AoE2 tournament rankings, active ranked ladders, team affiliations and recent matches by country or region.",
  alternates: { canonical: countriesPath },
});

function CountryDirectory() {
  const players = countries.reduce((n, r) => n + r.entrants, 0);
  const accounts = countries.reduce((n, r) => n + r.profiles, 0);
  return (
    <>
      <PageHead
        title="Countries & regions"
        actions={
          <div className="hidden space-y-1 md:block">
            <Source date={asOf} />
            <Source date={countryDate} href={rankedSource}>
              AoE II Companion
            </Source>
          </div>
        }
      >
        {number(players)} tournament players and {number(accounts)} active DE accounts have a listed country or
        territory. Choose one to see local players, recent series and world rankings.
      </PageHead>
      <CountryIndex rows={countries} />
      <div className="mt-6 max-w-3xl space-y-2 border-t border-line pt-5 text-sm leading-6 text-pewter">
        <p>
          Player totals include everyone with a listed country in the tournament index. The ranked column counts
          those in the current tournament standings. RM shows active Random Map accounts for 1v1 and team games.
        </p>
        <p>
          We count each active DE profile ID once across all ladders. One person may have multiple accounts.
          Each source supplies its own country codes. The same player can be listed differently across sources.
        </p>
        <div className="space-y-1 md:hidden">
          <Source date={asOf} />
          <Source date={countryDate} href={rankedSource}>
            AoE II Companion
          </Source>
        </div>
      </div>
    </>
  );
}

export default withPageSchema(CountryDirectory, metadata, "CollectionPage");
