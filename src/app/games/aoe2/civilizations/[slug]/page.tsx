import { PageNotes } from "@/components/aoe2/page-notes";
import { StructuredData } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import { guides, guideBuild } from "@/lib/aoe2/guides";
import { costText, techPath } from "@/lib/aoe2/tech";
import { releasesAbout } from "@/lib/aoe2/news";
import { CivilizationStats } from "@/components/aoe2/ranked-summaries";
import type { Metadata } from "next";
import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { notFound } from "next/navigation";
import tree from "@/content/aoe2/tech-tree.json";
import { byCiv, checks, patch, techSource } from "@/lib/aoe2/catalog";
import { HUB, day } from "@/lib/aoe2/calendar";
import { civPath } from "@/lib/aoe2/identity";
import { PageHead, SectionHead, Source } from "@/components/aoe2/elements";
import { KindIcon, UniqueLinks } from "@/components/aoe2/tech-elements";
import { Availability } from "@/components/aoe2/civilizations";

export const dynamicParams = false;
export function generateStaticParams() {
  return [...byCiv.keys()].map((slug) => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const civ = byCiv.get((await params).slug);
  if (!civ) notFound();
  return pageMetadata({
    title: civ.name + " · AoE2 DE tech tree",
    description:
      civ.name +
      " civilization guide. Find unique units, technologies, missing upgrades and a side-by-side comparison with every civilization.",
    alternates: { canonical: civPath(civ.name) },
  });
}

export default async function CivilizationPage({ params }: Props) {
  const civ = byCiv.get((await params).slug);
  if (!civ) notFound();
  const guide = guides[civ.name];
  const history = releasesAbout(civ.name);
  const url = HUB + "/tech-tree?civ=" + encodeURIComponent(civ.name);
  const items = tree.filter((item) => item.civilizations.includes(civ.name));
  const options = checks.map((label) => ({
    label,
    kind: tree.find((t) => t.name === label)!.kind,
    exists: civ.available.includes(label),
  }));
  return (
    <>
      <StructuredData
        subject={{
          type: "DefinedTerm",
          name: civ.name,
          path: civPath(civ.name),
          description: civ.focus + " civilization in Age of Empires II",
        }}
      />
      <PageHead
        title={civ.name}
        back={[HUB + "/civilizations", "Civilizations"]}
        actions={
          <a
            className="control primary"
            href={HUB + "/civilizations/compare?a=" + encodeURIComponent(civ.name)}
          >
            <ArrowLeftRight size={16} aria-hidden />
            Compare civilizations
          </a>
        }
      >
        {civ.focus} civilization
      </PageHead>
      <div className="grid gap-x-12 gap-y-6 border-y border-line py-6 md:grid-cols-2">
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="small-title">Civilization bonuses</h2>
            <span className="table-label">Update {guideBuild}</span>
          </div>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-6 text-chalk/90 marker:text-amber">
            {guide.bonuses.map((text) => (
              <li className="pl-1" key={text}>
                {text}
              </li>
            ))}
          </ul>
          <h3 className="table-label mt-5 !text-emerald">Team bonus</h3>
          <p className="mt-1 text-sm leading-6">{guide.team}</p>
        </section>
        <div>
          <section>
            <h2 className="small-title mb-2">Unique units</h2>
            <UniqueLinks kind="Unit" items={civ.units} />
          </section>
          <section className="mt-5">
            <h2 className="small-title mb-1">Unique technologies</h2>
            {civ.techs.map((name) => {
              const tech = items.find((row) => row.kind === "Tech" && row.name === name)!;
              return (
                <a className="row-link block py-3 last:pb-0" key={name} href={techPath("Tech", name)}>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="row-title inline-flex items-center gap-2 text-sm">
                      <KindIcon kind="Tech" />
                      {name}
                    </span>
                    <span className="text-[13px] text-pewter tabular-nums">{costText(tech.variants[0])}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-chalk/90">{guide.research[name]}</p>
                </a>
              );
            })}
          </section>
        </div>
      </div>
      <div className="split mt-8">
        <section>
          <SectionHead title="Key upgrades & units" />
          <Availability choices={options} />
        </section>
        <aside className="aside">
          <CivilizationStats name={civ.name} />
          <section>
            <SectionHead title={civ.name + " tech tree"} />
            <div className="mt-3">
              {Object.entries({ Unit: "units", Tech: "technologies", Building: "buildings" }).map(
                ([kind, label]) => (
                  <a
                    key={kind}
                    href={url + "&kind=" + kind}
                    className="row-link flex items-center justify-between py-3.5 text-sm"
                  >
                    <span className="row-title">
                      {items.filter((t) => t.kind === kind).length} {label}
                    </span>
                    <ArrowRight size={16} className="text-amber" aria-hidden />
                  </a>
                ),
              )}
            </div>
          </section>
          {!!history.length && (
            <section>
              <SectionHead
                title="Patch notes"
                href={HUB + "/updates?civ=" + encodeURIComponent(civ.name)}
                link="All notes"
              />
              <p className="mt-2 text-sm text-pewter">Recent releases with a {civ.name} section</p>
              {history.slice(0, 3).map((row) => (
                <a
                  href={row.url}
                  key={row.url}
                  target="_blank"
                  rel="noreferrer"
                  className="row-link flex flex-wrap items-center justify-between gap-1 py-3 text-sm"
                >
                  <span className="row-title">{row.title} ↗</span>
                  <time dateTime={row.date} className="text-xs text-pewter">
                    {day(row.date)}
                  </time>
                </a>
              ))}
            </section>
          )}
          <Source href={techSource}>Siege Engineers · Update {patch}</Source>
        </aside>
      </div>
      <PageNotes page={civPath(civ.name)} />
    </>
  );
}
