import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { getTournamentBySlug } from "@/db/repository";
import { revisions, tournamentVersions as versions } from "@/db/schema";
import { apiError, apiJson, internalErrorResponse, optionsResponse } from "@/lib/integrations/api-http";
import { canReview } from "@/lib/studio/access";

// Old versions can contain information deliberately removed from the current
// page. Public edit access alone never authorizes reading those records.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const current = await getTournamentBySlug(slug);
    if (!current) return apiError(404, "not_found", "Tournament not found.");
    if (!(await canReview(request, current))) {
      return apiError(403, "history_restricted", "Enter a valid tournament or reviewer key.");
    }
    const db = await getDb();
    const id = new URL(request.url).searchParams.get("id");
    if (id !== null) {
      const [row] = await db
        .select({ body: versions.body })
        .from(versions)
        .where(and(eq(versions.tournamentId, current.id), eq(versions.revisionId, id)))
        .limit(1);
      if (!row) return apiError(404, "version_not_found", "This version is no longer available.");
      return apiJson({ tournament: JSON.parse(row.body) });
    }
    const items = await db
      .select({
        id: versions.revisionId,
        savedAt: versions.savedAt,
        changedAt: revisions.createdAt,
        actor: revisions.actor,
        summary: revisions.summary,
      })
      .from(versions)
      .innerJoin(revisions, eq(versions.revisionId, revisions.id))
      .where(eq(versions.tournamentId, current.id))
      .orderBy(desc(versions.savedAt))
      .limit(20);
    return apiJson({ versions: items });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, OPTIONS");
}
