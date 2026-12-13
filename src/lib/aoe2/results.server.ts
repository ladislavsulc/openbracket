import { slotsFor } from "./score-policy.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ActiveSource } from "./live-scores";
import { asOf, byEvent, byPlayer, events } from "./catalog";
import { describeSeries, hasResult, recentFirst, type SeriesRow, type TournamentResults } from "./series";

// Build the lookup tables once per static generation worker. Loading the file
// here keeps the historical rows out of both the client and the Worker script.
function indexResults(archive: TournamentResults) {
  const standings = new Map(archive.weekly.map((record) => [record.id, record]));
  const scoreSheets = new Map(archive.events.map((sheet) => [sheet.id, sheet]));
  const matchesByPlayer = new Map<number, { id: number; row: SeriesRow }[]>();

  for (const sheet of scoreSheets.values()) {
    for (const row of sheet.rows) {
      if (!hasResult(row)) continue;
      for (const player of [row[3], row[4]]) {
        const entries = matchesByPlayer.get(player) ?? [];
        entries.push({ id: sheet.id, row });
        matchesByPlayer.set(player, entries);
      }
    }
  }

  function playerMatches(id: number) {
    return (matchesByPlayer.get(id) ?? [])
      .map((item) => {
        const event = byEvent.get(item.id)!;
        return describeSeries(item.row, event, byPlayer, id);
      })
      .sort(recentFirst);
  }

  function eventMatches(id: number) {
    const matches = scoreSheets.get(id)?.rows ?? [];
    return matches.map((row) => describeSeries(row, byEvent.get(id)!, byPlayer)).sort(recentFirst);
  }

  // Only send the small active rosters relevant to this page. Historical
  // profiles never need an extra network request to show their match list.
  const ongoing: ActiveSource[] = events.flatMap((event) => {
    const sheet = scoreSheets.get(event.id);
    if (
      !sheet ||
      event.placement ||
      sheet.rows.length > 128 ||
      event.roster.length < 2 ||
      event.roster.length > 256 ||
      (Date.parse(event.end) < Date.parse(asOf) - 3 * 86400000 && sheet.checked.slice(0, 10) > event.end)
    )
      return [];
    return [
      {
        id: event.id,
        name: event.name,
        end: event.end,
        checked: sheet.checked,
        count: sheet.rows.length,
        slots: slotsFor(sheet.rows),
        people: event.roster.map((id) => ({ id, name: byPlayer.get(id)!.name })),
      },
    ];
  });
  return { archive, standings, scoreSheets, eventMatches, playerMatches, ongoing };
}

export function readLocalArchive() {
  const file = join(process.cwd(), "src/content/aoe2/results.json");
  return indexResults(JSON.parse(readFileSync(file, "utf8")) as TournamentResults);
}

let cached: ReturnType<typeof indexResults> | undefined;

export async function getArchive() {
  if (process.env.NODE_ENV === "development") return readLocalArchive();
  if (cached) return cached;
  try {
    cached = readLocalArchive();
  } catch (error) {
    // All archive routes are pre-rendered. For a runtime re-render on
    // Workers, use the same release's static data via the assets binding.
    if (
      (error as NodeJS.ErrnoException).code !== "ENOENT" ||
      process.env.NEXT_PHASE === "phase-production-build"
    )
      throw error;
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const { ASSETS } = env as { ASSETS?: { fetch(url: string): Promise<Response> } };
    if (!ASSETS) throw error;
    const response = await ASSETS.fetch("https://openbrackets.org/_rendered/aoe2-series.json");
    if (!response.ok) throw new Error("Missing tournament results asset");
    cached = indexResults((await response.json()) as TournamentResults);
  }
  return cached;
}
