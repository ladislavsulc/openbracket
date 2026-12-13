"use client";

import { ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { useMemo } from "react";
import { day, searchText } from "@/lib/aoe2/calendar";
import { civPath } from "@/lib/aoe2/identity";
import { mapSlugFromName } from "@/lib/maps";
import type { GameRelease } from "@/lib/aoe2/news";
import { Choice, Count, Filters, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";

export function ReleaseIndex({ rows }: { rows: GameRelease[] }) {
  const { values, change, reset, filtered } = useFilters({
    q: "",
    topic: "",
    civ: "",
    map: "",
    year: "",
    page: "1",
  });
  const years = useMemo(() => [...new Set(rows.map((item) => item.date.slice(0, 4)))], [rows]);
  const topics = useMemo(() => [...new Set(rows.flatMap((item) => item.topics))].sort(), [rows]);
  const civs = useMemo(() => [...new Set(rows.flatMap((item) => item.civilizations))].sort(), [rows]);
  const maps = useMemo(() => [...new Set(rows.flatMap((item) => item.maps))].sort(), [rows]);
  const matches = useMemo(() => {
    const terms = values.q.split(/\s+/).map(searchText).filter(Boolean);
    return rows.filter((item) => {
      if (
        (values.topic && !item.topics.includes(values.topic)) ||
        (values.civ && !item.civilizations.includes(values.civ)) ||
        (values.map && !item.maps.includes(values.map)) ||
        (values.year && !item.date.startsWith(values.year))
      )
        return false;
      const text = searchText(
        [
          item.kind,
          item.version,
          item.date,
          ...item.civilizations,
          ...item.maps,
          ...item.topics,
          item.summary,
        ].join(" "),
      );
      return terms.every((t) => text.includes(t));
    });
  }, [rows, values]);
  const page = pageSlice(matches, values.page, 12);
  return (
    <section id="directory" tabIndex={-1} aria-label="Patch archive" className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search builds and topics"
          placeholder="Build or topic"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.year, values.topic, values.civ, values.map].filter(Boolean).length}>
          <Choice
            label="Year"
            value={values.year}
            onChange={(year) => change({ year })}
            options={[["", "All years"], ...years]}
          />
          <Choice
            label="Topic"
            value={values.topic}
            onChange={(topic) => change({ topic })}
            options={[["", "All topics"], ...topics]}
          />
          <Choice
            label="Civilization"
            value={values.civ}
            onChange={(civ) => change({ civ })}
            options={[["", "All civilizations"], ...civs]}
          />
          <Choice
            label="Map"
            value={values.map}
            onChange={(map) => change({ map })}
            options={[["", "All maps"], ...maps]}
          />
        </Filters>
      </div>
      <Count count={matches.length} unit="release" reset={filtered ? reset : undefined} />
      {!matches.length && (
        <p className="my-4 text-sm leading-6 text-pewter">
          Try a build number or remove a filter. Older notes sometimes group several civilizations under a
          general heading.
        </p>
      )}
      {page.shown.map((item) => (
        <article key={item.url} className="border-b border-line py-5 first:pt-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="small-title">
              <a
                className="inline-flex items-center gap-1.5 hover:text-amber"
                href={item.url}
                target="_blank"
                rel="noreferrer"
              >
                {item.kind} {item.version}
                <ArrowUpRight size={16} className="text-amber" aria-hidden />
              </a>
            </h2>
            <time className="text-sm text-pewter" dateTime={item.date}>
              {day(item.date)}
            </time>
          </div>
          {item.summary && <p className="mt-2 max-w-2xl text-sm leading-6 text-chalk/95">{item.summary}</p>}
          {!!item.topics.length && (
            <p className="mt-2 text-[13px] leading-5 text-pewter">{item.topics.join(" · ")}</p>
          )}
          {!!item.civilizations.length && (
            <details className="mt-2">
              <summary className="cursor-pointer py-1 text-[13px] font-medium text-amber">
                {item.civilizations.length === 1
                  ? item.civilizations[0] + " notes"
                  : item.civilizations.length + " civilization sections"}
              </summary>
              <div className="my-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {item.civilizations.map((name) => (
                  <a className="py-1 text-ice hover:underline" key={name} href={civPath(name)}>
                    {name}
                  </a>
                ))}
              </div>
            </details>
          )}
          {!!item.maps.length && (
            <details className="mt-2">
              <summary className="cursor-pointer py-1 text-[13px] font-medium text-amber">
                {item.maps.length === 1 ? item.maps[0] + " map notes" : item.maps.length + " maps mentioned"}
              </summary>
              <div className="my-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {item.maps.map((name) => (
                  <a
                    className="py-1 text-ice hover:underline"
                    key={name}
                    href={"/maps/" + mapSlugFromName(name)}
                  >
                    {name}
                  </a>
                ))}
              </div>
            </details>
          )}
        </article>
      ))}
      <Pager {...page} onChange={(next) => selectPage(next, change)} />
      <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-pewter">
        <SlidersHorizontal aria-hidden size={14} className="mt-0.5 shrink-0" />
        Filters use named sections and map rotations in official patch notes. Some changes appear only in the
        article text.
      </p>
    </section>
  );
}
