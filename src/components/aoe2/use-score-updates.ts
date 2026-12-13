"use client";

import { lostMeetings, slotsFor } from "@/lib/aoe2/score-policy.mjs";
import { useEffect, useMemo, useState } from "react";
import { readScoreUpdates, refreshMatches, type ActiveSource, type ScoreUpdate } from "@/lib/aoe2/live-scores";
import type { Match } from "@/lib/aoe2/series";

const freshFor = 3 * 60_000;
const requests = new Map<number, { at: number; response: Promise<ScoreUpdate[]> }>();
function latest(event: number) {
  const pending = requests.get(event);
  if (pending && Date.now() - pending.at < freshFor) return pending.response;
  const response = fetch("/api/v1/aoe2/feed/scores" + (event ? "?event=" + event : ""), {
    signal: AbortSignal.timeout(12000),
  })
    .then(async (r) => (r.status === 200 ? readScoreUpdates(await r.json()) : []))
    .catch(() => []);
  requests.set(event, { at: Date.now(), response });
  return response;
}

export function useScoreUpdates(enabled: boolean, event = 0) {
  const [updates, set] = useState<ScoreUpdate[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    function check() {
      if (document.visibilityState === "hidden") return;
      latest(event).then((items) => {
        if (cancelled || !items.length) return;
        set((previous) => {
          const known = new Map(previous.map((s) => [s.id, s]));
          let changed = false;
          for (const next of items) {
            const prior = known.get(next.id);
            if (
              prior &&
              (prior.checked >= next.checked || lostMeetings(slotsFor(prior.rows), slotsFor(next.rows)).length)
            )
              continue;
            known.set(next.id, next);
            changed = true;
          }
          return changed ? [...known.values()] : previous;
        });
      });
    }
    check();
    const timer = window.setInterval(check, 15 * 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [enabled, event]);
  return updates;
}

export function useCurrentMatches(base: Match[], sources: ActiveSource[], player?: number) {
  const updates = useScoreUpdates(sources.length > 0, sources.length === 1 ? sources[0].id : 0);
  return useMemo(() => refreshMatches(base, sources, updates, player), [base, sources, updates, player]);
}
