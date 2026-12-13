"use client";

import { useMemo } from "react";
import { searchText } from "@/lib/aoe2/calendar";
import { type TechItem } from "@/lib/aoe2/tech";
import { TechRow } from "./tech-elements";
import { Choice, Count, Filters, Pager, pageSlice, SearchBox, selectPage, useFilters } from "./directory";

export function TechIndex({ items, civs }: { items: TechItem[]; civs: string[] }) {
  const { values, change, reset, filtered } = useFilters({ q: "", civ: "", kind: "", page: "1" });
  const results = useMemo(() => {
    const term = searchText(values.q);
    return items.filter(
      (t) =>
        (!values.kind || t.kind === values.kind) &&
        (!values.civ || t.civilizations.includes(values.civ)) &&
        searchText(t.name).includes(term),
    );
  }, [items, values.q, values.civ, values.kind]);
  const page = pageSlice(results, values.page);
  return (
    <div id="directory" tabIndex={-1} className="focus:outline-none">
      <div className="flex flex-wrap gap-2.5">
        <SearchBox
          label="Search the tech tree"
          placeholder="Unit or tech"
          value={values.q}
          onChange={(q) => change({ q })}
        />
        <Filters count={[values.civ, values.kind].filter(Boolean).length}>
          <Choice
            label="Civilization"
            value={values.civ}
            onChange={(civ) => change({ civ })}
            options={[["", "All civilizations"], ...civs]}
          />
          <Choice
            label="Item type"
            value={values.kind}
            onChange={(kind) => change({ kind })}
            options={[
              ["", "All types"],
              ["Unit", "Units"],
              ["Tech", "Technologies"],
              ["Building", "Buildings"],
            ]}
          />
        </Filters>
      </div>
      <Count count={results.length} unit="entry" reset={filtered ? reset : undefined} />
      {page.shown.map((item) => (
        <TechRow item={item} key={item.kind + item.name} />
      ))}
      <Pager {...page} onChange={(next) => selectPage(next, change)} />
    </div>
  );
}
