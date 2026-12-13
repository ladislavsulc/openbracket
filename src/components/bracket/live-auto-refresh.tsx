"use client";

import { useEffect } from "react";

interface LiveAutoRefreshProps {
  active: boolean;
  slug: string;
  updatedAt: string;
  intervalMs?: number;
}

export function LiveAutoRefresh({ active, slug, updatedAt, intervalMs = 45_000 }: LiveAutoRefreshProps) {
  useEffect(() => {
    if (!active) return;
    let pending = false;
    const controller = new AbortController();
    const tick = async () => {
      if (pending || document.visibilityState !== "visible" || !navigator.onLine) return;
      pending = true;
      try {
        // Check the revision only. A changed record gets the full page with
        // the selected tab, embed theme and link hash still in its address.
        const response = await fetch("/api/v1/tournaments/" + slug + "?editing=1", {
          method: "HEAD", cache: "no-store", signal: controller.signal,
        });
        const version = response.headers.get("etag");
        if (!controller.signal.aborted && (response.status === 404 ||
            (response.ok && version && version !== JSON.stringify(updatedAt)))) window.location.reload();
      } catch {
        // Keep the bracket visible through intermittent connections.
      } finally { pending = false; }
    };
    const timer = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [active, intervalMs, slug, updatedAt]);

  return null;
}
