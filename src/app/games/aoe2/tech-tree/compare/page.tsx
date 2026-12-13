import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { patch, techSource } from "@/lib/aoe2/catalog";
import { compareTech } from "@/lib/aoe2/tech";
import { HUB } from "@/lib/aoe2/calendar";
import { PageHead, Source } from "@/components/aoe2/elements";
import { TechComparison } from "@/components/aoe2/tech-comparison";

export const metadata: Metadata = pageMetadata({
  title: "Compare AoE2 DE units, buildings and technologies",
  description:
    "Compare the cost, production time and base statistics of two units, buildings or technologies in Age of Empires II. Select quantities and share the comparison.",
  alternates: { canonical: compareTech },
});
function Compare() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead title="Compare items" back={[HUB + "/tech-tree", "Tech tree"]}>
        <Source href={techSource}>Siege Engineers · Update {patch}</Source>
      </PageHead>
      <TechComparison />
    </div>
  );
}

export default withPageSchema(Compare, metadata, "WebPage");
