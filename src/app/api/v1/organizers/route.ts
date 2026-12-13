import { asc, desc, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { organizers, tournaments as t } from "@/db/schema";
import { organizerDirectory, type HostedEvent } from "@/db/organizer-record";
import {
  apiJson,
  internalErrorResponse,
  optionsResponse,
  PUBLIC_CACHE_CONTROL,
} from "@/lib/integrations/api-http";

// The directory needs only a few counts from the event record. Do not
// serialize score sheets, participant data or private management details.
export async function GET() {
  try {
    const db = await getDb();
    const [people, events] = await db.batch([
      db.select().from(organizers).orderBy(asc(organizers.name), asc(organizers.slug)),
      db
        .select({
          slug: t.slug,
          name: t.name,
          game: t.game,
          organizerSlug: t.organizerSlug,
          verifiedOrganizer: t.verifiedOrganizer,
          startDate: t.startDate,
          endDate: t.endDate,
          status: t.status,
          updatedAt: t.updatedAt,
          participantCount: t.participantCount,
          entrants: sql<number>`json_array_length(${t.participantsJson})`,
          scheduleSlots: sql<number>`json_array_length(${t.scheduleJson})`,
          rounds: sql<number>`json_array_length(${t.bracketJson})`,
        })
        .from(t)
        .orderBy(desc(t.startDate), asc(t.slug)),
    ]);
    return apiJson(organizerDirectory(people, events as HostedEvent[]), { cache: PUBLIC_CACHE_CONTROL });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, OPTIONS");
}
