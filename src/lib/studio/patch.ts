import { z } from "zod";
import { correctionSchema } from "../corrections";
import { tournamentInputSchema } from "../types";

// Zod 4's `.partial()` re-applies field defaults, which would clobber the
// stored record on merge, so defaults are stripped before making fields optional.
const NULLABLE_OPTIONAL_KEYS = new Set([
  "shortName",
  "gameVersion",
  "logoSvg",
  "logoUrl",
  "accentColor",
  "crowdfundingGoalUsd",
  "teamSize",
  "registration",
  "matchRules",
]);

const fields = Object.fromEntries(
  Object.entries(tournamentInputSchema.shape).map(([key, field]) => {
    const base = field instanceof z.ZodDefault ? field.removeDefault() : field;
    return [key, NULLABLE_OPTIONAL_KEYS.has(key) ? base.nullable().optional() : base.optional()];
  }),
);
export const patchBodySchema = z
  .object({
    ...fields,
    editSummary: z.string().trim().min(1).max(240).optional(),
    actor: z.string().trim().min(1).max(80).default("Organizer"),
  })
  .strict();

export const suggestionSchema = z
  .object({
    stamp: z.iso.datetime(),
    summary: z.string().trim().min(8, "Explain what changed in at least eight characters.").max(240),
    actor: z.string().trim().max(80).optional(),
    evidence: correctionSchema.shape.evidence,
    changes: z
      .object(
        Object.fromEntries(
          Object.entries(fields).filter(([key]) => key !== "slug" && key !== "verifiedOrganizer"),
        ),
      )
      .strict(),
  })
  .strict();

export const createBodySchema = tournamentInputSchema
  .safeExtend({
    actor: z.string().trim().min(1).max(80).default("Organizer"),
    action: z.enum(["create", "import"]).default("create"),
  })
  .strict();

export const suggestionDecision = z.discriminatedUnion("status", [
  z
    .object({ id: z.uuid(), status: z.literal("resolved"), stamp: z.iso.datetime(), publish: z.literal(true) })
    .strict(),
  z.object({ id: z.uuid(), status: z.literal("declined") }).strict(),
]);
