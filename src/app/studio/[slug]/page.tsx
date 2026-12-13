import type { Metadata } from "next";
import { TournamentBuilder } from "@/components/studio/tournament-builder";

export const metadata: Metadata = { title: "Edit tournament", robots: { index: false } };

export default async function StudioEditPage({ params }: { params: Promise<{ slug: string }> }) {
  return <TournamentBuilder editSlug={(await params).slug} />;
}
