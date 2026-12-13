import { StructuredData } from "@/components/structured-data";
import { pageMetadata, siteDescription, siteTitle } from "@/lib/social";
import { CurrentHome } from "@/components/runtime/current-home";
import type { Metadata } from "next";
import { TournamentExplorer } from "@/components/home/tournament-explorer";
import { listTournaments } from "@/db/repository";
import { players, civs, events } from "@/lib/aoe2/catalog";
import { calendarKeys, gameCalendar } from "@/lib/aoe2/listings";
import { homeItems } from "@/lib/home-items";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: siteTitle,
  description: siteDescription,
  alternates: { canonical: "/" },
});

export default async function HomePage() {
  if (process.env.OPENBRACKET_RENDER_SHELL)
    return (
      <>
        <StructuredData />
        <CurrentHome calendar={calendarKeys(events)} players={players.length} civs={civs.length} />
      </>
    );
  const tournaments = await listTournaments();
  const today = process.env.OPENBRACKET_RENDER_DAY || new Date().toISOString().slice(0, 10);

  const items = homeItems(tournaments, today);
  const local = items.flatMap((item) => item.calendar ?? []);
  return (
    <>
      <StructuredData />
      <TournamentExplorer
        items={items}
        today={today}
        feature={{ players: players.length, events: gameCalendar(events, local).length, civs: civs.length }}
      />
    </>
  );
}
