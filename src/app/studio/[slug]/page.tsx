import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TournamentBuilder } from "@/components/studio/tournament-builder";
import { getTournamentBySlug } from "@/db/repository";

export const dynamic = "force-dynamic";

interface StudioEditPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: StudioEditPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  return {
    title: tournament ? `Edit: ${tournament.name}` : "Studio",
    robots: { index: false },
  };
}

export default async function StudioEditPage({ params }: StudioEditPageProps) {
  const { slug } = await params;
  const tournament = await getTournamentBySlug(slug);
  if (!tournament) notFound();

  return <TournamentBuilder mode="edit" initialData={tournament} />;
}
