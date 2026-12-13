import { getTournamentBySlug, updateTournament, TournamentConflict } from "@/db/repository";
import {
  declineEntries,
  fileEntry,
  getReceipt,
  listEntries,
  selectedEntries,
  withdrawEntry,
} from "@/db/registrations";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";
import { asEntrant, entryHeader, registrationConflict, registrationState } from "@/lib/registration";
import { entrySchema, registrationDecision } from "@/lib/registration-request";
import { canReview, validKey } from "@/lib/studio/access";
import { notifyTournamentUpdate } from "@/lib/studio/notify";

type Context = { params: Promise<{ slug: string }> };
const missing = () => apiError(404, "not_found", "Tournament not found.");
const denied = () => apiError(403, "key_required", "Enter a tournament or reviewer key.");
const stale = () =>
  apiError(412, "stale", "The tournament or selected entries have changed. Refresh and check them again.");
const badKey = () => apiError(400, "invalid_key", "Use a private 64-character registration key.");
const closed = () => apiError(409, "closed", "Registration is closed or the field is full.");

export async function GET(request: Request, { params }: Context) {
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    const key = request.headers.get(entryHeader);
    if (key !== null) {
      if (!validKey(key)) return badKey();
      const receipt = await getReceipt(current.id, key);
      return receipt ? apiJson(receipt) : apiError(404, "absent", "No entry for this key.");
    }
    if (!(await canReview(request, current))) return denied();
    const offset = Number(new URL(request.url).searchParams.get("offset") ?? 0);
    if (!Number.isInteger(offset) || offset < 0 || offset > 1024)
      return apiError(400, "offset", "Invalid page.");
    return apiJson(await listEntries(current, offset));
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const key = request.headers.get(entryHeader);
  if (!key || !validKey(key)) return badKey();
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return apiError(415, "content_type", "Send registration as JSON.");
  const body = await parseJsonBody(request, 8192);
  if (!body.ok) return body.response;
  const parsed = entrySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    const existing = await getReceipt(current.id, key);
    if (existing) return apiJson(existing);
    if (parsed.data.stamp !== current.updatedAt) return stale();
    if (current.registration?.mode !== "openbracket" || registrationState(current, Date.now()) !== "open")
      return closed();
    const { application } = parsed.data;
    const problem = registrationConflict(current, [application]);
    if (problem) return apiError(409, "conflict", problem);
    const receipt = await fileEntry(current, application, key);
    return receipt
      ? apiJson(receipt, { status: 202 })
      : apiError(
          409,
          "unavailable",
          "The entry may already be awaiting review, the queue may be full or the tournament has changed. Check with the organizer.",
        );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const key = request.headers.get(entryHeader);
  if (!key || !validKey(key)) return badKey();
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    const receipt = await withdrawEntry(current.id, key);
    return receipt ? apiJson(receipt) : apiError(409, "decided", "No pending entry for this key.");
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const current = await getTournamentBySlug((await params).slug);
    if (!current) return missing();
    if (!(await canReview(request, current))) return denied();
    const body = await parseJsonBody(request, 4096);
    if (!body.ok) return body.response;
    const parsed = registrationDecision.safeParse(body.data);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const { stamp, status, ids } = parsed.data;
    if (stamp !== current.updatedAt) return stale();
    if (status === "declined") {
      const rows = await declineEntries(current, ids);
      return rows.length === ids.length ? apiJson({ ids, status, stamp }) : stale();
    }
    const items = await selectedEntries(current, ids);
    if (items.length !== ids.length) return stale();
    const problem = registrationConflict(
      current,
      items.map((item) => item.application),
    );
    if (problem) return apiError(409, "conflict", problem);
    if (current.registration?.mode !== "openbracket" || current.endDate < new Date().toISOString().slice(0, 10))
      return closed();
    // Only the roster changes. Existing seeds, pairings and scores stay intact.
    const participants = [
      ...current.participants,
      ...items.map((item) => asEntrant(item.application, crypto.randomUUID())),
    ];
    const record = await updateTournament(
      current.slug,
      { participants },
      "Organizer",
      "Accepted " + ids.length + (ids.length === 1 ? " registration" : " registrations"),
      current,
      { registrations: ids },
    );
    if (!record) return missing();
    notifyTournamentUpdate(record, ["participants"]);
    return apiJson({ ids, status, stamp: record.updatedAt });
  } catch (error) {
    if (error instanceof TournamentConflict) return stale();
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, PATCH, DELETE, OPTIONS");
}
