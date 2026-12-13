"use client";

import { useState } from "react";
import { ArrowUpRight, Check, X } from "lucide-react";
import { fetchNote, NoteContent } from "@/components/aoe2/page-notes";
import type { PageNote, PageSnapshot } from "@/lib/page-note";
import type { ReviewItem } from "@/lib/corrections";

export function NoteComparison({ current, next }: { current: PageSnapshot; next: PageNote | null }) {
  return (
    <div className="my-4 grid min-w-0 gap-4 sm:grid-cols-2">
      {[current.note, next].map((note, i) => (
        <div
          key={i}
          className={
            "min-w-0 rounded-lg border p-4 " + (i ? "border-amber/40 bg-amber/5" : "border-line bg-surface")
          }
        >
          <h3 className="mb-3 text-sm font-bold">
            {i ? "Proposed" : "Published · Version " + current.version}
          </h3>
          {note ? (
            <>
              <NoteContent note={note} full />
              <p className="mt-3 border-t border-line pt-3 text-xs text-pewter">
                {note.spoilers ? "Follows the reader’s spoiler setting" : "Visible with scores hidden"}
              </p>
            </>
          ) : (
            <p className="text-sm text-pewter">{i ? "Remove the note and its sources" : "No published note"}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export function ReviewNote({
  item,
  busy,
  decide,
}: {
  item: ReviewItem;
  busy: boolean;
  decide: (approve: boolean) => void;
}) {
  const { page, version, note } = item.pageReview!;
  const [current, show] = useState<PageSnapshot>();
  const [reading, setReading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checked, confirm] = useState(false);
  const stale = current && current.version !== version;
  async function load() {
    setReading(true);
    setFailed(false);
    confirm(false);
    try {
      show(await fetchNote(page));
    } catch {
      setFailed(true);
      show(undefined);
    } finally {
      setReading(false);
    }
  }
  return (
    <div className="text-sm">
      <p className="whitespace-pre-wrap leading-6">{item.change}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          className="min-h-10 font-semibold text-amber"
          disabled={busy || reading}
          onClick={load}
        >
          {reading ? "Loading…" : current ? "Refresh comparison" : "Compare note"}
        </button>
        <a target="_blank" rel="noreferrer" className="text-ice" href={page + "#community-notes"}>
          Check published page ↗
        </a>
      </div>
      {failed && (
        <p role="alert" className="my-2 text-red-300">
          Couldn’t load the current version. Check the page and retry.
        </p>
      )}
      {current && <NoteComparison current={current} next={note} />}
      {!note?.sources.includes(item.evidence) && (
        <a
          className="mt-3 inline-flex max-w-full items-center gap-2 text-ice"
          href={item.evidence}
          target="_blank"
          rel="noreferrer nofollow"
        >
          <span className="min-w-0">{item.evidence}</span>
          <ArrowUpRight size={14} className="shrink-0" aria-hidden />
        </a>
      )}
      {stale ? (
        <p role="alert" className="my-3 leading-6 text-amber">
          This proposal used version {version}. You can decline it or prepare a fresh edit against the current
          version.
        </p>
      ) : (
        current && (
          <label className="mt-4 flex items-start gap-2 leading-5">
            <input
              type="checkbox"
              className="mt-1 accent-amber"
              checked={checked}
              disabled={busy || reading}
              onChange={(e) => confirm(e.target.checked)}
            />
            I checked the sources, content and spoiler setting.
          </label>
        )
      )}
      <div className="mt-3 flex flex-wrap gap-4">
        {current && !stale && (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-emerald px-3 font-semibold text-ground disabled:bg-surface disabled:text-pewter"
            disabled={busy || reading || !checked}
            onClick={() => decide(true)}
          >
            <Check size={16} /> {note ? "Approve and publish note" : "Approve removal"}
          </button>
        )}
        <button
          type="button"
          className="inline-flex min-h-10 items-center gap-1.5 text-pewter"
          disabled={busy}
          onClick={() => decide(false)}
        >
          <X size={16} /> Decline
        </button>
      </div>
    </div>
  );
}
