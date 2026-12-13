import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { boardPath } from "@/lib/aoe2/match-rules";
import { DraftBoard } from "@/components/aoe2/draft-board";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 map and civilization draft",
  description:
    "Plan an Age of Empires II series, take turns picking and banning maps and civilizations, and share the next turn by link.",
  alternates: { canonical: boardPath },
});

function GameDraft() {
  return <DraftBoard />;
}

export default withPageSchema(GameDraft, metadata, "WebPage");
