import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import tree from "@/content/aoe2/tech-tree.json";
import { HUB } from "@/lib/aoe2/calendar";
import { civs, checks, patch, techSource } from "@/lib/aoe2/catalog";
import { PageHead, Source } from "@/components/aoe2/elements";
import { CivilizationComparison } from "@/components/aoe2/civilizations";

export const metadata: Metadata = pageMetadata({
  description:
    "Compare AoE2 civilization bonuses, unit availability, unique technologies and ranked results side by side.",
  title: "Compare AoE2 DE civilizations",
  alternates: { canonical: HUB + "/civilizations/compare" },
});
const ids = new Map(civs.map((c, i) => [c.name, i]));
const entries = tree.map((item) => ({
  name: item.name,
  kind: item.kind,
  civs: item.civilizations.map((c) => ids.get(c)!),
}));

function Comparison() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHead title="Compare civilizations" back={[HUB + "/civilizations", "Civilizations"]}>
        <Source href={techSource}>Siege Engineers · Update {patch}</Source>
      </PageHead>
      <CivilizationComparison civs={civs} checks={checks} items={entries} />
    </div>
  );
}

export default withPageSchema(Comparison, metadata, "WebPage");
