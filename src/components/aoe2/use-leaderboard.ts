"use client";

import { useEffect, useState } from "react";
import { fetchBoard, type Board, type LadderRow } from "@/lib/aoe2/ladder";

export function useLeaderboard(board: Board, load: boolean) {
  const [state, set] = useState<{ board: Board; rows?: LadderRow[]; error?: boolean }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!load || board.count <= board.first.length) return;
    let active = true;
    fetchBoard(board)
      .then((rows) => {
        if (active) set({ board, rows });
      })
      .catch(() => {
        if (active) set({ board, error: true });
      });
    return () => {
      active = false;
    };
  }, [board, load, attempt]);
  const current = state?.board === board ? state : null;
  const full = !!current?.rows || board.count <= board.first.length;
  return {
    rows: current?.rows ?? board.first,
    error: !!current?.error && load,
    loading: load && !full && !current?.error,
    full,
    retry: () => {
      set(undefined);
      retry((n) => n + 1);
    },
  };
}
