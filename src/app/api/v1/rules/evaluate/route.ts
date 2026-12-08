import { z } from "zod";
import { evaluateHomepageVisibility } from "@/lib/rules/homepage-visibility";
import { calculateTier } from "@/lib/rules/tier-calculator";
import {
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { tournamentInputSchema } from "@/lib/types";

const input = tournamentInputSchema.shape;
const evaluateBodySchema = z
  .object({
    game: input.game,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
    prizePoolUsd: input.prizePoolUsd,
    participantCount: input.participantCount,
    topRankedCount: input.topRankedCount,
    format: input.format,
    qualificationModel: input.qualificationModel,
    isLan: input.isLan,
    verifiedOrganizer: input.verifiedOrganizer,
    now: z.coerce.date().optional(),
  })
  .strict();

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = evaluateBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { now, ...candidate } = parsed.data;

  try {
    const tierEvaluation = calculateTier(candidate);
    const visibility = evaluateHomepageVisibility(
      {
        game: candidate.game,
        tier: tierEvaluation.tier,
        startDate: candidate.startDate,
        endDate: candidate.endDate,
        status: candidate.status,
      },
      now
    );
    return apiJson({
      candidate,
      tierEvaluation,
      visibility,
      evaluatedAt: (now ?? new Date()).toISOString(),
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("POST, OPTIONS");
}
