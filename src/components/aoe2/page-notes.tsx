"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BookOpen, PencilLine } from "lucide-react";
import { noteLink, pageApi, readNoteUrl } from "@/lib/note-links";
import type { PageNote, PageSnapshot, PageUpdate } from "@/lib/page-note";
import { ScoreCover } from "./follow-controls";

export async function fetchNote(page: string, signal?: AbortSignal): Promise<PageSnapshot> {
  const response = await fetch(readNoteUrl(page), {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw Error(
      response.status === 404 ? "Start from an existing reference page." : "Couldn’t load the current note.",
    );
  return response.json();
}

// Load only if the reader approaches this part of the article. All core
// reference data stays available even if editorial services are offline.
function useArticle<T>(url: string) {
  const target = useRef<HTMLElement>(null);
  const [data, setData] = useState<{ url: string; value: T | null }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const el = target.current;
    let active = true;
    async function read() {
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw Error();
        const value = await response.json();
        if (active) setData({ url, value });
      } catch {
        if (active) setData({ url, value: null });
      } finally {
        clearTimeout(timer);
      }
    }
    const observer =
      el && typeof IntersectionObserver === "function"
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((i) => i.isIntersecting)) {
                observer?.disconnect();
                void read();
              }
            },
            { rootMargin: "440px" },
          )
        : null;
    // A current map can mount after the browser has already tried to
    // resolve its initial fragment against the Worker shell.
    if (el?.id && location.hash === "#" + el.id) {
      el.scrollIntoView({ block: "start" });
      void read();
    } else if (observer && el) observer.observe(el);
    else void read();
    return () => {
      active = false;
      observer?.disconnect();
      controller.abort();
    };
  }, [url, attempt]);
  return {
    target,
    data: data?.url === url ? data.value : undefined,
    retry: () => {
      setData(undefined);
      retry((n) => n + 1);
    },
  };
}

export function NoteContent({ note, full = false }: { note: PageNote; full?: boolean }) {
  return (
    <div className="text-sm leading-6 [overflow-wrap:anywhere]">
      <p className="max-w-[72ch] whitespace-pre-line">{note.text}</p>
      <ol
        className={"mt-3 flex flex-wrap gap-y-1 gap-x-5 text-ice" + (full ? " flex-col" : "")}
        aria-label="Note sources"
      >
        {note.sources.map((link, index) => (
          <li className="min-w-0" key={link}>
            <a
              href={link}
              rel="noreferrer nofollow ugc"
              target="_blank"
              className="inline-flex max-w-full items-center gap-1 py-1 text-[13px] hover:underline"
            >
              <span>
                {index + 1}. {full ? link : new URL(link).hostname.replace(/^www\./, "")}
              </span>
              <ArrowUpRight size={14} className="shrink-0" aria-hidden />
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PageNotes({ page }: { page: string }) {
  const { target, data, retry } = useArticle<PageSnapshot>(readNoteUrl(page));
  const content = data?.note && <NoteContent note={data.note} />;
  return (
    <section
      ref={target}
      id="community-notes"
      aria-labelledby="notes-heading"
      className="mt-10 scroll-mt-24 border-t border-line pt-5 pb-2"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="notes-heading" className="flex items-center gap-2 font-semibold">
          <BookOpen size={18} aria-hidden className="text-pewter" />
          Community notes
        </h2>
        <a
          href={noteLink(page)}
          className="inline-flex min-h-10 items-center gap-2 py-2 text-sm font-medium text-amber hover:underline"
        >
          <PencilLine size={15} aria-hidden />
          {data?.note ? "Edit note" : data ? "Add a sourced note" : "Suggest a note"}
        </a>
      </div>
      {content && data?.note ? (
        <>
          {data.note.spoilers ? <ScoreCover label="community note">{content}</ScoreCover> : content}
          <p className="mt-3 text-xs text-pewter">
            Reviewed {data.publishedAt?.slice(0, 10)} · Version {data.version}
          </p>
        </>
      ) : data === null ? (
        <p className="text-sm text-pewter">
          Notes are unavailable.{" "}
          <button className="text-amber underline" onClick={retry}>
            Try again
          </button>
        </p>
      ) : (
        <p className="text-sm leading-6 text-pewter">
          Add context from a tournament organizer, patch note or other public source. An editor checks each
          change.
        </p>
      )}
    </section>
  );
}

export function RecentNotes() {
  const { target, data, retry } = useArticle<{ updates: PageUpdate[] }>(pageApi);
  return (
    <section ref={target} id="recent-notes" className="my-9 scroll-mt-24">
      <h2 className="section-title">Recent community notes</h2>
      <p className="my-2 max-w-prose text-sm leading-6 text-pewter">
        Open a map, team, country, civilization, tech tree entry or tournament in the archive and choose{" "}
        <strong>Add a sourced note</strong>. Approved notes appear here.
      </p>
      {data?.updates.map((row) => (
        <a
          key={row.page}
          className="row-link flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 text-sm"
          href={row.page + "#community-notes"}
        >
          <span className="font-semibold">{row.title}</span>
          <span className="text-pewter">
            {row.category} · {row.publishedAt.slice(0, 10)}
          </span>
        </a>
      ))}
      {data === null && (
        <button className="more-link" onClick={retry}>
          Retry recent updates
        </button>
      )}
    </section>
  );
}
