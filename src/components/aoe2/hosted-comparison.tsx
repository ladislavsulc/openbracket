"use client";

import { useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { EO, day, number, range } from "@/lib/aoe2/calendar";
import { compareHosted } from "@/lib/aoe2/coverage";
import { listings } from "@/lib/aoe2/listings";
import type { LocalIndex } from "@/lib/aoe2/local";
import type { Competition } from "@/lib/aoe2/catalog";
import { editPath } from "@/lib/studio/policy";

type Row = ReturnType<typeof compareHosted>[number];

function SourceLine({
  label,
  href,
  source,
  count,
  checked,
}: {
  label: string;
  href: string;
  source: { start: string; end: string; prize?: number | null };
  count?: number | null;
  checked?: string | null;
}) {
  const external = href.startsWith("https://");
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
      <div>
        <a
          className="inline-flex min-h-7 items-center gap-1 font-medium text-chalk hover:text-amber"
          href={href}
          {...(external ? { rel: "noreferrer", target: "_blank" } : {})}
        >
          {label} {external && <ArrowUpRight size={14} aria-hidden />}
        </a>
        <p className="text-xs leading-5 text-pewter">
          {range(source.start, source.end)}
          {source.prize != null && " · $" + number(source.prize)}
        </p>
      </div>
      <div className="text-xs leading-5 text-pewter">
        {count != null && <p className="font-medium text-chalk">{number(count)} series</p>}
        {checked && <p>Checked {day(checked.slice(0, 10))}</p>}
      </div>
    </div>
  );
}

function Comparison({ row }: { row: Row }) {
  const { slug, event, hosted, rated, announcements, reported, scoreGap, datesOrPrize } = row;
  const path = editPath(slug);
  return (
    <details className="group border-b border-line">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm hover:text-amber">
        <span className="min-w-36 flex-1 font-medium [overflow-wrap:anywhere]">{event.name}</span>
        <span className={row.different ? "text-amber" : "text-pewter"}>
          {scoreGap
            ? number(hosted) + " vs " + number(reported!) + " series"
            : datesOrPrize
              ? "Event details differ"
              : "Details compared"}
        </span>
        <ChevronDown size={16} className="text-pewter group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mb-3 rounded-lg border border-line bg-surface px-4">
        <div className="divide-y divide-line">
          <SourceLine label="OpenBracket" href={event.href} source={event} count={hosted} />
          {rated && (
            <SourceLine
              label="AoE Tournament Elo"
              href={EO + rated.path}
              source={rated}
              count={reported}
              checked={rated.resultsChecked}
            />
          )}
          {announcements.map((item) => (
            <SourceLine
              key={item.slug}
              label={item.sourceName}
              href={item.source}
              source={item}
              checked={item.detailsChecked ?? item.checked}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line py-2 text-sm">
          {rated && (
            <a
              className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-amber"
              href={path + (path.includes("?") ? "&" : "?") + "step=bracket&tool=source"}
            >
              Review source scores <ArrowRight size={15} aria-hidden />
            </a>
          )}
          <a className="inline-flex min-h-10 items-center gap-1.5 font-medium text-ice" href={path}>
            Check event details
          </a>
        </div>
      </div>
    </details>
  );
}

export function HostedComparison({ data, events }: { data: LocalIndex; events: readonly Competition[] }) {
  const [limit, more] = useState(6);
  const rows = compareHosted(data, events, listings);
  if (!rows.length) return null;
  return (
    <section className="mt-8">
      <h2 className="section-title">Hosted tournaments</h2>
      <p className="mb-2 mt-3 text-sm leading-6 text-pewter">
        Compare published results with the latest archived score tables. Sources may cover different stages,
        dates or prize pools. Open an event to check the sources and suggest changes. Scores stay private in
        your draft until approved or published.
      </p>
      {rows.slice(0, limit).map((row) => (
        <Comparison key={row.slug} row={row} />
      ))}
      {rows.length > limit && (
        <button type="button" className="more-link mt-3" onClick={() => more(limit + 10)}>
          Show more comparisons
        </button>
      )}
    </section>
  );
}
