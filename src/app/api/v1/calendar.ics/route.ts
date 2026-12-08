import { z } from "zod";
import { listTournaments } from "@/db/repository";
import { exportCalendarIcal } from "@/lib/exporters/tournament-export";
import { GAMES } from "@/lib/games";
import {
  FEED_CACHE_CONTROL,
  apiText,
  internalErrorResponse,
  readQuery,
  requestOrigin,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { GAME_SLUGS, TIERS } from "@/lib/types";

const querySchema = z.object({
  game: z.enum(GAME_SLUGS).optional(),
  tier: z.enum(TIERS).optional(),
});

export async function GET(request: Request) {
  const query = querySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);
  const { game, tier } = query.data;

  try {
    const tournaments = await listTournaments({ game, tier });
    const scope = [game ? GAMES[game].shortName : "Esports", tier ? `${tier}-Tier` : null]
      .filter(Boolean)
      .join(" ");
    const ical = exportCalendarIcal(
      tournaments,
      `OpenBracket ${scope} Calendar`,
      requestOrigin(request)
    );
    const filename = [
      "openbracket",
      game ?? "all",
      tier ? tier.toLowerCase() : null,
      "calendar",
    ]
      .filter(Boolean)
      .join("-");
    return apiText(ical, {
      contentType: "text/calendar; charset=utf-8",
      cache: FEED_CACHE_CONTROL,
      headers: { "Content-Disposition": `inline; filename="${filename}.ics"` },
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
