"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Copy, Pencil, Search } from "lucide-react";
import { useLocalIndex } from "../aoe2/local-links";
import { loadCatalog } from "@/lib/aoe2/client";
import { gameCalendar } from "@/lib/aoe2/listings";
import { range, searchText, type CalendarEntry } from "@/lib/aoe2/calendar";
import type { Competition } from "@/lib/aoe2/catalog";
import { editPath, practiceLink } from "@/lib/studio/policy";
import { Modal, Text } from "./fields";

function useEvents() {
  const { data, error } = useLocalIndex();
  const [events, setEvents] = useState<Competition[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadCatalog()
      .then((index) => {
        if (active) setEvents(index.events);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const rows = useMemo(() => gameCalendar(events ?? [], data?.events ?? []), [events, data]);
  return { rows, loading: (!events && !failed) || (!data && !error), warning: failed || error };
}

function startLink(row: CalendarEntry) {
  return row.slug
    ? editPath(row.slug)
    : row.kind === "team" && row.eloId
      ? row.href
      : row.eloId
        ? "/studio?from=elo&id=" + row.eloId
        : "/studio?from=listing&id=" + row.listing;
}

export function EventFinder({
  onClose,
  initial = "",
  fromDashboard,
}: {
  onClose: () => void;
  initial?: string;
  fromDashboard?: boolean;
}) {
  const { rows, loading, warning } = useEvents();
  const [query, setQuery] = useState(initial);
  const [limit, setLimit] = useState(10);
  const filtered = useMemo(() => {
    const tokens = query.split(/\s+/).map(searchText).filter(Boolean);
    return rows
      .filter((row) => {
        const match = searchText(
          [row.name, row.start.slice(0, 4), row.slug, row.listing, row.eloId].filter(Boolean).join(" "),
        );
        return tokens.every((token) => match.includes(token));
      })
      .sort(
        (a, b) =>
          Number(searchText(b.name) === searchText(query)) - Number(searchText(a.name) === searchText(query)),
      );
  }, [query, rows]);
  return (
    <Modal title="Start from the AoE2 calendar" onClose={onClose}>
      <p className="st-hint">
        Open an existing page, create a new edition, or start with a source listing. Your current draft stays on
        this device.
      </p>
      <Text
        label="Find a tournament"
        value={query}
        type="search"
        autoComplete="off"
        onChange={(v) => {
          setLimit(10);
          setQuery(v);
        }}
        placeholder="Name, year or Elo ID"
      />
      {warning && (
        <p role="status" className="st-hint">
          Some events are unavailable. Check the directory before publishing a new page.
        </p>
      )}
      {loading ? (
        <p className="st-hint" role="status">
          Checking existing pages…
        </p>
      ) : (
        <p className="st-hint" role="status">
          {filtered.length === 1 ? "One event" : filtered.length + " events"}
        </p>
      )}
      {!loading &&
        filtered.slice(0, limit).map((row) => (
          <div key={row.href} className="border-t border-line pt-4 text-sm">
            <a
              className="inline-flex max-w-full items-center gap-1 font-semibold hover:text-amber"
              href={row.href}
              target="_blank"
              rel="noreferrer"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{row.name}</span>{" "}
              <ArrowUpRight size={14} className="shrink-0" />
            </a>
            <p className="st-hint mt-1.5">
              {range(row.start, row.end)} ·{" "}
              {row.slug
                ? "Organizer page"
                : row.eloId
                  ? "Tournament Elo"
                  : row.kind === "official"
                    ? "Official"
                    : "Community"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <a className="st-link min-h-8" href={startLink(row)}>
                {row.slug ? (
                  <>
                    <Pencil size={14} />
                    Edit page
                  </>
                ) : row.kind === "team" && row.eloId ? (
                  <>
                    View team event <ArrowUpRight size={14} />
                  </>
                ) : (
                  <>
                    Use listing <ArrowRight size={14} />
                  </>
                )}
              </a>
              {row.slug && (
                <a className="st-link min-h-8" href={"/studio?copy=" + row.slug}>
                  <Copy size={14} />
                  New edition
                </a>
              )}
            </div>
          </div>
        ))}
      {!loading &&
        !filtered.length &&
        (fromDashboard ? (
          <a href="/studio?new=1" className="st-button">
            Create a new page
          </a>
        ) : (
          <button className="st-button" onClick={onClose}>
            Continue with your draft
          </button>
        ))}
      {filtered.length > limit && (
        <button className="st-button" onClick={() => setLimit(limit + 20)}>
          More events
        </button>
      )}
    </Modal>
  );
}

function Similar({ name, slug, show }: { name: string; slug: string; show: () => void }) {
  const { rows, loading } = useEvents();
  const normal = searchText(name);
  if (loading) return null;
  const exact =
    rows.find((row) => row.slug === slug && !!slug) ?? rows.find((row) => searchText(row.name) === normal);
  if (!exact) return null;
  return (
    <div className="mt-3 rounded-lg border border-amber/35 bg-amber/5 p-3 text-sm">
      <p>
        <strong className="font-semibold">
          {exact.slug === slug ? "This address is in use" : "Already on the calendar"}
        </strong>
        <span className="mt-1 block text-pewter">
          {exact.name} · {range(exact.start, exact.end)}
        </span>
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4">
        <a className="st-link min-h-8" href={startLink(exact)}>
          {exact.slug
            ? "Edit existing page"
            : exact.kind === "team" && exact.eloId
              ? "View team event"
              : "Start from listing"}
          <ArrowRight size={14} />
        </a>
        {exact.slug && (
          <a className="st-link min-h-8" href={"/studio?copy=" + exact.slug}>
            New edition
          </a>
        )}
        <button className="st-link min-h-8" onClick={show}>
          Find another
        </button>
      </div>
    </div>
  );
}

export function ListingStart({ name, slug, linked }: { name: string; slug: string; linked: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4">
        <button className="st-link min-h-7" onClick={() => setOpen(true)}>
          <Search size={14} />
          Find a tournament or start from a listing
        </button>
        {!linked && !name.trim() && (
          <a className="st-link min-h-8" href={practiceLink} target="_blank" rel="noopener noreferrer">
            Try a practice tournament <ArrowUpRight size={14} aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
      {!linked && name.trim().length > 2 && <Similar name={name} slug={slug} show={() => setOpen(true)} />}
      {open && <EventFinder initial={name} onClose={() => setOpen(false)} />}
    </>
  );
}
