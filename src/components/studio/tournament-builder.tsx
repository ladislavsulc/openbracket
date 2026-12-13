"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  CloudCheck,
  Download,
  Eye,
  FileText,
  FolderOpen,
  GitFork,
  History,
  KeyRound,
  List,
  LoaderCircle,
  MessageSquare,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { check, exportDraft, readDraft, steps, type Step } from "@/lib/studio/draft";
import { deskPath } from "@/lib/studio/scoring";
import { editPath } from "@/lib/studio/policy";
import { download, listDrafts, managedSlugs, removeDraft, storedKey } from "@/lib/studio/storage";
import { ReceiptCard } from "./contributions";
import { Basics } from "./basics";
import { Modal, date } from "./fields";
import { Review, ProblemList, KeyActions, type Published, type Jump } from "./review";
import { SidePreview, Preview } from "./preview";
import { Schedule } from "./schedule";
import { useDraft, type Editor } from "./use-draft";
import "./studio.css";

const loading = () => (
  <div role="status" className="st-empty">
    Loading editor…
  </div>
);
const QuickStart = dynamic(() => import("./quick-setup").then((m) => m.QuickStart), { loading });
const EditAccess = dynamic(() => import("./edit-access").then((m) => m.EditAccess), { loading });
const FormatGuide = dynamic(() => import("./format-guide").then((m) => m.FormatGuide), { loading });
const Format = dynamic(() => import("./format").then((m) => m.Format), { loading });
const Participants = dynamic(() => import("./participants").then((m) => m.Participants), { loading });
const RegistrationInbox = dynamic(() => import("./registration-inbox").then((m) => m.RegistrationInbox), {
  loading,
});
const SuggestionInbox = dynamic(() => import("./suggestion-inbox").then((m) => m.SuggestionInbox), { loading });
const VersionHistory = dynamic(() => import("./version-history").then((m) => m.VersionHistory), { loading });
const BracketEditor = dynamic(() => import("./bracket-editor").then((m) => m.BracketEditor), { loading });
const icons = [FileText, Trophy, Users, CalendarDays, GitFork, Upload];

function LocalFiles({ editor, close }: { editor: Editor; close: () => void }) {
  const [files, refresh] = useState(listDrafts);
  const [managed] = useState(managedSlugs);
  const [error, setError] = useState("");
  const draft = editor.session!;
  return (
    <Modal title="Drafts on this device" onClose={close}>
      {managed.length > 0 && (
        <section>
          <h3 className="mb-1">My tournaments</h3>
          <p className="st-hint mb-2">This browser remembers edit keys for these pages.</p>
          {managed.map((slug) => (
            <a
              className="flex items-center justify-between gap-2 border-b border-line py-3 text-sm hover:text-amber"
              href={editPath(slug)}
              key={slug}
            >
              <KeyRound size={15} className="shrink-0 text-amber" aria-hidden />
              <span className="min-w-0 flex-1 break-all">{slug}</span>
              <ArrowRight size={16} aria-hidden />
            </a>
          ))}
        </section>
      )}
      <p className="st-hint">
        Only this browser can see your drafts. Download a JSON backup to move a draft to another device. Edit
        keys are saved separately.
      </p>
      <div className="flex flex-wrap gap-2">
        <a href="/studio?new=1" className="st-button">
          <Plus size={16} aria-hidden />
          Start new
        </a>
        <label className="st-button">
          <Upload size={15} aria-hidden />
          Import JSON
          <input
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 1500000) throw Error("Choose a JSON file smaller than 1.5 MB.");
                const next = readDraft(await file.text());
                if (
                  (draft.touched || draft.original) &&
                  !window.confirm("Load this file into the current draft? You can undo it before publishing.")
                )
                  return;
                editor.replace(next, "JSON");
                close();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </label>
        <a className="st-button" href="/import">
          Import wikitext
        </a>
      </div>
      {!!files.length && (
        <ul className="divide-y divide-line border-y border-line">
          {files.map((item) => (
            <li key={item.id} className="flex items-center gap-2 py-3">
              <a
                aria-current={item.id === draft.id ? "page" : undefined}
                className="min-w-0 flex-1 hover:text-amber"
                href={
                  item.original ? editPath(item.original.slug) : "/studio?draft=" + encodeURIComponent(item.id)
                }
              >
                <strong className="block truncate">{item.input.name || "Untitled tournament"}</strong>
                <span className="text-xs text-pewter">
                  {item.original ? "Unpublished edit" : "New tournament"} · {date(item.savedAt ?? "")}
                  {item.id === draft.id && " · Current"}
                </span>
              </a>
              <button
                className="st-icon"
                aria-label={"Download " + item.input.name}
                onClick={() =>
                  download((item.input.slug || "tournament") + "-draft.json", exportDraft(item.input))
                }
              >
                <Download size={16} />
              </button>
              {item.id !== draft.id && (
                <button
                  className="st-icon"
                  aria-label={"Forget " + item.input.name}
                  onClick={() => {
                    if (!window.confirm("Remove this local draft? The public page will stay unchanged."))
                      return;
                    if (!removeDraft(item.id, item.savedAt))
                      setError("This draft changed in another tab. Check the latest copy.");
                    refresh(listDrafts());
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="st-link self-start"
        onClick={() => {
          if (
            !window.confirm(
              draft.original
                ? "Discard your local edits and return to the published version?"
                : "Clear the current local draft?",
            )
          )
            return;
          editor.discard();
          close();
        }}
      >
        <RotateCcw size={14} aria-hidden />
        {draft.original ? "Discard local edits" : "Clear current draft"}
      </button>
    </Modal>
  );
}

function Success({ info }: { info: Published }) {
  if (info.receipt)
    return (
      <div className="mx-auto max-w-[650px] space-y-5 px-4 py-12">
        <h1 className="font-display text-3xl font-semibold">Tournament suggestion</h1>
        <ReceiptCard receipt={info.receipt} title="Suggestion submitted" />
        <a className="st-link" href={"/tournaments/" + info.slug}>
          Back to tournament <ArrowRight size={16} />
        </a>
      </div>
    );
  return (
    <div className="mx-auto max-w-[650px] px-4 py-12">
      <div className="st-stack">
        <div className="grid size-12 place-items-center rounded-full bg-emerald/15 text-emerald">
          <Check size={26} aria-hidden />
        </div>
        <h1 className="font-display text-4xl font-bold tracking-tight" aria-live="polite">
          {info.editing ? "Changes published" : "Tournament published"}
        </h1>
        <p className="text-sm text-pewter">
          Your page is public at{" "}
          <a className="break-all text-amber hover:underline" href={"/tournaments/" + info.slug}>
            /tournaments/{info.slug}
          </a>
          .
        </p>
        {info.key && (
          <>
            {!info.stored && (
              <p role="alert" className="st-warning">
                Storage is unavailable here. Save your edit key before leaving this page.
              </p>
            )}
            <KeyActions value={info.key} slug={info.slug} />
          </>
        )}
        <div className="flex flex-wrap gap-3">
          <a className="st-button st-primary" href={"/tournaments/" + info.slug}>
            View tournament <ArrowRight size={16} aria-hidden />
          </a>
          <a className="st-button" href={editPath(info.slug)}>
            Edit tournament
          </a>
          <a className="st-button" href="/organizers">
            My tournaments
          </a>
          <a className="st-link" href="/studio?new=1">
            Create another
          </a>
        </div>
      </div>
    </div>
  );
}

export function TournamentBuilder({ editSlug }: { editSlug?: string }) {
  const editor = useDraft(editSlug);
  const { session, change, canUndo, canRedo, travel, failure, storage, message } = editor;
  const [modal, show] = useState<
    | "quick"
    | "preview"
    | "drafts"
    | "steps"
    | "key"
    | "versions"
    | "suggestions"
    | "registrations"
    | "guide"
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [accessRevision, refreshAccess] = useState(0);
  const [success, setSuccess] = useState<Published>();
  const [reviewed, setReviewed] = useState(false);
  const [visited, setVisited] = useState<Set<Step>>(new Set());
  const region = useRef<HTMLDivElement>(null);
  const report = useMemo(() => session && check(session.input), [session?.input]);
  const editing = !!session?.original;
  useEffect(() => {
    const tool = new URLSearchParams(location.search).get("tool");
    const query = new URLSearchParams(location.search);
    if (
      tool === "quick" &&
      query.has("new") &&
      !query.has("edit") &&
      !query.has("draft") &&
      !query.has("from") &&
      !query.has("copy") &&
      !query.has("pool") &&
      (!query.get("game") || query.get("game") === "aoe2") &&
      !editing
    )
      show("quick");
    if (tool === "guide") show("guide");
    if (!editing) return;
    if (tool === "suggestions" || tool === "registrations" || tool === "key") show(tool);
  }, [editing]);

  useEffect(() => {
    if (busy || success || modal) return;
    function keys(e: KeyboardEvent) {
      if (e.isComposing || document.querySelector("dialog[open]") || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        editor.flush();
        return;
      }
      if (e.target instanceof HTMLElement && e.target.matches("input,textarea,select,[contenteditable]"))
        return;
      if (key === "z" || key === "y") {
        e.preventDefault();
        travel(e.shiftKey || key === "y" ? "future" : "past");
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [busy, success, modal, travel, editor.flush]);

  if (failure)
    return (
      <div className="site-width py-16">
        <h1 className="font-display text-3xl font-semibold">Couldn’t open Studio</h1>
        <p className="my-4 text-pewter" role="alert">
          {failure}
        </p>
        <div className="flex gap-3">
          <button className="st-button" onClick={() => location.reload()}>
            Retry
          </button>
          <a className="st-button" href="/studio?new=1">
            Start a new draft
          </a>
        </div>
      </div>
    );
  if (success) return <Success info={success} />;
  if (!session || !report)
    return (
      <div className="site-width flex min-h-[50vh] items-center justify-center gap-2 text-pewter" role="status">
        <LoaderCircle className="animate-spin" size={18} aria-hidden />
        Opening Studio…
      </div>
    );

  const { step, input } = session;
  const { draft, errors, suggestions } = report;
  const currentErrors = errors.filter((e) => e.step === step);
  const showErrors = reviewed || visited.has(step);
  const key = editing ? storedKey(draft.slug) : "";
  const jump: Jump = (to, field) => {
    if (busy) return;
    setVisited((previous) => new Set([...previous, step]));
    if (to === 5) setReviewed(true);
    editor.go(to);
    show(null);
    const focus = () => {
      const node = field ? document.getElementById("st-" + field) : null;
      const target = node ?? document.getElementById("studio-step") ?? region.current;
      if (!target) return;
      if (node) {
        const parent = node.closest("details");
        if (parent) parent.open = true;
      }
      target.focus({ preventScroll: true });
      const top = target.getBoundingClientRect().top;
      if (top < 76 || top > window.innerHeight * 0.65 || window.scrollY > 50)
        target.scrollIntoView({ block: "start" });
    };
    requestAnimationFrame(() => {
      if (document.getElementById("studio-step")) focus();
      else {
        const observer = new MutationObserver(() => {
          if (document.getElementById("studio-step")) {
            observer.disconnect();
            focus();
          }
        });
        if (region.current) observer.observe(region.current, { childList: true, subtree: true });
        setTimeout(() => observer.disconnect(), 2500);
      }
    });
  };
  const nav = (
    <nav aria-label="Tournament steps" className="st-nav">
      {steps.map((text, k) => {
        const Icon = icons[k],
          position = k as Step;
        const invalid = errors.some((p) => p.step === position);
        const complete = !invalid && visited.has(position) && position !== 5;
        return (
          <button
            key={text}
            aria-current={step === k ? "step" : undefined}
            disabled={busy}
            onClick={() => jump(position)}
          >
            <span className="st-dot" data-done={complete}>
              {complete && <Check size={10} strokeWidth={3} aria-hidden />}
            </span>
            <Icon size={19} strokeWidth={1.7} aria-hidden />
            <span>{text}</span>
            {invalid && (reviewed || visited.has(position)) && (
              <CircleAlert size={14} className="ml-auto text-amber" aria-label="Needs review" />
            )}
          </button>
        );
      })}
    </nav>
  );
  const tools = (
    <div className="st-files">
      <a className="st-workspace-link" href="/organizers" onClick={() => editor.flush()}>
        <List size={16} aria-hidden />
        My tournaments
      </a>
      <button
        onClick={() => {
          editor.flush();
          show("drafts");
        }}
      >
        <FolderOpen size={16} aria-hidden />
        Drafts & imports
      </button>
      <button onClick={() => download((draft.slug || "tournament") + "-draft.json", exportDraft(input))}>
        <Download size={16} aria-hidden />
        Download draft
      </button>
      {editing && !!session.original?.bracket.length && (
        <a className="st-workspace-link" href={deskPath(draft.slug)} onClick={() => editor.flush()}>
          <Trophy size={16} aria-hidden />
          Score desk
        </a>
      )}
      {editing && (
        <button
          onClick={() => {
            editor.flush();
            show("registrations");
          }}
        >
          <Users size={16} aria-hidden />
          Registrations
        </button>
      )}
      {editing && (
        <button
          onClick={() => {
            editor.flush();
            show("suggestions");
          }}
        >
          <MessageSquare size={16} aria-hidden />
          Suggested edits
        </button>
      )}
      {editing && (
        <button onClick={() => show("versions")}>
          <History size={16} aria-hidden />
          Version history
        </button>
      )}
      {editing && (
        <button
          onClick={() => {
            editor.flush();
            show("key");
          }}
        >
          <KeyRound size={16} aria-hidden />
          Edit access
        </button>
      )}
    </div>
  );
  const editProps = { data: input, change, problems: showErrors ? currentErrors : [] };
  const next = () => jump(Math.min(5, step + 1) as Step);
  const mobile = (
    <button className="st-stage-menu" disabled={busy} onClick={() => show("steps")}>
      <List size={17} aria-hidden />
      Step {step + 1} of 6 · {steps[step]}
    </button>
  );
  return (
    <div className="site-width st-shell">
      <div className="st-top">
        <div className="st-breadcrumb">
          <a href="/studio">Studio</a>
          <ChevronRight size={13} aria-hidden />
          {editing ? (
            <a href={"/tournaments/" + draft.slug}>{session.original?.name}</a>
          ) : (
            <span>New tournament</span>
          )}
        </div>
        <div className="st-toolbar">
          <h1>{editing ? "Edit tournament" : "Create tournament"}</h1>
          <span className="st-save" title="Drafts stay in this browser until you publish">
            {storage === "other" || storage === "blocked" ? (
              <CircleAlert size={17} className="text-amber" aria-hidden />
            ) : (
              <CloudCheck size={20} aria-hidden />
            )}
            {storage === "saved"
              ? "Saved on this device"
              : storage === "saving"
                ? "Saving…"
                : storage === "other"
                  ? "Another tab is editing"
                  : storage === "blocked"
                    ? "Local save failed"
                    : "Local draft"}
          </span>
          <div className="st-actions">
            <div className="flex">
              <button
                className="st-icon"
                disabled={!canUndo || busy}
                aria-label="Undo"
                title="Undo"
                onClick={() => travel("past")}
              >
                <Undo2 size={17} />
              </button>
              <button
                className="st-icon"
                disabled={!canRedo || busy}
                aria-label="Redo"
                title="Redo"
                onClick={() => travel("future")}
              >
                <Redo2 size={17} />
              </button>
            </div>
            <button className="st-button" disabled={busy} onClick={() => show("preview")}>
              <Eye size={17} aria-hidden />
              Preview
            </button>
            {step !== 5 ? (
              <button className="st-button st-primary" onClick={() => jump(5)}>
                Review & publish <ArrowRight size={16} aria-hidden />
              </button>
            ) : (
              <button className="st-button" disabled={busy} onClick={() => jump(0)}>
                Back to basics
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="st-layout">
        <div className="st-left">
          <div>
            {nav}
            {tools}
          </div>
        </div>
        <div className="st-center" ref={region} tabIndex={-1}>
          {mobile}
          <fieldset className="st-stack min-w-0" disabled={busy}>
            {storage === "blocked" && (
              <div role="alert" className="st-warning">
                Can’t save on this device. Download your draft before leaving this page.
              </div>
            )}
            {storage === "other" && (
              <div className="st-warning" role="alert">
                <p>
                  This draft changed in another tab. The other tab’s version is safe. Download your work before
                  reloading or save a separate copy.
                </p>
                <div className="mt-2 flex gap-3">
                  <button className="st-link" onClick={() => location.reload()}>
                    Reload version
                  </button>
                  <button className="st-link" onClick={() => editor.discard(true)}>
                    Save a copy
                  </button>
                </div>
              </div>
            )}
            {message && (
              <div className="st-notice" role="status">
                <span className="flex-1">{message}</span>
                {!editing && (
                  <a className="st-link" href="/studio?new=1">
                    Start new
                  </a>
                )}
                <button aria-label="Dismiss notice" className="st-icon" onClick={() => editor.setMessage("")}>
                  <X size={15} />
                </button>
              </div>
            )}
            {step !== 5 && editor.conflict && (
              <button className="st-warning text-left" onClick={() => jump(5)}>
                A newer version is published. Review and merge your changes →
              </button>
            )}
            {step !== 5 && showErrors && !!currentErrors.length && (
              <ProblemList problems={currentErrors} jump={jump} />
            )}
            {editing && !key && editor.page?.access !== "open" && step === 0 && (
              <p className="st-notice text-sm text-pewter">
                <MessageSquare size={16} aria-hidden className="shrink-0 text-amber" />
                You can suggest edits without a key. Make your changes, then add a source at the review step.
              </p>
            )}
            {step === 0 && <Basics {...editProps} editing={editing} guide={() => show("guide")} />}
            {step === 1 && <Format {...editProps} guide={() => show("guide")} />}
            {step === 2 && <Participants {...editProps} />}
            {step === 3 && <Schedule {...editProps} draw={() => jump(4)} />}
            {step === 4 && <BracketEditor {...editProps} />}
            {step === 5 && (
              <Review
                key={accessRevision}
                editor={editor}
                draft={draft}
                errors={errors}
                suggestions={suggestions}
                jump={jump}
                busy={busy}
                onBusy={setBusy}
                success={(result) => {
                  window.history.replaceState(window.history.state, "", editPath(result.slug));
                  setSuccess(result);
                  window.scrollTo(0, 0);
                }}
              />
            )}
          </fieldset>
          <div className="st-bottom">
            {step > 0 && (
              <button className="st-button" disabled={busy} onClick={() => jump((step - 1) as Step)}>
                <ArrowLeft size={16} aria-hidden />
                Back
              </button>
            )}
            <span className="st-step-count">{step + 1} / 6</span>
            {step < 5 && (
              <button className="st-button st-primary ml-auto" onClick={next}>
                {step === 4 ? "Review" : "Continue"}
                <ArrowRight size={16} aria-hidden />
              </button>
            )}
          </div>
        </div>
        <SidePreview draft={draft} errors={errors} jump={jump} />
      </div>
      {modal === "registrations" && editor.page && (
        <Modal title="Registrations" onClose={() => show(null)}>
          <RegistrationInbox
            editor={editor}
            go={(step) => {
              show(null);
              jump(step);
            }}
          />
        </Modal>
      )}
      {modal === "quick" && !editing && !session.touched && input.game === "aoe2" && (
        <QuickStart
          close={() => {
            show(null);
            window.history.replaceState(window.history.state, "", "/studio?new=1");
          }}
          finish={(data) => {
            change(data);
            jump(5);
            editor.setMessage("Your draft is ready. Check the listing and any pairings before publishing.");
          }}
        />
      )}
      {modal === "guide" && (
        <Modal title="Choose a tournament format" onClose={() => show(null)}>
          <FormatGuide data={input} change={change} close={() => show(null)} />
        </Modal>
      )}
      {modal === "suggestions" && (
        <Modal title="Suggested edits" onClose={() => show(null)}>
          <SuggestionInbox editor={editor} />
        </Modal>
      )}
      {modal === "versions" && (
        <Modal title="Version history" onClose={() => show(null)}>
          <VersionHistory editor={editor} close={() => show(null)} />
        </Modal>
      )}
      {modal === "preview" && <Preview draft={draft} onClose={() => show(null)} />}
      {modal === "steps" && (
        <Modal title="Tournament steps" onClose={() => show(null)}>
          {nav}
          {tools}
        </Modal>
      )}
      {modal === "drafts" && <LocalFiles editor={editor} close={() => show(null)} />}
      {modal === "key" && editor.page && (
        <EditAccess
          page={editor.page}
          receive={editor.receive}
          close={() => show(null)}
          changed={(stamp) => {
            if (stamp) editor.updatedAccess(stamp);
            refreshAccess((r) => r + 1);
          }}
        />
      )}
    </div>
  );
}
