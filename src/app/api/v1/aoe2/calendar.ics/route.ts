import { listTournaments } from "@/db/repository";
import { events } from "@/lib/aoe2/catalog";
import { gameCalendar } from "@/lib/aoe2/listings";
import { asNative } from "@/lib/aoe2/calendar";
import { calendarLines, origin } from "@/lib/aoe2/ical";
import { calendarDocument, toIcalUtc } from "@/lib/exporters/ical";
import { buildTournamentEvents } from "@/lib/exporters/tournament-export";
import { apiText, FEED_CACHE_CONTROL, internalErrorResponse } from "@/lib/integrations/external-sync";

export async function GET() {
  try {
    const now = process.env.OPENBRACKET_RENDER_DAY ? new Date(process.env.OPENBRACKET_RENDER_DAY) : new Date();
    const since = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const local = await listTournaments({ game: "aoe2" });
    const extra = gameCalendar(
      events.filter((e) => e.end >= since),
      local.map(asNative),
    ).filter((row) => !row.slug && row.end >= since.slice(0, row.end.length));
    const stamp = toIcalUtc(now);
    const lines = local
      .filter((t) => t.endDate >= since)
      .flatMap((t) => buildTournamentEvents(t, { baseUrl: origin, stamp }));
    for (const row of extra) lines.push(...calendarLines(row, stamp));
    const result = calendarDocument("OpenBracket · Age of Empires II", lines);
    return apiText(result, {
      contentType: "text/calendar; charset=utf-8",
      cache: FEED_CACHE_CONTROL,
      headers: { "Content-Disposition": 'inline; filename="openbracket-aoe2.ics"' },
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
