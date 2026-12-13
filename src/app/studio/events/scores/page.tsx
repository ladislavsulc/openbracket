import type { Metadata } from "next";
import { ScoreDesk } from "@/components/studio/score-desk";

export const metadata: Metadata = { title: "Score desk", robots: { index: false, follow: false } };

export default function ScoresPage() {
  return <ScoreDesk />;
}
