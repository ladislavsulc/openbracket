import type { Metadata } from "next";
import { PracticeTournament } from "@/components/studio/practice-tournament";
import { emptySetup, quickDraft } from "@/lib/studio/quick-start";

export const metadata: Metadata = {
  title: "Practice tournament · Organizer training",
  description: "Seed a four-player AoE2 bracket, report scores and preview the final without publishing.",
  robots: { index: false, follow: false },
};

export default function PracticePage() {
  // The sample is generated at build time with the same setup rules as a
  // new event. It has no hosted record, credentials, or public participant IDs.
  const { draft } = quickDraft(
    {
      ...emptySetup,
      name: "Valley Cup · Practice",
      host: "River Club",
      day: "2027-05-01",
      entries: "roster",
      roster: "Hazel\nSage\nFern\nWillow",
    },
    0,
  );
  return <PracticeTournament sample={draft} />;
}
