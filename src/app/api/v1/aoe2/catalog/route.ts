import sourceAudit from "@/content/aoe2/source-audit.json";
import { oldClubs } from "@/lib/aoe2/team-history.server";
import { teamEvents } from "@/lib/aoe2/team-history";
import { accountsByElo, accountCheck, accountReference } from "@/lib/aoe2/accounts";
import { countries } from "@/lib/aoe2/countries.server";
import { releases, newsSourceReleases, newsChecked } from "@/lib/aoe2/news";
import { tournamentSeries } from "@/lib/aoe2/tournament-series";
import { listings, officialCalendar } from "@/lib/aoe2/listings";
import tree from "@/content/aoe2/tech-tree.json";
import { asOf, players, events, civs, patch, techSource } from "@/lib/aoe2/catalog";

export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      asOf,
      players: players.map((p) => {
        const account = accountsByElo.get(p.id);
        if (!account?.boards?.length) return p;
        return { ...p, account: { id: account.profile, handle: account.name, mode: account.boards[0].mode } };
      }),
      accountCheck,
      sourceAudit,
      events,
      listings,
      historicalTeams: [...oldClubs.values()],
      teamEvents,
      countries: countries.map((c) => c.code),
      tournamentSeries,
      civs,
      patch,
      items: tree.map(({ name, kind }) => ({ name, kind })),
      releases: releases.map(({ kind, version, date, url }) => ({ kind, version, date, url })),
      releasesChecked: newsChecked,
      sources: {
        playerAccounts: accountReference,
        releases: newsSourceReleases,
        official: officialCalendar,
        competition: "https://aoe-elo.com/about",
        civilizations: techSource,
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=900, stale-while-revalidate=3600",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
