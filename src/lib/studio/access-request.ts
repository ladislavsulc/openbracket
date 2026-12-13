import { z } from "zod";

export const replaceAccessRequest = z
  .object({
    stamp: z.iso.datetime(),
    revokeScorekeepers: z.literal(true),
  })
  .strict();
