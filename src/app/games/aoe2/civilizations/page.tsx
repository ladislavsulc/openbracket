import { PageSchema } from "@/components/structured-data";
import { civPath } from "@/lib/aoe2/identity";
import { origin, pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { HUB } from "@/lib/aoe2/calendar";
import { civs, checks, patch, techSource } from "@/lib/aoe2/catalog";
import { PageHead, Source } from "@/components/aoe2/elements";
import { CivilizationIndex } from "@/components/aoe2/civilizations";

export const metadata: Metadata = pageMetadata({
  description:
    "Explore every supported Age of Empires II civilization, with bonuses, unique units, technologies and ranked statistics.",
  title: "Age of Empires II DE civilizations",
  alternates: { canonical: HUB + "/civilizations" },
});

export default function Civilizations() {
  return (
    <>
      <PageSchema metadata={metadata} type="CollectionPage" entity={{
        "@type": "ItemList",
        itemListElement: civs.map((civ, index) => ({
          "@type": "ListItem", position: index + 1, name: civ.name, url: origin + civPath(civ.name),
        })),
      }} />
      <PageHead
        title="Civilizations"
        actions={
          <a className="control primary" href={HUB + "/civilizations/compare"}>
            <ArrowLeftRight size={16} aria-hidden /> Compare civilizations
          </a>
        }
      >
        {civs.length} competitive civilizations · Find a specialty, unique unit or upgrade.
        <div className="mt-2">
          <Source href={techSource}>Siege Engineers · Update {patch}</Source>
        </div>
      </PageHead>
      <CivilizationIndex civs={civs} checks={checks} />
    </>
  );
}
