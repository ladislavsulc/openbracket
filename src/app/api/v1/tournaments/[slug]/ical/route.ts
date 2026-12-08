import { getTournamentBySlug } from "@/db/repository";
import { exportTournamentIcal } from "@/lib/exporters/tournament-export";
import {
  FEED_CACHE_CONTROL,
  apiError,
  apiText,
  internalErrorResponse,
  requestOrigin,
} from "@/lib/integrations/external-sync";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const tournament = await getTournamentBySlug(slug);
    if (!tournament) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }
    const ical = exportTournamentIcal(tournament, requestOrigin(request));
    return apiText(ical, {
      contentType: "text/calendar; charset=utf-8",
      cache: FEED_CACHE_CONTROL,
      headers: { "Content-Disposition": `inline; filename="${slug}.ics"` },
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
