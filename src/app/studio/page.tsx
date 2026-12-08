import type { Metadata } from "next";
import { TournamentBuilder } from "@/components/studio/tournament-builder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Studio",
  description:
    "Create and publish esports tournaments with OpenBracket Studio. Zero wikitext, transparent tier rules, and a revision recorded on every save.",
  alternates: {
    canonical: "/studio",
  },
};

export default function StudioCreatePage() {
  return <TournamentBuilder mode="create" />;
}
