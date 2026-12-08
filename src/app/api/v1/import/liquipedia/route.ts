import { z } from "zod";
import { parseLiquipediaWikitext } from "@/lib/importers/liquipedia-wikitext";
import {
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { calculateTier } from "@/lib/rules/tier-calculator";
import { GAME_SLUGS } from "@/lib/types";

const importBodySchema = z
  .object({
    wikitext: z.string().trim().min(1).max(200_000),
    gameFallback: z.enum(GAME_SLUGS).optional(),
  })
  .strict();

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = importBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    const result = parseLiquipediaWikitext(parsed.data.wikitext, {
      gameFallback: parsed.data.gameFallback,
    });
    return apiJson({ ...result, tierEvaluation: calculateTier(result.draft) });
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("POST, OPTIONS");
}
