import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { uniqueResearch } from "@/lib/aoe2/guides";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeftRight, ChevronRight } from "lucide-react";
import tree from "@/content/aoe2/tech-tree.json";
import { civs, patch, techSource } from "@/lib/aoe2/catalog";
import { HUB } from "@/lib/aoe2/calendar";
import { civPath } from "@/lib/aoe2/identity";
import {
  compareTech,
  techStats,
  displayStat,
  techSlug,
  techPath,
  kindLabel,
  costText,
  type TechValues,
} from "@/lib/aoe2/tech";
import { PageHead, SectionHead, Source } from "@/components/aoe2/elements";
import { KindIcon } from "@/components/aoe2/tech-elements";

const items = new Map(tree.map((t) => [techSlug(t.kind, t.name), t]));
export const dynamicParams = false;
export function generateStaticParams() {
  return [...items.keys()].map((slug) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = items.get((await params).slug);
  if (!item) notFound();
  return pageMetadata({
    description:
      item.name +
      " in Age of Empires II. Check costs, base values and availability across civilizations. Compare two items side by side.",
    title: item.name + " · AoE2 " + kindLabel(item.kind).toLowerCase(),
    alternates: { canonical: techPath(item.kind, item.name) },
  });
}

function Values({ values, kind }: { values: TechValues; kind: string }) {
  const time = kind === "Tech" ? "Research" : kind === "Building" ? "Construction" : "Training";
  const stats = [
    ...Object.entries(values.cost),
    [time + " time", values.time != null ? values.time + " s" : null],
    ...techStats.map(([key, label, unit]) => [label, displayStat(values[key], unit)]),
  ];
  return (
    <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map(
        ([label, amount]) =>
          amount != null && (
            <div className="rounded-lg border border-line bg-surface px-4 py-3" key={label}>
              <dt className="table-label">{label}</dt>
              <dd className="mt-1 font-display text-xl font-bold tabular-nums">{amount}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

export default async function TechDetail({ params }: Props) {
  const item = items.get((await params).slug);
  if (!item) notFound();
  const research = item.kind === "Tech" ? uniqueResearch.get(item.name) : null;
  const unavailable = civs.map((c) => c.name).filter((name) => !item.civilizations.includes(name));
  return (
    <>
      <StructuredData
        subject={{
          type: "DefinedTerm",
          name: item.name,
          path: techPath(item.kind, item.name),
          description: kindLabel(item.kind) + " in Age of Empires II",
        }}
      />
      <PageHead
        title={item.name}
        back={[HUB + "/tech-tree", "Tech tree"]}
        actions={
          <a className="control primary" href={compareTech + "?a=" + techSlug(item.kind, item.name)}>
            <ArrowLeftRight size={16} /> Compare{" "}
            {item.kind === "Tech" ? "technologies" : item.kind === "Building" ? "buildings" : "units"}
          </a>
        }
      >
        <span className="flex items-center gap-2">
          <KindIcon kind={item.kind} />
          {kindLabel(item.kind)}
        </span>
        <div className="mt-1">
          <Source href={techSource}>Siege Engineers · Update {patch}</Source>
        </div>
      </PageHead>
      {research && (
        <section className="mb-7 border-y border-line py-5">
          <h2 className="table-label">
            <a className="text-ice underline underline-offset-4" href={civPath(research.civilization)}>
              {research.civilization}
            </a>{" "}
            · Unique technology
          </h2>
          <p className="mt-2 leading-7">{research.effect}</p>
        </section>
      )}
      <SectionHead title="Base values" />
      {item.variants.map((values, i) => (
        <div key={i}>
          {item.variants.length > 1 && (
            <h3 className="mt-5 text-sm font-medium">
              Variant {i + 1} · {costText(values) || "No resource cost listed"}
            </h3>
          )}
          <Values values={values} kind={item.kind} />
        </div>
      ))}
      <p className="mt-3 text-sm leading-6 text-pewter">
        Values exclude upgrades and civilization bonuses.{" "}
        {item.variants.length > 1 && "The game data lists multiple production variants."}
      </p>
      <section className="mt-8">
        <SectionHead
          title={
            "Available to " +
            item.civilizations.length +
            (item.civilizations.length === 1 ? " civilization" : " civilizations")
          }
        />
        <div className="mt-2 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {item.civilizations.map((name) => (
            <a
              key={name}
              href={civPath(name)}
              className="row-link flex items-center justify-between gap-2 py-3 text-sm"
            >
              <span className="row-title">{name}</span>
              <ChevronRight size={15} className="text-meta" aria-hidden />
            </a>
          ))}
        </div>
      </section>
      {!!unavailable.length && (
        <details className="mt-6 text-sm">
          <summary className="py-2 font-semibold">Missing from {unavailable.length} civilization trees</summary>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-3">
            {unavailable.map((name) => (
              <a key={name} className="text-pewter hover:text-amber" href={civPath(name)}>
                {name}
              </a>
            ))}
          </div>
        </details>
      )}
      <PageNotes page={techPath(item.kind, item.name)} />
    </>
  );
}
