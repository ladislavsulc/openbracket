"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, MessageSquare, X } from "lucide-react";
import { applyChanges, type Field } from "@/lib/studio/changes";
import { labelFor } from "@/lib/studio/draft";
import { published } from "@/lib/studio/storage";
import { suggestionsPath, type SuggestionSummary, type SuggestionReview } from "@/lib/studio/suggestions";
import { Summary } from "./compare-changes";
import { reviewHeaders, ReviewAccess, useReviewAccess, type Credential } from "./review-access";
import type { Editor } from "./use-draft";
import "./studio.css";

type Complete = (approved: boolean) => void;

export function ReviewSuggestion({
  slug,
  id,
  auth,
  complete,
  back,
}: {
  slug: string;
  id: string;
  auth: Credential;
  complete: Complete;
  back: () => void;
}) {
  const [review, load] = useState<SuggestionReview>();
  const [checked, confirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, working] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const endpoint = suggestionsPath(slug);
  const { reviewer, key } = auth;
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + "?id=" + encodeURIComponent(id), {
      headers: reviewHeaders({ reviewer, key }),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw Error(data.message);
        if (!controller.signal.aborted) {
          load(data);
          requestAnimationFrame(() => {
            heading.current?.focus();
          });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || "Couldn’t load the comparison.");
      });
    return () => controller.abort();
  }, [endpoint, id, key, reviewer]);

  async function decide(approve: boolean) {
    if (busy || !review || (approve && (!checked || review.item.stamp !== review.stamp))) return;
    working(true);
    setError("");
    try {
      const result = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...reviewHeaders(auth) },
        cache: "no-store",
        body: JSON.stringify(
          approve ? { id, status: "resolved", publish: true, stamp: review.stamp } : { id, status: "declined" },
        ),
      });
      const data = await result.json();
      if (!result.ok) throw Error(data.message);
      complete(approve);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t save your decision. Refresh the inbox before retrying.",
      );
      working(false);
    }
  }

  const item = review?.item;
  const stale = review && item?.stamp !== review.stamp;
  const draft = review && applyChanges(review.current, review.item.changes);
  return (
    <div className="st-stack text-sm [overflow-wrap:anywhere]">
      <button type="button" className="st-link self-start" disabled={busy} onClick={back}>
        ← Back to inbox
      </button>
      {!review && !error && <p role="status">Loading changes…</p>}
      {review && draft && item && (
        <>
          <div>
            <h3 ref={heading} tabIndex={-1} className="text-xl font-semibold">
              {item.summary}
            </h3>
            <p className="mt-1 text-pewter">
              Credit to {item.actor} · {item.createdAt.slice(0, 10)} · {review.current.name}
            </p>
            <a
              target="_blank"
              rel="noopener noreferrer nofollow"
              href={item.evidence}
              className="mt-2 inline-flex max-w-full items-center gap-1.5 text-ice hover:underline"
            >
              <span className="min-w-0">{item.evidence}</span>
              <ArrowUpRight size={14} className="shrink-0" aria-hidden />
            </a>
          </div>
          {stale && (
            <p role="alert" className="st-warning">
              The tournament changed after submission. Compare the suggestion with the current page. You can
              apply the relevant edits manually in Studio, then decline this outdated suggestion.
            </p>
          )}
          {(Object.keys(item.changes) as Field[]).map((field) => (
            <div key={field} className="st-block space-y-3">
              <h4 className="text-base font-semibold">{labelFor(field)}</h4>
              <Summary field={field} base={review.current} draft={draft} suggested />
            </div>
          ))}
          {!stale && (
            <label className="flex items-start gap-2 text-sm leading-5">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-amber"
                checked={checked}
                disabled={busy}
                onChange={(e) => confirm(e.target.checked)}
              />
              I checked the source, public credit and all suggested changes.
            </label>
          )}
        </>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      {review && (
        <div className="flex flex-wrap gap-3">
          {!stale && (
            <button
              type="button"
              className="st-button st-primary"
              disabled={busy || !checked}
              onClick={() => decide(true)}
            >
              <Check size={16} /> Approve and publish
            </button>
          )}
          <button type="button" className="st-button" disabled={busy} onClick={() => decide(false)}>
            <X size={16} /> Decline
          </button>
        </div>
      )}
    </div>
  );
}

export function SuggestionInbox({ editor }: { editor: Editor }) {
  const page = editor.page!;
  const slug = page.tournament.slug;
  const [auth, setAuth] = useReviewAccess(page);
  const [items, setItems] = useState<SuggestionSummary[]>();
  const [error, setError] = useState("");
  const [id, select] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!auth || items) return;
    const controller = new AbortController();
    fetch(suggestionsPath(slug), { headers: reviewHeaders(auth), cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw Error(data.message);
        if (!controller.signal.aborted) setItems(data.items);
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e.message || "Couldn’t open the inbox.");
          setAuth(null);
        }
      });
    return () => controller.abort();
  }, [slug, items, auth, setAuth]);

  function complete(approved: boolean) {
    setItems((old) => old?.filter((item) => item.id !== id));
    setNotice(
      approved
        ? "Changes published. The contributor’s receipt now links to this tournament."
        : "Suggestion declined.",
    );
    select("");
    if (approved)
      void published(slug)
        .then(editor.receive)
        .catch(() => {
          editor.setMessage("The approved edit is live. Reload Studio to get the latest version.");
        });
  }

  if (!auth)
    return (
      <ReviewAccess
        page={page}
        submit={(credential) => {
          setError("");
          setAuth(credential);
        }}
        error={error}
      />
    );
  if (!items) return <p role="status">Loading suggestions…</p>;
  if (id)
    return <ReviewSuggestion id={id} auth={auth} slug={slug} back={() => select("")} complete={complete} />;
  return (
    <div className="st-stack">
      {notice && (
        <p role="status" className="text-sm text-emerald">
          {notice}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 text-sm text-pewter">
        <span>{items.length ? "Oldest suggestions first" : "No pending suggestions"}</span>
        <button
          type="button"
          className="st-link"
          onClick={() => {
            setItems(undefined);
            setNotice("");
          }}
        >
          Refresh
        </button>
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          className="st-block flex items-center gap-3 text-left hover:border-amber"
          type="button"
          onClick={() => {
            select(item.id);
            setNotice("");
          }}
        >
          <MessageSquare size={17} aria-hidden className="shrink-0 text-amber" />
          <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
            <strong className="block">{item.summary}</strong>
            <span className="text-xs text-pewter">
              {item.actor} · {item.createdAt.slice(0, 10)}
            </span>
          </span>
          <ChevronRight className="shrink-0 text-pewter" size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}
