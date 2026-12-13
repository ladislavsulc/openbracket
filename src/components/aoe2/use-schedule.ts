"use client";

import { useEffect, useMemo, useState } from "react";
import { loadCatalog } from "@/lib/aoe2/client";
import { followedPlayers } from "@/lib/aoe2/follow";
import { fixtureLive, scheduledFixtures } from "@/lib/aoe2/fixtures";
import type { LocalIndex } from "@/lib/aoe2/local";

// One compact read for all hosts. Only keep polling while a reported live
// match is on the page, and stop entirely when the tab is hidden.
export function useSchedule() {
  const [data, setData] = useState<LocalIndex>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [checked, setChecked] = useState(0);
  const [now, setNow] = useState(0);
  const [query, refresh] = useState(0);
  const rows = useMemo(() => scheduledFixtures(data), [data]);
  const live = now > 0 && rows.some((row) => fixtureLive(row, now));
  useEffect(() => {
    function tick() {
      if (!document.hidden) setNow(Date.now());
    }
    tick();
    const timer = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let active = true;
    setBusy(true);
    fetch("/api/v1/aoe2/local", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const body: LocalIndex = await r.json();
        if (!Array.isArray(body.events) || !Array.isArray(body.fixtures)) throw Error();
        if (!active) return;
        setData(body);
        setChecked(Date.now());
        setNow(Date.now());
        setError(false);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);
  useEffect(() => {
    if (!live) return;
    const poll = () => {
      if (!document.hidden && Date.now() - checked >= 90000) refresh((n) => n + 1);
    };
    const timer = setInterval(poll, 90000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [live, checked]);
  return { rows, checked, busy, now, error, reload: () => refresh((n) => n + 1) };
}

// A player or event follow works with only the local feed. Resolve current
// team and country membership on demand, without sending saved keys upstream.
export function useScheduleFollows(follows: ReadonlySet<string>, enabled: boolean) {
  const [ids, setIds] = useState<ReadonlySet<number>>(new Set());
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    setIds(new Set());
    if (!enabled || ![...follows].some((key) => /^(country|team):/.test(key))) return;
    loadCatalog()
      .then((data) => {
        if (active) setIds(followedPlayers(data.players, follows));
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [follows, enabled]);
  return { ids, error };
}
