import { z } from "zod";
import { GAME_SLUGS } from "./tournament-values";
import { normalizeCountryCode } from "./countries";

const handle = z
  .string()
  .trim()
  .min(1, "Enter a public player or team name.")
  .max(80)
  .refine(
    (text) => !/[\p{Cc}\u202a-\u202e\u2066-\u2069]|\S+@\S+\.|https?:\/\/|www\.|(?:\d[ .-]?){9}/iu.test(text),
    "Use only public gamer tags or a team name. Leave out contact details and links.",
  );
export const applicationSchema = z
  .object({
    game: z.enum(GAME_SLUGS),
    team: handle.optional(),
    players: z
      .array(
        z
          .object({
            name: handle,
            country: z
              .string()
              .trim()
              .toUpperCase()
              .regex(/^[A-Z]{2}$/)
              .refine((code) => !!normalizeCountryCode(code), "Check the two-letter country code.")
              .optional(),
            profile: z.number().int().min(1).max(9999999999).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(8),
  })
  .strict();

export const entrySchema = z
  .object({
    application: applicationSchema,
    stamp: z.iso.datetime(),
    consent: z.literal(true),
  })
  .strict();

const ids = z
  .array(z.uuid())
  .min(1)
  .max(32)
  .refine((items) => new Set(items).size === items.length, "Select each entry once.");
export const registrationDecision = z.discriminatedUnion("status", [
  z.object({ status: z.literal("accepted"), ids, stamp: z.iso.datetime(), publish: z.literal(true) }).strict(),
  z.object({ status: z.literal("declined"), ids, stamp: z.iso.datetime() }).strict(),
]);
