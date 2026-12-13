"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Plus, ShieldCheck, X } from "lucide-react";
import { PageHead } from "@/components/aoe2/elements";
import { fetchNote, NoteContent } from "@/components/aoe2/page-notes";
import { pageApi } from "@/lib/note-links";
import {
  noteKind,
  noteKey,
  pageNoteSchema,
  pageProposalSchema,
  type PageSnapshot,
  type PageProposal,
} from "@/lib/page-note";
import type { ProfileReceipt } from "@/lib/profile-contribution";
import { originalNote, proposedNote, readDraft, type NoteDraft } from "@/lib/studio/note-draft";
import { keepReceipt, ReceiptCard, tracker } from "./contributions";
import { NoteComparison } from "./note-comparison";

const hub = "/games/aoe2";

export function NoteBuilder() {
  const [base, setBase] = useState<PageSnapshot>();
  const [error, setError] = useState("");
  useEffect(() => {
    const page = new URLSearchParams(location.search).get("page");
    if (!page) {
      setError("Choose a page in the archive and select Add a sourced note.");
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    fetchNote(page, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setBase(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => clearTimeout(timeout));
    const failed = () => setError("Loading took too long. Reload to try again.");
    controller.signal.addEventListener("abort", failed, { once: true });
    return () => {
      clearTimeout(timeout);
      controller.signal.removeEventListener("abort", failed);
      controller.abort();
    };
  }, []);
  if (!base)
    return (
      <PageHead title="Suggest a page note" back={[hub, "Age of Empires II"]}>
        {error ? (
          <p role="alert">
            {error}{" "}
            <a className="text-amber underline" href={hub}>
              Browse the archive
            </a>
          </p>
        ) : (
          <p role="status">Loading the latest version…</p>
        )}
      </PageHead>
    );
  return <Editor initial={base} />;
}

function Editor({ initial }: { initial: PageSnapshot }) {
  const [base, setBase] = useState(initial);
  const key = noteKey(base.page);
  const [entry, change] = useState<NoteDraft>(() => originalNote(initial));
  const [draftStatus, setDraftStatus] = useState("Only on this device");
  const [otherTab, setOtherTab] = useState(false);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<PageProposal>();
  const [consent, setConsent] = useState(false);
  const [receipt, setReceipt] = useState<ProfileReceipt>();
  const heading = useRef<HTMLHeadingElement>(null);
  const issueRef = useRef<HTMLParagraphElement>(null);
  const previous = useRef<string | null>(null);
  const stale = entry.version !== base.version;
  const preview = pageNoteSchema.safeParse(proposedNote(entry));

  useEffect(() => {
    const watch = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== previous.current) setOtherTab(true);
    };
    window.addEventListener("storage", watch);
    try {
      previous.current = localStorage.getItem(key);
      const older = readDraft(previous.current);
      if (older) {
        change(older);
        setDraftStatus("Draft restored");
      }
    } catch {
      setDraftStatus("Storage unavailable");
    }
    return () => window.removeEventListener("storage", watch);
  }, [key]);

  function update(patch: Partial<NoteDraft>, force = false) {
    const next = { ...entry, ...patch };
    change(next);
    setConsent(false);
    setReview(undefined);
    setIssue("");
    try {
      if (!force && localStorage.getItem(key) !== previous.current) {
        setOtherTab(true);
        return;
      }
      const raw = JSON.stringify(next);
      if (raw === JSON.stringify(originalNote(base))) {
        localStorage.removeItem(key);
        previous.current = null;
        setDraftStatus("Only on this device");
      } else {
        localStorage.setItem(key, raw);
        previous.current = raw;
        setDraftStatus("Draft saved on this device");
      }
      setOtherTab(false);
    } catch {
      setDraftStatus("Storage unavailable. Keep this tab open.");
    }
  }

  function focusHeading() {
    requestAnimationFrame(() => heading.current?.focus());
  }
  function warn(message: string) {
    setIssue(message);
    requestAnimationFrame(() => issueRef.current?.focus());
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || otherTab || stale) return;
    if (!review) {
      const result = pageProposalSchema.safeParse({
        page: base.page,
        version: base.version,
        note: proposedNote(entry),
        reason: entry.reason,
        evidence: entry.remove ? entry.evidence : undefined,
        publishConsent: true,
      });
      if (!result.success) {
        warn(result.error.issues[0]?.message || "Check the note and its sources.");
        return;
      }
      if (JSON.stringify(result.data.note) === JSON.stringify(base.note)) {
        warn("Change the note, sources or spoiler setting before sending it for review.");
        return;
      }
      setReview(result.data);
      setIssue("");
      focusHeading();
      return;
    }
    if (!consent) return;
    setBusy(true);
    setIssue("");
    try {
      const response = await fetch(pageApi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(review),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (response.status === 409) {
        const latest = await fetchNote(base.page);
        setBase(latest);
        setReview(undefined);
        setConsent(false);
        focusHeading();
        return;
      }
      if (!response.ok) throw Error(result.message || "Couldn’t send this note.");
      keepReceipt(result.id, base.title + " · Page note");
      try {
        if (localStorage.getItem(key) === previous.current) localStorage.removeItem(key);
      } catch {
        /* Receipt is shown below. */
      }
      setReceipt(result);
      window.scrollTo(0, 0);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Couldn’t send the proposal. Your draft is still here.");
    } finally {
      setBusy(false);
    }
  }
  const header = (
    <PageHead
      title={base.title}
      back={[base.page + "#community-notes", "Back to " + base.category.toLowerCase()]}
      actions={
        <a className="control" href={tracker}>
          My contributions <ArrowRight size={15} aria-hidden />
        </a>
      }
    >
      {noteKind(base.category)}
    </PageHead>
  );
  if (receipt)
    return (
      <div className="max-w-3xl">
        {header}
        <ReceiptCard receipt={receipt} title="Page note submitted" />
      </div>
    );

  return (
    <>
      {header}
      <form className={"text-sm " + (review ? "max-w-4xl" : "split")} onSubmit={submit} autoComplete="off">
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title outline-none" ref={heading} tabIndex={-1}>
              {review ? "Review your changes" : "Community note"}
            </h2>
            <span className="flex items-center gap-1.5 text-[13px] text-pewter">
              <Check size={14} className="text-emerald" aria-hidden />
              {draftStatus}
            </span>
          </div>
          {otherTab && (
            <div role="alert" className="mb-5 rounded-lg border border-amber/40 p-4 leading-6">
              <strong>A second tab changed this draft.</strong> Changes in this tab are paused.
              <div className="mt-2 flex flex-wrap gap-3">
                <button type="button" className="control" onClick={() => location.reload()}>
                  Load saved draft
                </button>
                <button type="button" className="control" onClick={() => update({}, true)}>
                  Keep this tab’s draft
                </button>
              </div>
            </div>
          )}
          {stale && (
            <div role="alert" className="mb-6 rounded-xl border border-amber/50 p-4 leading-6">
              <h3 className="small-title">The page changed after you started</h3>
              <p>Compare your draft with version {base.version}. You can still revise it before submitting.</p>
              <NoteComparison
                current={base}
                next={
                  entry.remove
                    ? null
                    : (preview.data ?? { text: entry.text, sources: [], spoilers: entry.spoilers })
                }
              />
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="control"
                  onClick={() => update({ version: base.version, remove: entry.remove && !!base.note })}
                >
                  Keep draft and use latest version
                </button>
                <button type="button" className="control" onClick={() => update(originalNote(base))}>
                  Discard draft
                </button>
              </div>
            </div>
          )}
          {review ? (
            <>
              <NoteComparison current={base} next={review.note} />
              <p className="mb-2 leading-6 [overflow-wrap:anywhere]">
                <strong>Private reason</strong> · {review.reason}
              </p>
              {review.evidence && (
                <p className="mb-2 leading-6 [overflow-wrap:anywhere]">Removal source · {review.evidence}</p>
              )}
              <label className="mt-5 flex items-start gap-3 leading-6">
                <input
                  type="checkbox"
                  className="mt-1.5 accent-amber"
                  required
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I’ve checked the sources and have permission to publish this change. An editor will review it
                first.
              </label>
            </>
          ) : (
            <div className="grid gap-5">
              {base.note && (
                <div className="flex flex-wrap gap-2">
                  {["Edit note", "Request removal"].map((label, i) => (
                    <button
                      type="button"
                      className="control"
                      key={label}
                      aria-pressed={entry.remove === Boolean(i)}
                      onClick={() => update({ remove: !!i })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {entry.remove ? (
                <label className="grid gap-2 font-medium">
                  Removal source
                  <input
                    type="url"
                    required
                    placeholder="https://"
                    className="control w-full"
                    maxLength={1200}
                    value={entry.evidence}
                    onChange={(e) => update({ evidence: e.target.value })}
                  />
                  <span className="text-[13px] font-normal text-pewter">
                    Link to the retraction or updated information. Only editors see this evidence.
                  </span>
                </label>
              ) : (
                <>
                  <div className="grid min-w-0 gap-2">
                    <div className="flex justify-between gap-3">
                      <label htmlFor="note-text" className="font-medium">
                        Public text
                      </label>
                      <span className="text-xs text-pewter">{entry.text.length} / 1,600</span>
                    </div>
                    <textarea
                      rows={6}
                      id="note-text"
                      minLength={30}
                      maxLength={1600}
                      required
                      placeholder="What should a reader know about this page?"
                      className="control w-full resize-y max-sm:text-base!"
                      aria-describedby="note-hint"
                      value={entry.text}
                      onChange={(e) => update({ text: e.target.value })}
                    />
                    <p id="note-hint" className="text-[13px] leading-5 text-pewter">
                      Write at least 30 characters in your own words. Leave out personal details, links and
                      markup.
                    </p>
                  </div>
                  <label className="flex items-start gap-3 leading-5">
                    <input
                      type="checkbox"
                      className="mt-1 accent-amber"
                      checked={entry.spoilers}
                      onChange={(e) => update({ spoilers: e.target.checked })}
                    />
                    Hide this note when readers hide scores
                  </label>
                  <fieldset className="min-w-0">
                    <legend className="mb-1 font-medium">Public sources</legend>
                    <p className="mb-3 text-[13px] leading-5 text-pewter">
                      Link directly to the passage that supports your note. Readers will see these links.
                    </p>
                    {entry.sources.map((link, index) => (
                      <div className="mb-2 flex gap-2" key={index}>
                        <input
                          type="url"
                          className="control grow"
                          aria-label={"Source " + (index + 1)}
                          placeholder="https://"
                          required
                          maxLength={1200}
                          value={link}
                          onChange={(e) =>
                            update({ sources: entry.sources.map((s, i) => (i === index ? e.target.value : s)) })
                          }
                        />
                        {entry.sources.length > 1 && (
                          <button
                            className="control"
                            type="button"
                            aria-label={"Remove source " + (index + 1)}
                            onClick={() => update({ sources: entry.sources.filter((_, i) => i !== index) })}
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>
                    ))}
                    {entry.sources.length < 4 && (
                      <button
                        type="button"
                        className="more-link"
                        onClick={() => update({ sources: [...entry.sources, ""] })}
                      >
                        <Plus size={15} />
                        Add source
                      </button>
                    )}
                  </fieldset>
                </>
              )}
              <label className="grid gap-2 font-medium">
                Reason for the change
                <input
                  className="control w-full"
                  placeholder="What changed and why?"
                  minLength={8}
                  maxLength={240}
                  required
                  value={entry.reason}
                  onChange={(e) => update({ reason: e.target.value })}
                />
                <span className="text-[13px] font-normal text-pewter">Only editors see this explanation.</span>
              </label>
            </div>
          )}
          {issue && (
            <p role="alert" ref={issueRef} tabIndex={-1} className="mt-4 text-red-300">
              {issue}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            {review && (
              <button
                type="button"
                className="control"
                disabled={busy}
                onClick={() => {
                  setReview(undefined);
                  setConsent(false);
                  setIssue("");
                  focusHeading();
                }}
              >
                <ArrowLeft size={16} />
                Back to editing
              </button>
            )}
            <button
              type="submit"
              className="control primary"
              disabled={busy || stale || otherTab || (!!review && !consent)}
            >
              {busy ? "Sending…" : review ? "Send for review" : "Review changes"} <ArrowRight size={16} />
            </button>
            {!review && (
              <a className="quiet-link lg:hidden!" href="#note-preview">
                Preview ↓
              </a>
            )}
          </div>
        </section>
        {!review && (
          <aside className="aside min-w-0" id="note-preview">
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="mb-4 flex items-center gap-2 font-semibold">
                <BookOpen size={16} aria-hidden className="text-amber" />
                Page preview
              </h2>
              {entry.remove ? (
                <p className="leading-6 text-pewter">This request removes the current note and its sources.</p>
              ) : preview.success ? (
                <NoteContent note={preview.data} />
              ) : (
                <p className="leading-6 whitespace-pre-line text-pewter [overflow-wrap:anywhere]">
                  {entry.text ||
                    "Your text will appear here as you write. Add a public source to complete the preview."}
                </p>
              )}
            </section>
            {base.note && (
              <details className="mt-5">
                <summary className="py-2 font-semibold">Published version {base.version}</summary>
                <NoteContent note={base.note} full />
              </details>
            )}
            <div className="mt-6 flex items-start gap-3 leading-6 text-pewter">
              <ShieldCheck className="mt-0.5 shrink-0 text-emerald" size={18} aria-hidden />
              <p>
                Every note goes through review. To fix a score, ranking or source record,{" "}
                <a className="text-amber underline" href={hub + "/coverage"}>
                  report a correction
                </a>
                .
              </p>
            </div>
          </aside>
        )}
      </form>
    </>
  );
}
