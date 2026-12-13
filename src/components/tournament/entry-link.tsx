"use client";

import { useEffect, useState } from "react";
import { utcMatchDate } from "@/lib/utc";
import type { ListedTournament } from "@/lib/home-items";

// Render no stale calls to action into build-time snapshots. Schedule a
// single update at the nearest deadline, including after a tab wakes up.
export function useDeadlines(dates: (string | undefined)[]) {
  const deadlines = dates.filter(Boolean).join(" ");
  const [now, setNow] = useState<number>(Infinity);
  useEffect(() => {
    if (!deadlines) return;
    let timer: number;
    function tick() {
      const current = Date.now();
      setNow(current);
      window.clearTimeout(timer);
      const next = Math.min(
        ...deadlines
          .split(" ")
          .map(Date.parse)
          .filter((n) => n > current),
      );
      if (Number.isFinite(next)) timer = window.setTimeout(tick, Math.min(next - current + 50, 2147483647));
    }
    tick();
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", tick);
    };
  }, [deadlines]);
  return now;
}

export function EntryLink({ deadline, slug, name }: { deadline: string; slug: string; name: string }) {
  const now = useDeadlines([deadline]);
  if (!(Date.parse(deadline) > now)) return null;
  return (
    <a
      className="relative inline-flex min-h-7 items-center text-[13px] font-medium text-emerald underline underline-offset-4 hover:text-chalk"
      title={"Apply by " + utcMatchDate(new Date(deadline))}
      aria-label={"Registration open for " + name}
      href={"/tournaments/" + slug + "#register"}
    >
      Registration open
    </a>
  );
}

export function Register({ t }: { t: ListedTournament }) {
  const deadline = t.registrationDeadline;
  return deadline ? <EntryLink deadline={deadline} slug={t.slug} name={t.name} /> : null;
}
