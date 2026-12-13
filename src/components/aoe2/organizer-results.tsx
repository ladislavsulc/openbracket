"use client";

import { useEffect, useMemo, useState } from "react";
import { loadCatalog } from "@/lib/aoe2/client";
import { hostedResults, recentFirst, type Match } from "@/lib/aoe2/series";
import { useLocalIndex } from "./local-links";

type Names = Map<number, { name: string }>;

// Most local scores have opponents in the pre-rendered history. Only fetch
// the full player directory if a new opponent needs to be identified.
export function usePlayerResults(id: number, name: string, base: Match[]) {
  const local = useLocalIndex();
  const [roster, setRoster] = useState<Names>();
  const [failed, setFailed] = useState(false);
  const known = useMemo(() => {
    const people: Names = new Map([[id, { name }]]);
    for (const match of base) {
      people.set(match.left.id, match.left);
      people.set(match.right.id, match.right);
    }
    return people;
  }, [base, id, name]);
  const missing = local.data?.matches.some(
    (m) => (m.a === id && !known.has(m.b)) || (m.b === id && !known.has(m.a)),
  );
  useEffect(() => {
    if (!missing || roster) return;
    let active = true;
    loadCatalog()
      .then((c) => {
        if (active) setRoster(new Map(c.players.map((p) => [p.id, p])));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [missing, roster]);
  const matches = useMemo(() => {
    const extra = hostedResults(base, local.data, roster ?? known, id);
    return extra.length ? base.concat(extra).sort(recentFirst) : base;
  }, [base, id, known, local.data, roster]);
  return { matches, incomplete: !!missing && failed && !roster };
}

export function CommunityResults({
  series,
  selected,
  change,
}: {
  series: Match[];
  selected: boolean;
  change: (value: boolean) => void;
}) {
  const count = series.filter((m) => m.origin === "community").length;
  return count ? (
    <div className="my-3 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
      <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 font-medium">
        <input
          type="checkbox"
          className="size-4 shrink-0 accent-amber"
          checked={selected}
          onChange={(e) => change(e.target.checked)}
        />
        Include community scores ({count})
      </label>
      <p className="mt-0.5 pb-1 text-[13px] leading-5 text-pewter">
        These results come from unverified organizers. They never affect Tournament Elo.
      </p>
    </div>
  ) : null;
}
