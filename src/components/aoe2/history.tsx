"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { archiveEvent } from "@/lib/aoe2/identity";
import type { Competition } from "@/lib/aoe2/catalog";
import { range, searchText } from "@/lib/aoe2/calendar";
import { SearchBox } from "./directory";

export type Appearance = Pick<Competition, "name" | "id" | "start" | "end">;
export function History({ events, title = "Tournament history" }: { events: Appearance[]; title?: string }) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const items = query
    ? events.filter((e) => searchText(e.name + " " + e.start + " " + e.end).includes(searchText(query)))
    : events;
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <h2 className="section-title">
          {title}{" "}
          <span className="ml-1 font-sans text-sm font-medium tracking-normal text-pewter">{items.length}</span>
        </h2>
        {events.length > 12 && (
          <div className="w-full sm:w-56">
            <SearchBox
              label="Filter by event or year"
              placeholder="Event or year"
              value={query}
              onChange={(q) => {
                setQuery(q);
                setLimit(12);
              }}
            />
          </div>
        )}
      </div>
      {!events.length && (
        <p className="text-sm text-pewter">No linked tournament rosters in this edition of the archive.</p>
      )}
      {!!events.length && !items.length && <p className="text-sm text-pewter">No events match this search.</p>}
      {items.slice(0, limit).map((event) => (
        <a
          key={event.id}
          className="row-link flex items-center justify-between gap-3 py-3.5 text-sm"
          href={archiveEvent(event.id)}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span className="row-title text-[15px]">{event.name}</span>
            <span className="shrink-0 text-[13px] text-pewter">{range(event.start, event.end)}</span>
          </div>
          <ChevronRight className="shrink-0 text-meta" size={15} aria-hidden />
        </a>
      ))}
      {items.length > limit && (
        <button className="control mt-4" type="button" onClick={() => setLimit((prev) => prev + 25)}>
          Show {Math.min(25, items.length - limit)} more
        </button>
      )}
    </section>
  );
}
