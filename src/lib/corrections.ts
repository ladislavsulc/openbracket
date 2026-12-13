import type { ProfileReview } from "./profile-contribution";
import { z } from "zod";

export const categories = [
  "Player",
  "Tournament",
  "Result",
  "Team",
  "Map",
  "Civilization",
  "Game update",
  "Tech tree",
  "Country",
] as const;
export type Category = (typeof categories)[number];
export const reviewTypes = {
  report: "Corrections",
  profile: "Player profiles",
  event: "Tournament edits",
  note: "Page notes",
} as const;
export type ReviewType = keyof typeof reviewTypes;
export type ReviewFilter = { category: Category | ""; kind: ReviewType | ""; q: string };
export const statuses = ["pending", "resolved", "declined"] as const;

export const correctionSchema = z
  .object({
    category: z.enum(categories),
    subject: z.string().trim().min(2, "Name the player, event or page.").max(160),
    change: z.string().trim().min(12, "Explain what should change in at least 12 characters.").max(1200),
    evidence: z
      .string()
      .trim()
      .max(1200)
      .refine((raw) => {
        try {
          const url = new URL(raw);
          return url.protocol === "https:" && !url.username && !url.password && url.hostname.includes(".");
        } catch {
          return false;
        }
      }, "Include a public HTTPS source for the change."),
  })
  .strict();

export type Correction = z.infer<typeof correctionSchema>;
export type ReviewItem = Correction & {
  id: string;
  createdAt: string;
  status: string;
  profile?: ProfileReview;
  tournament?: string;
  pageReview?: import("./page-note").PageReview;
};

export const correctionDecision = z
  .object({
    id: z.uuid(),
    status: z.enum(["resolved", "declined"]),
    publishProfile: z.literal(true).optional(),
    publishNote: z.literal(true).optional(),
  })
  .strict();
