import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import tree from "@/content/aoe2/tech-tree.json";
import { civs, patch, techSource } from "@/lib/aoe2/catalog";
import { HUB } from "@/lib/aoe2/calendar";
import { PageHead, Source } from "@/components/aoe2/elements";
import { compareTech } from "@/lib/aoe2/tech";
import { TechIndex } from "@/components/aoe2/tech-index";

export const metadata: Metadata = pageMetadata({
  description:
    "Search the Age of Empires II DE tech tree for costs, upgrades and statistics, then compare what each civilization can train or research.",
  title: "AoE2 DE tech tree · Units, buildings and technologies",
  alternates: { canonical: HUB + "/tech-tree" },
});
function Tree() {
  return (
    <>
      <PageHead
        title="Tech tree"
        actions={
          <div className="flex flex-wrap gap-2">
            <a className="control" href={HUB + "/civilizations/compare"}>
              Compare civilizations
            </a>
            <a className="control primary" href={compareTech}>
              <ArrowLeftRight size={16} /> Compare items
            </a>
          </div>
        }
      >
        Look up base costs, training times, stats and availability by civilization.
        <div className="mt-2">
          <Source href={techSource}>Siege Engineers · Update {patch}</Source>
        </div>
      </PageHead>
      <TechIndex items={tree} civs={civs.map((c) => c.name)} />
    </>
  );
}

export default withPageSchema(Tree, metadata, "CollectionPage");
