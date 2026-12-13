import { z } from "zod";
import { correctionSchema } from "./corrections";
import type { Category } from "./corrections";

const publicText = z
  .string()
  .trim()
  .min(30, "Use at least 30 characters.")
  .max(1600)
  .refine(
    (text) => !/(?:https?:\/\/|www\.|\S+@\S+\.\S+|<\/?[a-z][^>]*>)/i.test(text),
    "Use plain text without links, contact information or HTML. Add links as sources.",
  );
const source = correctionSchema.shape.evidence.refine(
  (s) => !/[\r\n\t\\]/.test(s) && /^https:\/\//i.test(s),
  "Use a public HTTPS address.",
);
export const pageNoteSchema = z
  .object({
    text: publicText,
    sources: z
      .array(source)
      .min(1, "Cite at least one source.")
      .max(4)
      .refine((xs) => new Set(xs).size === xs.length, "List each source once."),
    spoilers: z.boolean(),
  })
  .strict();
export const pageProposalSchema = z
  .object({
    page: z.string().min(2).max(256),
    version: z.number().int().min(0).max(1_000_000),
    note: pageNoteSchema.nullable(),
    reason: z.string().trim().min(8, "Explain the change in at least eight characters.").max(240),
    evidence: source.optional(),
    publishConsent: z.literal(true),
  })
  .strict()
  .refine((e) => e.note !== null || !!e.evidence, {
    path: ["evidence"],
    message: "Give a source for this removal.",
  });
export type PageNote = z.infer<typeof pageNoteSchema>;
export type PageProposal = z.infer<typeof pageProposalSchema>;
export type PageReview = Pick<PageProposal, "page" | "version" | "note">;
export type PageSnapshot = PageReview & { title: string; category: Category; publishedAt: string | null };
export type PageUpdate = Omit<PageSnapshot, "note" | "publishedAt"> & { publishedAt: string };

export function noteKey(page: string) {
  return "openbracket:reference-note:" + page;
}
export function noteKind(category: Category) {
  switch (category) {
    case "Team":
      return "Use dated results or a team announcement to explain a lineup change.";
    case "Tournament":
      return "Explain a rule, qualifier or change of format. Mark results and revealing details as spoilers.";
    case "Map":
      return "Explain a layout change or the version played in a particular competition.";
    case "Civilization":
    case "Tech tree":
      return "Describe a verified game mechanic or explain when its behavior changed. Include the build number.";
    default:
      return "Add well-sourced competition history that helps readers understand this page.";
  }
}
