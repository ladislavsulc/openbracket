import { accountConflict } from "@/lib/aoe2/accounts";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { corrections } from "@/db/schema";
import { publishedProfile, storeProposal } from "@/db/profile-proposals";
import { reviewedEloId } from "@/lib/aoe2/identity";
import { playerInputSchema } from "@/lib/types";
import { profileDiff, proposalSchema, proposalSlug, proposedProfile } from "@/lib/profile-contribution";
import {
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/api-http";

export async function GET(request: Request) {
  const slug = proposalSlug.safeParse(new URL(request.url).searchParams.get("slug"));
  if (!slug.success) return validationErrorResponse(slug.error);
  try {
    const record = await publishedProfile(slug.data);
    if (record && record.game !== "aoe2")
      return apiError(409, "occupied", "Another game uses this address. Choose a different one.");
    return apiJson({ profile: record });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return apiError(415, "content_type", "Send this contribution as JSON.");
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;
  const result = proposalSchema.safeParse(body.data);
  if (!result.success) return validationErrorResponse(result.error);
  const input = result.data;
  try {
    const db = await getDb();
    const fingerprint = createHash("sha256")
      .update("profile-v1:" + JSON.stringify(input))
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
    if (reviewedEloId(input.slug) !== input.eloId)
      return apiError(409, "identity", "Start from the linked tournament player to edit this profile.");
    if (accountConflict(input.eloId, input.rankedId))
      return apiError(
        409,
        "identity",
        "This conflicts with a reviewed DE account. Report a mismatch with sources on the coverage page.",
      );
    const previous = await publishedProfile(input.slug);
    if (previous && previous.game !== "aoe2")
      return apiError(409, "occupied", "That address belongs to another game.");
    if ((previous?.updatedAt ?? null) !== input.stamp)
      return apiError(
        409,
        "stale",
        "The published profile has changed. Check the latest version before submitting.",
      );
    if (input.eloId) {
      const { byPlayer } = await import("@/lib/aoe2/catalog");
      const player = byPlayer.get(input.eloId);
      if (!player)
        return apiError(404, "unknown_player", "This tournament player is missing from the archive.");
    }
    const next = playerInputSchema.safeParse(proposedProfile(input, previous));
    if (!next.success) return validationErrorResponse(next.error);
    const review = { previous, next: next.data };
    if (!profileDiff(review).length) return apiError(400, "unchanged", "There are no new changes to review.");
    await storeProposal(db, fingerprint, review);
    return apiJson(await receipt(), { status: 202 });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
