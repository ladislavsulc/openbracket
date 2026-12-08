"use client";

import { HelpCircle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { VisibilityEvaluation } from "@/lib/types";

const PLACEMENT_LABELS: Record<VisibilityEvaluation["placement"], string> = {
  hero: "Hero slot",
  "upcoming-feed": "Upcoming feed",
  "calendar-only": "Calendar only",
};

interface VisibilityExplainerProps {
  visibility: VisibilityEvaluation;
}

export function VisibilityExplainer({ visibility }: VisibilityExplainerProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const startsInLabel =
    visibility.daysUntilStart === 0
      ? "Today"
      : visibility.daysUntilStart > 0
        ? `${visibility.daysUntilStart} ${visibility.daysUntilStart === 1 ? "day" : "days"}`
        : `${Math.abs(visibility.daysUntilStart)} ${Math.abs(visibility.daysUntilStart) === 1 ? "day" : "days"} ago`;
  const timingTerm = visibility.daysUntilStart < 0 ? "Started" : "Starts in";
  const withinWindow = visibility.daysUntilStart <= visibility.windowDaysForTier;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs font-medium text-pewter transition-colors hover:border-amber/60 hover:text-amber"
      >
        <HelpCircle className="size-3.5" />
        Why here?
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label="Visibility explanation"
          className="absolute top-full left-0 z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-elevated p-4 shadow-2xl shadow-black/70 sm:left-auto sm:right-0"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold tracking-wider text-meta uppercase">
              Placement
            </p>
            <button
              type="button"
              aria-label="Close explanation"
              onClick={() => setOpen(false)}
              className="-mt-1 -mr-1 inline-flex size-6 items-center justify-center rounded text-meta transition-colors hover:text-chalk"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-meta">Slot</dt>
              <dd className="font-medium text-chalk">
                {PLACEMENT_LABELS[visibility.placement]}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-meta">{timingTerm}</dt>
              <dd className="font-mono text-chalk">{startsInLabel}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-meta">Tier window</dt>
              <dd className="font-mono text-chalk">
                {visibility.windowDaysForTier} days
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-meta">Homepage</dt>
              <dd
                className={
                  visibility.visibleOnHomepage ? "text-emerald" : "text-meta"
                }
              >
                {visibility.visibleOnHomepage ? "Visible" : "Hidden"}
              </dd>
            </div>
          </dl>

          <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-pewter">
            {visibility.reason ||
              (withinWindow
                ? "This tournament is inside its tier's lead-time window."
                : "This tournament is outside its tier's lead-time window.")}
          </p>

          <Link
            href="/rules#homepage-visibility"
            onClick={() => setOpen(false)}
            className="mt-3 inline-block text-xs font-medium text-amber hover:underline"
          >
            Read the visibility rules →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
