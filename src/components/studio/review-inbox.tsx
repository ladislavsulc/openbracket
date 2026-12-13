"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { useInteractive } from "@/components/aoe2/directory";
import dynamic from "next/dynamic";
import { editPath } from "@/lib/studio/policy";
import { ArrowUpRight, Check, LockKeyhole, RefreshCw, Search, X } from "lucide-react";
import { ReviewNote } from "./note-comparison";
import { ProfileChanges } from "./profile-changes";
import { categories, reviewTypes, type ReviewFilter, type ReviewItem } from "@/lib/corrections";

const reset: ReviewFilter = { category: "", kind: "", q: "" };
const isFiltered = (f: ReviewFilter) => Boolean(f.category || f.kind || f.q);
const fieldClass = "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5 text-base sm:text-sm";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-amber px-4 text-sm font-semibold text-ground hover:brightness-110 disabled:opacity-70";
type Decision = { id: string; status: string; publishProfile?: true; publishNote?: true };

const ReviewSuggestion = dynamic(() => import("./suggestion-inbox").then((m) => m.ReviewSuggestion), {
  loading: () => <p role="status">Loading changes…</p>,
});

export function ReviewInbox() {
  const [active, select] = useState("");
  const [event, setEvent] = useState("");
  const [secret, setSecret] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ready = useInteractive();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [filters, setFilters] = useState(reset);
  const [applied, setApplied] = useState(reset);
  const [next, setNext] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [published, setPublished] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function request(update?: Decision, query = applied, cursor?: string, key = secret) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "12" });
      if (query.category) params.set("category", query.category);
      if (query.kind) params.set("kind", query.kind);
      if (query.q) params.set("q", query.q.trim());
      if (cursor) params.set("after", cursor);
      const response = await fetch("/api/v1/corrections" + (update ? "" : "?" + params), {
        method: update ? "PATCH" : "GET",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: update ? JSON.stringify(update) : undefined,
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Couldn’t load the inbox.");
      if (!items) setSecret(key);
      setPublished(result.profile || "");
      setNote(result.page || "");
      select("");
      setEvent("");
      if (update) {
        setItems((prev) => prev?.filter((item) => item.id !== result.id) ?? []);
        setChecked((prev) => prev.filter((id) => id !== result.id));
      } else {
        setApplied(query);
        setFilters(query);
        setNext(result.next);
        if (!cursor) setChecked([]);
        setItems((current) => (cursor && current ? [...current, ...result.items] : result.items));
        if (cursor)
          requestAnimationFrame(() => {
            document.getElementById(result.items[0]?.id ?? "inbox-status")?.focus();
          });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t update the inbox.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <a href="/studio" className="text-sm text-amber hover:underline">
        Studio
      </a>
      <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">Review corrections</h1>
      <p className="mt-2 text-sm leading-6 text-pewter">
        Compare suggested notes, profiles and tournament edits with the published page. Check the source
        before approving. For plain corrections, edit the page first, then mark the item resolved.
      </p>
      {!items ? (
        <form
          className="my-6 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            // Password managers and early typing can populate the DOM before React attaches.
            const key = input.current?.value.trim();
            if (key) void request(undefined, applied, undefined, key);
          }}
        >
          <label className="grid min-w-44 flex-1 gap-2 text-sm font-medium">
            Editor key
            <input
              type="password"
              autoComplete="off"
              required
              ref={input}
              disabled={busy}
              className="min-w-0 rounded-md border border-line bg-surface px-3 py-2.5"
            />
          </label>
          <button
            className="rounded-md bg-amber px-4 py-2.5 text-sm font-semibold text-ground"
            disabled={!ready || busy}
          >
            Open inbox
          </button>
        </form>
      ) : (
        <>
          <form
            role="search"
            aria-label="Pending corrections"
            className="mt-5 rounded-xl border border-line bg-surface/40 p-3 sm:p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void request(undefined, filters);
            }}
          >
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid min-w-40 flex-1 gap-1.5 text-xs font-medium">
                Search submissions
                <input
                  type="search"
                  placeholder="Page or receipt"
                  maxLength={160}
                  value={filters.q}
                  autoComplete="off"
                  className={fieldClass}
                  onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                />
              </label>
              <label className="grid min-w-0 grow gap-1.5 text-xs font-medium">
                Change type
                <NativeSelect
                  className="w-full"
                  value={filters.kind}
                  onChange={(e) => setFilters({ ...filters, kind: e.target.value as ReviewFilter["kind"] })}
                >
                  <NativeSelectOption value="">All changes</NativeSelectOption>
                  {Object.entries(reviewTypes).map(([v, name]) => (
                    <NativeSelectOption key={v} value={v}>
                      {name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
              <label className="grid min-w-0 grow gap-1.5 text-xs font-medium">
                Page category
                <NativeSelect
                  className="w-full"
                  value={filters.category}
                  onChange={(e) =>
                    setFilters({ ...filters, category: e.target.value as ReviewFilter["category"] })
                  }
                >
                  <NativeSelectOption value="">All pages</NativeSelectOption>
                  {categories.map((category) => (
                    <NativeSelectOption key={category}>{category}</NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
              <button type="submit" className={primary} disabled={busy}>
                <Search size={16} />
                Search
              </button>
            </div>
            {(isFiltered(filters) || isFiltered(applied)) && (
              <button
                type="button"
                className="mt-2 min-h-9 text-sm text-amber"
                disabled={busy}
                onClick={() => void request(undefined, reset)}
              >
                Clear filters
              </button>
            )}
          </form>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 border-b border-line text-sm">
            <span id="inbox-status" tabIndex={-1} role="status" className="mr-auto py-3 text-pewter">
              {busy
                ? "Updating inbox…"
                : items.length || next
                  ? items.length + " shown · " + (next ? "More available" : "Oldest first")
                  : isFiltered(applied)
                    ? "No pending submissions match these filters"
                    : "No pending corrections"}
            </span>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1.5 text-amber"
              disabled={busy}
              onClick={() => void request()}
            >
              <RefreshCw size={14} />
              Refresh
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-1.5"
              disabled={busy}
              onClick={() => {
                setSecret("");
                select("");
                setEvent("");
                setItems(null);
                setChecked([]);
                setPublished("");
                setNote("");
                setError("");
                setFilters(reset);
                setApplied(reset);
                setNext(null);
              }}
            >
              <LockKeyhole size={14} />
              Lock inbox
            </button>
          </div>
        </>
      )}
      {event && (
        <p role="status" className="my-4 text-sm text-emerald">
          Tournament updated.{" "}
          <a className="underline" href={"/tournaments/" + event}>
            View tournament
          </a>
        </p>
      )}
      {note && (
        <p role="status" className="my-4 text-sm text-emerald">
          Page updated.{" "}
          <a className="underline" href={note + "#community-notes"}>
            View updated page
          </a>
        </p>
      )}
      {published && (
        <p role="status" className="my-4 text-sm text-emerald">
          Profile published.{" "}
          <a className="underline" href={"/players/" + published}>
            View player
          </a>
        </p>
      )}
      {error && (
        <p role="alert" className="my-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {items?.map((item) => (
        <article className="border-b border-line py-6 [overflow-wrap:anywhere]" key={item.id}>
          <div className="text-xs text-pewter">
            {item.category} · {item.createdAt.slice(0, 10)} · {item.id.slice(0, 8)}
          </div>
          <h2 id={item.id} tabIndex={-1} className="my-2 scroll-mt-24 text-lg font-semibold">
            {item.subject}
          </h2>
          {item.pageReview ? (
            <ReviewNote
              item={item}
              busy={busy}
              decide={(approve) =>
                void request({
                  id: item.id,
                  status: approve ? "resolved" : "declined",
                  publishNote: approve ? true : undefined,
                })
              }
            />
          ) : item.tournament ? (
            active === item.id ? (
              <ReviewSuggestion
                id={item.id}
                slug={item.tournament}
                auth={{ key: secret, reviewer: true }}
                back={() => select("")}
                complete={(approved) => {
                  setItems((prev) => prev?.filter((task) => task.id !== item.id) ?? []);
                  setEvent(approved ? item.tournament! : "");
                  select("");
                }}
              />
            ) : (
              <>
                <p className="text-sm leading-6 whitespace-pre-wrap">{item.change}</p>
                <div className="mt-4 flex flex-wrap items-center gap-5 text-sm">
                  <button
                    type="button"
                    className="font-semibold text-amber"
                    onClick={() => {
                      select(item.id);
                      setEvent("");
                      setPublished("");
                    }}
                  >
                    Compare changes
                  </button>
                  <a className="text-ice" href={editPath(item.tournament)} target="_blank" rel="noreferrer">
                    Open in Studio ↗
                  </a>
                </div>
              </>
            )
          ) : (
            <>
              <p className="text-sm leading-6 whitespace-pre-wrap">{item.change}</p>
              {item.profile && (
                <>
                  <ProfileChanges review={item.profile} />
                  {item.profile.previous && (
                    <a
                      className="mt-2 block text-sm text-amber"
                      href={"/players/" + item.profile.previous.slug}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Check current profile ↗
                    </a>
                  )}
                  {item.profile.next.links.rankedId && (
                    <a
                      className="mt-2 block text-sm text-amber"
                      rel="noreferrer"
                      target="_blank"
                      href={"/games/aoe2/ladder?mode=rm_1v1&profile=" + item.profile.next.links.rankedId}
                    >
                      Check DE account ↗
                    </a>
                  )}
                </>
              )}
              {item.category === "Tournament" && /^\/tournaments\/[a-z0-9-]+$/.test(item.subject) && (
                <a
                  className="mt-2 block text-sm text-amber"
                  href={editPath(item.subject.slice("/tournaments/".length))}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Studio ↗
                </a>
              )}
              <a
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="mt-3 inline-flex max-w-full items-center gap-1.5 text-sm text-ice"
                href={item.evidence}
              >
                <span className="min-w-0">{item.evidence}</span>
                <ArrowUpRight size={14} aria-hidden className="shrink-0" />
              </a>
              {item.profile && (
                <label className="mt-4 flex items-start gap-2 text-sm leading-5">
                  <input
                    type="checkbox"
                    className="mt-1 accent-amber"
                    checked={checked.includes(item.id)}
                    disabled={busy}
                    onChange={(e) =>
                      setChecked(
                        e.target.checked ? [...checked, item.id] : checked.filter((id) => id !== item.id),
                      )
                    }
                  />
                  I checked the source, identity and public details.
                </label>
              )}
              <div className="mt-5 flex flex-wrap gap-4 text-sm">
                <button
                  type="button"
                  disabled={busy || (!!item.profile && !checked.includes(item.id))}
                  onClick={() =>
                    request({
                      id: item.id,
                      status: "resolved",
                      publishProfile: item.profile ? true : undefined,
                    })
                  }
                  className="inline-flex items-center min-h-10 gap-1.5 rounded-md bg-emerald px-3 font-semibold text-ground disabled:bg-surface disabled:text-pewter"
                >
                  <Check size={16} /> {item.profile ? "Approve and publish" : "Mark resolved"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => request({ id: item.id, status: "declined" })}
                  className="inline-flex items-center gap-1.5 text-pewter"
                >
                  <X size={16} /> Decline
                </button>
              </div>
            </>
          )}
        </article>
      ))}
      {items && next && (
        <div className="my-6 flex justify-center">
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={() => void request(undefined, applied, next)}
          >
            Load more submissions
          </button>
        </div>
      )}
    </div>
  );
}
