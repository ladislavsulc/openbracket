import { createHash } from "node:crypto";
import { z } from "zod";
import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { approveNote } from "@/db/page-edits";
import { noteTopics } from "@/lib/aoe2/note-pages.server";
import { corrections, pageEdits, profileProposals, tournaments, tournamentProposals } from "@/db/schema";
import { approveProfile, pendingProfile } from "@/db/profile-proposals";
import {
  categories,
  correctionSchema,
  correctionDecision,
  reviewTypes,
  type ReviewType,
} from "@/lib/corrections";
import { isEditor } from "@/lib/editor-access";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";

const denied = () => apiError(403, "forbidden", "A valid editor key is required.");

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return apiError(415, "content_type", "Send the correction as JSON.");
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = correctionSchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const db = await getDb();
    const entry = parsed.data;
    const createdAt = new Date().toISOString();
    // A resubmission (including a retry after a timeout) creates one inbox item.
    const fingerprint = createHash("sha256").update(JSON.stringify(entry)).digest("hex");
    await db
      .insert(corrections)
      .values({ ...entry, fingerprint, id: crypto.randomUUID(), createdAt })
      .onConflictDoNothing({ target: corrections.fingerprint });
    const [receipt] = await db
      .select({ id: corrections.id, status: corrections.status })
      .from(corrections)
      .where(eq(corrections.fingerprint, fingerprint))
      .limit(1);
    return apiJson(receipt, { status: 202 });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

const inboxQuery = z.object({
  category: z.enum(categories).optional(),
  kind: z.enum(Object.keys(reviewTypes) as ReviewType[]).optional(),
  q: z.string().trim().max(160).optional(),
  after: z
    .string()
    .max(64)
    .transform((value) => value.split("~"))
    .pipe(z.tuple([z.iso.datetime({ precision: 3 }), z.uuid()]))
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(50),
});

// The evidence URL and free text are visible only to editors. They are never
// fetched by the application, trusted as HTML or published automatically.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const receipt = params.get("receipt");
  if (!receipt && !isEditor(request)) return denied();
  try {
    const db = await getDb();
    if (receipt) {
      if (!z.uuid().safeParse(receipt).success) return apiError(404, "not_found", "Invalid receipt.");
      const [row] = await db
        .select({
          id: corrections.id,
          status: corrections.status,
          slug: profileProposals.slug,
          tournament: tournaments.slug,
          page: pageEdits.page,
        })
        .from(corrections)
        .leftJoin(profileProposals, eq(corrections.id, profileProposals.id))
        .leftJoin(pageEdits, eq(corrections.id, pageEdits.id))
        .leftJoin(tournamentProposals, eq(corrections.id, tournamentProposals.id))
        .leftJoin(tournaments, eq(tournamentProposals.tournamentId, tournaments.id))
        .where(eq(corrections.id, receipt))
        .limit(1);
      return row
        ? apiJson({
            id: row.id,
            status: row.status,
            ...(row.status === "resolved" && row.slug ? { profile: row.slug } : {}),
            ...(row.status === "resolved" && row.page ? { page: row.page } : {}),
            ...(row.status === "resolved" && row.tournament ? { tournament: row.tournament } : {}),
          })
        : apiError(404, "not_found", "No contribution has this receipt.");
    }
    const filters = inboxQuery.safeParse(Object.fromEntries(params));
    if (!filters.success) return validationErrorResponse(filters.error);
    const { category, kind, q, after, limit } = filters.data;
    const typeFilter =
      kind === "report"
        ? and(isNull(profileProposals.id), isNull(tournamentProposals.id), isNull(pageEdits.id))
        : kind
          ? isNotNull({ profile: profileProposals.id, event: tournamentProposals.id, note: pageEdits.id }[kind])
          : undefined;
    // Use a stable keyset so deciding an earlier item never skips the next one.
    // Searching by author, evidence or proposed text could expose private details in URLs.
    const rows = await db
      .select({
        id: corrections.id,
        category: corrections.category,
        subject: corrections.subject,
        change: corrections.change,
        evidence: corrections.evidence,
        createdAt: corrections.createdAt,
        status: corrections.status,
        review: profileProposals.changes,
        tournament: tournaments.slug,
        page: pageEdits.page,
        version: pageEdits.base,
        payload: pageEdits.payload,
      })
      .from(corrections)
      .leftJoin(profileProposals, eq(corrections.id, profileProposals.id))
      .leftJoin(pageEdits, eq(corrections.id, pageEdits.id))
      .leftJoin(tournamentProposals, eq(corrections.id, tournamentProposals.id))
      .leftJoin(tournaments, eq(tournamentProposals.tournamentId, tournaments.id))
      .where(
        and(
          eq(corrections.status, "pending"),
          typeFilter,
          category && eq(corrections.category, category),
          q
            ? sql`(instr(lower(${corrections.subject}),lower(${q})) OR instr(${corrections.id},lower(${q})))`
            : undefined,
          after && sql`(${corrections.createdAt}, ${corrections.id}) > (${after[0]}, ${after[1]})`,
        ),
      )
      .orderBy(asc(corrections.createdAt), asc(corrections.id))
      .limit(limit + 1);
    const last = rows[limit - 1];
    return apiJson({
      next: rows.length > limit ? last.createdAt + "~" + last.id : null,
      items: rows
        .slice(0, limit)
        .map(({ review, tournament, page, version, payload, ...item }) =>
          page && payload
            ? { ...item, pageReview: { page, version, note: JSON.parse(payload) } }
            : review
              ? { ...item, profile: JSON.parse(review) }
              : tournament
                ? { ...item, tournament }
                : item,
        ),
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  if (!isEditor(request)) return denied();
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = correctionDecision.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { id, status } = parsed.data;
  try {
    const db = await getDb();
    if (status === "resolved") {
      const [note] = await db
        .select({ page: pageEdits.page })
        .from(pageEdits)
        .where(eq(pageEdits.id, id))
        .limit(1);
      if (note) {
        if (!parsed.data.publishNote || parsed.data.publishProfile)
          return apiError(400, "confirm_note", "Compare the note and confirm publication.");
        if (!Object.hasOwn(noteTopics, note.page))
          return apiError(409, "removed", "This reference page has moved.");
        const updated = await approveNote(db, id);
        return updated
          ? apiJson(updated)
          : apiError(409, "conflict", "This proposal was reviewed or the note changed. Check the latest page.");
      }
      if (parsed.data.publishNote) return apiError(400, "not_note", "This submission has no reference note.");
      const [suggestion] = await db
        .select({ id: tournamentProposals.id })
        .from(tournamentProposals)
        .where(eq(tournamentProposals.id, id))
        .limit(1);
      if (suggestion)
        return apiError(
          400,
          "confirm_event",
          "Compare the tournament changes before approving this suggestion.",
        );
      const review = await pendingProfile(id);
      if (review) {
        if (!parsed.data.publishProfile)
          return apiError(
            400,
            "confirm_profile",
            "Review the differences and explicitly approve this profile.",
          );
        const result = await approveProfile(id, review);
        return result
          ? apiJson(result)
          : apiError(
              409,
              "conflict",
              "This proposal was reviewed, the profile changed, or the account or lineup link is no longer available. Check the latest profile.",
            );
      }
      if (parsed.data.publishProfile)
        return apiError(400, "not_profile", "This is a correction, not a profile proposal.");
    }
    const [updated] = await db
      .update(corrections)
      .set({ status, reviewedAt: new Date().toISOString() })
      .where(and(eq(corrections.id, id), eq(corrections.status, "pending")))
      .returning({ id: corrections.id, status: corrections.status });
    return updated ? apiJson(updated) : apiError(409, "conflict", "This correction is no longer pending.");
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, PATCH, OPTIONS");
}
