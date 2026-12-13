import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { corrections } from "@/db/schema";
import { publishedNote, proposeNote, recentNotes } from "@/db/page-edits";
import { noteTopics } from "@/lib/aoe2/note-pages.server";
import { pageProposalSchema } from "@/lib/page-note";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";

const missing = () => apiError(404, "not_found", "Choose an existing AoE II reference page.");
const stale = () =>
  apiError(409, "stale", "The published note changed. Compare the latest version before submitting.");

export async function GET(request: Request) {
  const page = new URL(request.url).searchParams.get("page");
  if (page !== null && !Object.hasOwn(noteTopics, page)) return missing();
  try {
    const db = await getDb();
    if (page === null) {
      const updates = (await recentNotes(db)).flatMap((row) => {
        if (!Object.hasOwn(noteTopics, row.page)) return [];
        const [category, title] = noteTopics[row.page];
        return [{ ...row, category, title }];
      });
      return apiJson({ updates });
    }
    const [category, title] = noteTopics[page];
    return apiJson({ page, category, title, ...(await publishedNote(db, page)) });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return apiError(415, "content_type", "Send this contribution as JSON.");
  const body = await parseJsonBody(request, 32_768);
  if (!body.ok) return body.response;
  const parsed = pageProposalSchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const input = parsed.data;
  if (!Object.hasOwn(noteTopics, input.page)) return missing();
  try {
    const db = await getDb();
    const fingerprint = createHash("sha256")
      .update("reference-note-v1:" + JSON.stringify(input))
      .digest("hex");
    const receipt = async () =>
      (
        await db
          .select({ id: corrections.id, status: corrections.status })
          .from(corrections)
          .where(eq(corrections.fingerprint, fingerprint))
          .limit(1)
      )[0];
    const replay = await receipt();
    if (replay) return apiJson(replay, { status: 202 });
    const current = await publishedNote(db, input.page);
    if (current.version !== input.version) return stale();
    if (JSON.stringify(current.note) === JSON.stringify(input.note))
      return apiError(400, "unchanged", "There are no new changes to review.");
    await proposeNote(db, input, noteTopics[input.page], fingerprint);
    const saved = await receipt();
    return saved ? apiJson(saved, { status: 202 }) : stale();
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
