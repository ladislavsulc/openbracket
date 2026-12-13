"use client";

import { useMemo } from "react";
import { Opening, useCurrentPage } from "./current-page";
import { TournamentExplorer } from "@/components/home/tournament-explorer";
import { calendarCount, type CalendarKey } from "@/lib/aoe2/listings";

export function CurrentHome({
  calendar,
  players,
  civs,
}: {
  calendar: CalendarKey[];
  players: number;
  civs: number;
}) {
  const page = useCurrentPage("home");
  const items = page?.props.items;
  // As on the static homepage, use this release's source counts plus current
  // hosted events. Don't download the entire search index just to count rows.
  const events = useMemo(
    () =>
      items &&
      calendarCount(
        calendar,
        items.flatMap((item) => item.calendar ?? []),
      ),
    [calendar, items],
  );
  if (!page || !items || events === undefined) return <Opening label="tournaments" />;
  return <TournamentExplorer items={items} today={page.today} feature={{ players, events, civs }} />;
}
