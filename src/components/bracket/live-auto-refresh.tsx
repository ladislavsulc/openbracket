"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

interface LiveAutoRefreshProps {
  active: boolean;
  intervalMs?: number;
}

export function LiveAutoRefresh({
  active,
  intervalMs = 45_000,
}: LiveAutoRefreshProps) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;

    const tick = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };

    const timer = window.setInterval(tick, intervalMs);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, intervalMs, router]);

  return null;
}
