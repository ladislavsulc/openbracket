"use client";

import { ArrowRight } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { gameCalendar } from "@/lib/aoe2/listings";
import { HUB, range, searchText } from "@/lib/aoe2/calendar";
import { loadCatalog, playerSearch, type Catalog } from "@/lib/aoe2/client";
import type { ExplorerItem } from "./tournament-format";

export function RelatedEvents({ query, items }: { query: string; items: ExplorerItem[] }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const search = useDeferredValue(query.trim());
  useEffect(() => {
    if (!search || catalog) return;
    let cancelled = false;
    loadCatalog()
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [search, catalog]);
  const entries = useMemo(() => {
    if (!catalog || !search) return [];
    const tokens = search.split(/\s+/).map(searchText).filter(Boolean);
    const names = new Map(catalog.players.map((p) => [p.id, playerSearch(p)]));
    const native = items.flatMap((item) => item.calendar ?? []);
    return gameCalendar(catalog.events, native).filter((event) => {
      if (event.slug) return false;
      const title = searchText(event.name + " " + event.start.slice(0, 4));
      return (
        tokens.length &&
        tokens.every(
          (term) => title.includes(term) || event.entrants.some((id) => names.get(id)?.includes(term)),
        )
      );
    });
  }, [catalog, search, items]);
  if (!entries.length) return null;
  return (
    <section className="my-7 border-t border-line pt-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="small-title">From the AoE2 archive</h2>
        <a className="more-link" href={HUB + "/tournaments?q=" + encodeURIComponent(search)}>
          See all matches <ArrowRight size={14} aria-hidden />
        </a>
      </div>
      {entries.slice(0, 4).map((row) => (
        <a
          className="row-link flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm"
          href={row.href}
          key={row.href}
        >
          <span className="row-title">{row.name}</span>
          <span className="text-pewter">{range(row.start, row.end)}</span>
        </a>
      ))}
    </section>
  );
}
