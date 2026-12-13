"use client";

import { useEffect, useState } from "react";
import type { RankedHit } from "@/lib/aoe2/ranked-search";

// The user's handle or profile query stays in the browser. The static host
// sees a small numbered index file shared by many unrelated handles.
export function useRankedSearch(value: string) {
  const [last, store] = useState<{ query: string; hits: RankedHit[] }>();
  const query = value.trim().slice(0, 100);
  useEffect(() => {
    if (!query) return;
    let active = true;
    const timer = setTimeout(
      () => {
        void import("@/lib/aoe2/ranked-search")
          .then(({ searchRanked }) => searchRanked(query))
          .then((hits) => {
            if (active) store({ query, hits });
          })
          .catch(() => {
            if (active) store({ query, hits: [] });
          });
      },
      query.length === 1 ? 400 : 220,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  return last?.query === query ? last.hits : undefined;
}
