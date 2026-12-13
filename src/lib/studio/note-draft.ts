import { z } from "zod";
import type { PageSnapshot } from "../page-note";

const fields = z
  .object({
    version: z.number().int().nonnegative(),
    text: z.string().max(1600),
    sources: z.array(z.string().max(1200)).min(1).max(4),
    reason: z.string().max(240),
    spoilers: z.boolean(),
    remove: z.boolean(),
    evidence: z.string().max(1200),
  })
  .strict();

export type NoteDraft = z.infer<typeof fields>;

export function originalNote(page: PageSnapshot): NoteDraft {
  return {
    version: page.version,
    text: page.note?.text ?? "",
    sources: page.note?.sources ?? [""],
    spoilers: page.note?.spoilers ?? (page.category === "Tournament" || page.category === "Team"),
    reason: "",
    remove: false,
    evidence: "",
  };
}

export function readDraft(value: string | null) {
  try {
    const parsed = fields.safeParse(JSON.parse(value || "null"));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function proposedNote({ text, sources, spoilers, remove }: NoteDraft) {
  return remove ? null : { text, sources: sources.filter((s) => s.trim()), spoilers };
}
