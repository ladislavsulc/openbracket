"use client";

import { AlertTriangle, Loader2, Search, X } from "lucide-react";
import type { SearchIndex } from "./search-results";
import { useRankedSearch } from "@/components/aoe2/use-ranked-search";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

type LoadStatus = "idle" | "loading" | "ready" | "error";

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

export function CommandSearch() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<LoadStatus>("idle");
  const [attempt, setAttempt] = useState(0);
  const [library, setLibrary] = useState<typeof import("./search-results") | null>(null);
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcut, setShortcut] = useState("⌘K");

  useEffect(() => {
    setMounted(true);
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("Ctrl K");
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    modal.current?.close();
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else setOpen(true);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTextEntry(event.target)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const dialog = modal.current;
    dialog?.showModal();
    inputRef.current?.focus();
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setStatus("loading");
    // Open and focus the native dialog immediately, even over a slow link.
    // The full index, game artwork and result renderers load on first use.
    import("./search-results")
      .then((mod) => {
        if (!current) return;
        setLibrary(mod);
        return mod.loadIndex().then((data) => {
          if (!current) return;
          setIndex(data);
          setStatus("ready");
        });
      })
      .catch(() => {
        if (current) setStatus("error");
      });
    return () => {
      current = false;
    };
  }, [open, attempt]);

  const ranked = useRankedSearch(open ? query : "");
  const ResultItem = library?.ResultItem;
  const sections = useMemo(
    () => library?.buildSections(index, query, baseId, ranked) ?? [],
    [library, index, query, baseId, ranked],
  );
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(flat.length - 1, 0)));
  }, [flat]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const navigate = (href: string) => {
    close();
    window.location.assign(href);
  };

  function search(value: string) {
    setQuery(value);
    setActiveIndex(0);
  }

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((current) => (flat.length === 0 ? 0 : (current + 1) % flat.length));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((current) => (flat.length === 0 ? 0 : (current - 1 + flat.length) % flat.length));
        break;
      case "Enter": {
        event.preventDefault();
        if (event.currentTarget.value !== query) return search(event.currentTarget.value);
        const result = flat[activeIndex];
        if (result) navigate(result.href);
        break;
      }
      case "Escape":
        event.preventDefault();
        close();
        break;
    }
  };

  const hasQuery = query.trim().length > 0;
  const showEmptyState = status === "ready" && hasQuery && flat.length === 0;

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setOpen(true)}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-meta transition-colors hover:border-meta hover:text-chalk xl:h-auto xl:w-auto xl:min-w-[292px] xl:gap-2 xl:px-3 xl:py-2"
    >
      <Search className="size-4" aria-hidden="true" />
      <span className="sr-only text-[13px] xl:not-sr-only">Search players, events, civs…</span>
      <kbd className="ml-auto hidden rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-meta xl:inline">
        {shortcut}
      </kbd>
    </button>
  );

  if (!mounted || !open) return trigger;

  let cursor = -1;

  return (
    <>
      {trigger}
      {createPortal(
        <dialog
          ref={modal}
          aria-label="Search OpenBracket"
          className="fixed inset-0 m-0 h-dvh max-h-dvh w-full max-w-none bg-transparent px-3 pt-[5dvh] text-chalk backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:px-6 sm:pt-[10dvh]"
          onCancel={close}
          onClick={(event) => {
            if (event.currentTarget === event.target) close();
          }}
        >
          <div className="mx-auto flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 shrink-0 text-meta" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={flat[activeIndex] ? `${baseId}-${activeIndex}` : undefined}
                aria-label="Search tournaments, players, teams, maps, civilizations and technologies"
                value={query}
                onInput={(event) => search(event.currentTarget.value)}
                onChange={(event) => {
                  if (event.nativeEvent.type === "change" && event.currentTarget.value !== query)
                    search(event.currentTarget.value);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Find a player, event, map or unit…"
                autoComplete="off"
                maxLength={180}
                spellCheck={false}
                className="h-14 w-full bg-transparent text-base text-chalk outline-none placeholder:text-meta"
              />
              {status === "loading" && (
                <Loader2
                  className="size-4 shrink-0 animate-spin text-meta motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                aria-label="Close search"
                onClick={close}
                className="grid size-9 shrink-0 place-items-center rounded text-pewter hover:bg-elevated hover:text-white"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            {status === "loading" && hasQuery && (
              <p className="p-4 text-sm text-pewter" role="status">
                Searching…
              </p>
            )}
            {(status === "error" || (status === "ready" && index?.partial)) && (
              <div
                role="status"
                className="flex items-center gap-3 border-b border-line px-4 py-3 text-sm text-pewter"
              >
                <AlertTriangle className="size-4 shrink-0 text-amber" aria-hidden />
                {status === "error" ? "Search couldn’t load." : "Some results are unavailable."}
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className="ml-auto min-h-8 shrink-0 text-amber underline"
                >
                  Try again
                </button>
              </div>
            )}
            {showEmptyState && (
              <div className="px-4 py-8 text-center text-sm text-pewter" role="status">
                <p className="break-words">No results for “{query.trim()}”.</p>
                <a className="mt-3 inline-block min-h-7 text-amber underline" href="/games/aoe2/coverage">
                  Suggest a missing AoE2 record
                </a>
              </div>
            )}
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Search results"
              className="max-h-[60dvh] overflow-y-auto overscroll-contain py-2"
            >
              {ResultItem &&
                sections.map((section) => {
                  const headingId = `${section.id}-heading`;
                  return (
                    <div key={section.id} role="group" aria-labelledby={headingId}>
                      <p
                        id={headingId}
                        className="px-4 pt-3 pb-1.5 font-mono text-[11px] font-semibold tracking-wider text-meta uppercase"
                      >
                        {section.label}
                      </p>
                      <ul role="presentation">
                        {section.items.map((result) => {
                          cursor += 1;
                          const itemIndex = cursor;
                          const active = itemIndex === activeIndex;
                          return (
                            <li role="presentation" key={result.key}>
                              <ResultItem
                                optionId={`${baseId}-${itemIndex}`}
                                result={result}
                                active={active}
                                onHover={() => setActiveIndex(itemIndex)}
                                onNavigate={() => navigate(result.href)}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
            </div>

            <footer className="hidden items-center gap-4 border-t border-line px-4 py-2 text-xs text-pewter sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  ↑↓
                </kbd>
                Navigate
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  ↵
                </kbd>
                Open
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-pewter">
                  Esc
                </kbd>
                Close
              </span>
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
