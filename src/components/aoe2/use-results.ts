"use client";

import { useScoreUpdates } from "./use-score-updates";
import { refreshArchive } from "@/lib/aoe2/live-scores";
import { useEffect, useMemo, useState } from "react";
import type { TournamentResults } from "@/lib/aoe2/series";

let request: Promise<TournamentResults> | undefined;
export function useResults(enabled = true, event = 0) {
  const scores = useScoreUpdates(enabled, event);
  const [results, setResults] = useState<TournamentResults | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    request ??= fetch("/api/v1/aoe2/series", { signal: AbortSignal.timeout(20000) })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const archive = (await response.json()) as TournamentResults;
        if (!Array.isArray(archive.events) || !Array.isArray(archive.weekly)) throw Error();
        return archive;
      })
      .catch((error) => {
        request = undefined;
        throw error;
      });
    request
      .then((data) => {
        if (!cancelled) setResults(data);
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);
  const latest = useMemo(() => results && refreshArchive(results, scores), [results, scores]);
  return {
    results: latest,
    unavailable,
    retry: () => {
      setUnavailable(false);
      setAttempt((n) => n + 1);
    },
  };
}
