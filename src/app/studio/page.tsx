import type { Metadata } from "next";
import { TournamentBuilder } from "@/components/studio/tournament-builder";

export const metadata: Metadata = {
  title: "Studio",
  description:
    "Create an esports tournament, seed your bracket, schedule broadcasts and manage results with OpenBracket Studio.",
  alternates: {
    canonical: "/studio",
  },
};

export default function StudioCreatePage() {
  return <TournamentBuilder />;
}
