"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ChevronLeft, ChevronRight, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { freshCatalog, type FeedSelection } from "@/lib/aoe2/freshness";
import { loadCatalog, type Catalog } from "@/lib/aoe2/client";
import { number } from "@/lib/aoe2/calendar";

export function useCatalog(selection: FeedSelection = "both", enabled = true) {
  const [data, setData] = useState<Catalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadCatalog()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        freshCatalog(result, selection).then((fresh) => {
          if (!cancelled) setData(fresh);
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, selection, enabled]);
  const warning = failed && (
    <p className="my-4 flex flex-wrap items-center gap-2 text-sm text-pewter" role="alert">
      Showing the first page. The full index couldn’t load.
      <button
        type="button"
        className="more-link"
        onClick={() => {
          setFailed(false);
          setAttempt((a) => a + 1);
        }}
      >
        <RotateCcw size={14} /> Retry
      </button>
    </p>
  );
  return { data, warning };
}

// Keep a filtered view shareable, without issuing a new server render per keystroke.
export function useFilters<T extends Record<string, string>>(initial: T) {
  const defaults = useRef(initial);
  const [values, set] = useState<T>(initial);
  useLayoutEffect(() => {
    function restore() {
      const params = new URLSearchParams(location.search);
      const next = { ...defaults.current };
      for (const key of Object.keys(next) as (keyof T & string)[]) {
        const value = params.get(key);
        if (value) next[key] = value.slice(0, key === "pool" ? 1600 : 180) as T[typeof key];
      }
      set((current) => (Object.keys(next).every((key) => current[key] === next[key]) ? current : next));
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function change(patch: Partial<T>, push = false) {
    const next = { ...values, ...("page" in values ? { page: "1" } : {}), ...patch };
    set(next);
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(next)) {
      if (!value || defaults.current[key] === value) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    if (push) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }
  return {
    values,
    change,
    reset: () => change(defaults.current),
    filtered: Object.keys(values).some((key) => values[key] !== defaults.current[key]),
  };
}

// A shared link has filters to restore after hydration. Avoid accepting input
// before React can handle it, especially on slower mobile connections.
const subscribe = () => () => {};
export function useInteractive() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

export function SearchBox({
  label,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (q: string) => void;
  disabled?: boolean;
}) {
  const field = useRef<HTMLInputElement>(null);
  const interactive = useInteractive();
  return (
    <div className="relative min-w-0 flex-1 basis-44">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-pewter"
        size={17}
        aria-hidden
      />
      <input
        ref={field}
        aria-label={label}
        placeholder={placeholder ?? label}
        title={placeholder ? label : undefined}
        autoComplete="off"
        disabled={!interactive || disabled}
        className="control w-full"
        style={{ paddingInlineStart: "2.35rem", paddingInlineEnd: value ? "2.35rem" : "0.75rem" }}
        value={value}
        maxLength={180}
        onInput={(e) => onChange(e.currentTarget.value)}
        onChange={(e) => {
          if (e.nativeEvent.type === "change" && e.currentTarget.value !== value)
            onChange(e.currentTarget.value);
        }}
      />
      {value && (
        <button
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-pewter hover:text-white"
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            field.current?.focus();
          }}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

export function Filters({ children, count }: { children: ReactNode; count: number }) {
  const [open, setOpen] = useState(false);
  const interactive = useInteractive();
  return (
    <>
      <button
        type="button"
        disabled={!interactive}
        className="control lg:!hidden"
        aria-expanded={open}
        aria-controls="filters"
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontal size={16} aria-hidden /> Filters {count > 0 && "(" + count + ")"}
      </button>
      <div
        id="filters"
        className={(open ? "flex" : "hidden") + " w-full flex-wrap gap-2.5 lg:flex lg:w-auto"}
      >
        {children}
      </div>
    </>
  );
}

export function Choice({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: (string | [string, string])[];
  disabled?: boolean;
}) {
  const interactive = useInteractive();
  const selected = options.find((item) => (typeof item === "string" ? item : item[0]) === value);
  return (
    <NativeSelect
      aria-label={label}
      title={typeof selected === "string" ? selected : selected?.[1]}
      disabled={!interactive || disabled}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex-auto sm:flex-initial"
    >
      {options.map((item) => {
        const [id, text] = typeof item === "string" ? [item, item] : item;
        return (
          <NativeSelectOption value={id} key={id}>
            {text}
          </NativeSelectOption>
        );
      })}
    </NativeSelect>
  );
}

export function pageSlice<T>(rows: T[], requested: string, pageSize = 25) {
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(Math.max(1, Math.floor(Number(requested)) || 1), pages || 1);
  return { current, pages, shown: rows.slice((current - 1) * pageSize, current * pageSize) };
}

function JumpPage({
  current,
  pages,
  onChange,
}: {
  current: number;
  pages: number;
  onChange: (page: string) => void;
}) {
  // A 70,000 player leaderboard has ~2,800 pages. Avoid thousands of options.
  return (
    <form
      className="flex items-center gap-1.5 text-sm text-pewter"
      onSubmit={(e) => {
        e.preventDefault();
        const page = String(new FormData(e.currentTarget).get("page"));
        if (/^\d+$/.test(page) && Number(page) >= 1 && Number(page) <= pages) onChange(page);
      }}
    >
      <input
        key={current}
        type="number"
        inputMode="numeric"
        name="page"
        aria-label="Page number"
        className="control w-[5.25rem] !px-2"
        min={1}
        max={pages}
        defaultValue={current}
        required
      />
      <span>/ {number(pages)}</span>
      <button className="control !px-2" aria-label="Go to page">
        Go
      </button>
    </form>
  );
}

export function Pager({
  current,
  pages,
  onChange,
}: {
  current: number;
  pages: number;
  onChange: (page: string) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        className="control"
        disabled={current === 1}
        aria-label="Previous page"
        onClick={() => onChange(String(current - 1))}
      >
        <ChevronLeft size={16} />
        <span className="hidden sm:inline">Previous</span>
      </button>
      {pages > 100 ? (
        <JumpPage current={current} pages={pages} onChange={onChange} />
      ) : (
        <label className="flex items-center gap-2 text-sm text-pewter">
          Page
          <NativeSelect aria-label="Page number" value={current} onChange={(e) => onChange(e.target.value)}>
            {Array.from({ length: pages }, (_, i) => (
              <NativeSelectOption key={i + 1}>{i + 1}</NativeSelectOption>
            ))}
          </NativeSelect>
          of {pages}
        </label>
      )}
      <button
        type="button"
        className="control"
        disabled={current === pages}
        aria-label="Next page"
        onClick={() => onChange(String(current + 1))}
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}

// Prevent taps on the default listing while restoring a shared filter.
// On the unfiltered route the initial links work from the first paint.
export function DirectoryResults({
  name,
  waiting,
  reset,
  children,
}: {
  name: "tournaments" | "players" | "results";
  waiting: boolean;
  reset?: () => void;
  children: ReactNode;
}) {
  const interactive = useInteractive();
  const pending = !!reset && waiting;
  return (
    <>
      {(!interactive || pending) && (
        <div
          className={`my-3 flex min-h-9 flex-wrap items-center gap-3 text-sm text-pewter${interactive ? "" : " directory-restoring"}`}
        >
          <span role="status">Loading filtered {name}…</span>
          {reset && (
            <button type="button" className="more-link" onClick={reset}>
              Clear filters
            </button>
          )}
        </div>
      )}
      {!pending && <div className={interactive ? undefined : "directory-preview"}>{children}</div>}
    </>
  );
}

export function Count({
  count,
  unit,
  emptyLabel,
  reset,
  children,
}: {
  count: number;
  unit: string;
  emptyLabel?: string;
  reset?: () => void;
  children?: ReactNode;
}) {
  const plural =
    unit === "country" ? "countries" : unit === "entry" ? "entries" : unit === "series" ? unit : unit + "s";
  return (
    <div className="my-3 flex min-h-9 flex-wrap items-center justify-between gap-2 text-sm text-pewter">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span aria-live="polite">
          {count
            ? number(count) + " " + (count === 1 ? unit : plural)
            : (emptyLabel ?? "No matching " + plural)}
        </span>
        {reset && (
          <button className="more-link" type="button" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

export function selectPage(page: string, change: (patch: { page: string }, push?: boolean) => void) {
  change({ page }, true);
  const el = document.getElementById("directory");
  el?.scrollIntoView({ block: "start" });
  el?.focus({ preventScroll: true });
}
