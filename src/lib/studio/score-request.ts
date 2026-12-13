import { z } from "zod";
import { bracketMatchSchema, seriesGameSchema } from "../types";

const stamp = z.iso.datetime();
const score = z.number().int().min(0).max(15);
export const createPassRequest = z
  .object({
    stamp,
    label: z
      .string()
      .trim()
      .min(1)
      .max(48)
      .refine((label) => !/[\r\n@]/.test(label), "Use a public display name."),
    hours: z.number().int().min(1).max(72),
    matchId: bracketMatchSchema.shape.id.optional(),
  })
  .strict();
export const revokePassRequest = z.object({ id: z.uuid() }).strict();
export const scoreRequest = z
  .object({
    stamp,
    matchId: bracketMatchSchema.shape.id,
    a: score,
    b: score,
    status: z.enum(["live", "completed"]),
    games: z.array(seriesGameSchema.strict()).min(1).max(15).optional(),
  })
  .strict();
