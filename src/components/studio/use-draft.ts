"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TournamentInput } from "@/lib/types";
import {
  initialSession,
  saveLocal,
  removeDraft,
  draftKey,
  stepKeys,
  type LocalDraft,
  type Page,
} from "@/lib/studio/storage";
import { blank, inputOf, type Step, type Update } from "@/lib/studio/draft";
import { editPath } from "@/lib/studio/policy";
import { rebase, same, type Field } from "@/lib/studio/changes";

type Snapshot = { input: TournamentInput; step: Step };
type History = { past: Snapshot[]; future: Snapshot[]; group: string; at: number };
const fresh = (): History => ({ past: [], future: [], group: "", at: 0 });
const snapshot = ({ input, step }: LocalDraft): Snapshot => ({ input, step });
const MAX_UNDO = 45;

export function useDraft(editSlug?: string) {
  const [session, setSession] = useState<LocalDraft>();
  const [page, setPage] = useState<Page>();
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [storage, setStorage] = useState<"ready" | "saving" | "saved" | "blocked" | "other">("ready");
  const history = useRef(fresh());
  const stamp = useRef<string | undefined>(undefined);
  const last = useRef<LocalDraft | undefined>(undefined);
  const skipSave = useRef(false);

  useEffect(() => {
    let cancelled = false;
    initialSession(window.location.pathname, window.location.search, editSlug)
      .then((result) => {
        if (cancelled) return;
        stamp.current = result.draft.savedAt;
        if (stamp.current) {
          last.current = result.draft;
          setStorage("saved");
        }
        setSession(result.draft);
        setMessage(result.message);
        setPage(result.page);
        if (result.page) document.title = "Edit " + result.page.tournament.name + " · OpenBracket";
      })
      .catch((error) => {
        if (!cancelled) setFailure(error instanceof Error ? error.message : "Couldn’t load this draft.");
      });
    return () => {
      cancelled = true;
    };
  }, [editSlug]);

  // Keep the section in a published event's edit link current, including after undo.
  // Leave initial tool links alone until the first step change. New drafts keep their private URL.
  const slug = session?.original?.slug;
  const step = session?.step;
  const previous = useRef<{ slug?: string; step?: Step }>({});
  useEffect(() => {
    const from = previous.current;
    previous.current = { slug, step };
    if (!slug || step === undefined || from.slug !== slug || from.step === step || skipSave.current) return;
    const url = new URL(editPath(slug), window.location.origin);
    url.searchParams.set("step", stepKeys[step]);
    window.history.replaceState(window.history.state, "", url);
  }, [slug, step]);

  const flush = useCallback(() => {
    if (!session?.touched || skipSave.current || last.current === session) return;
    try {
      const next = saveLocal(session, stamp.current);
      if (!next) {
        setStorage("other");
        return false;
      }
      stamp.current = next;
      last.current = session;
      setStorage("saved");
      // Make a reload recover this exact draft, even if another tab opened
      // a new tournament in the meantime. No edit keys appear in the URL.
      if (!session.original && new URLSearchParams(location.search).get("draft") !== session.id) {
        window.history.replaceState(
          window.history.state,
          "",
          "/studio?draft=" + encodeURIComponent(session.id),
        );
      }
    } catch {
      setStorage("blocked");
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    function changed(e: StorageEvent) {
      if ((e.key === draftKey(session!.id) || e.key === null) && !skipSave.current) setStorage("other");
    }
    function onUnload(e: BeforeUnloadEvent) {
      flush();
      if (!skipSave.current && session?.touched && last.current !== session) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    function hide() {
      if (document.visibilityState === "hidden") flush();
    }
    const save = session.touched && last.current !== session && !skipSave.current;
    const token = save ? window.setTimeout(flush, 280) : undefined;
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.clearTimeout(token);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [session, flush]);

  const change: Update = useCallback(
    (patch, group) => {
      if (!session || skipSave.current) return;
      const input = { ...session.input, ...patch };
      if (same(input, session.input)) return;
      const h = history.current;
      const now = Date.now();
      if (!group || group !== h.group || now - h.at > 700) {
        h.past = [...h.past.slice(1 - MAX_UNDO), snapshot(session)];
      }
      h.group = group ?? "";
      h.at = now;
      h.future = [];
      setSession({ ...session, input, touched: true });
      setStorage((s) => (s === "other" ? s : "saving"));
    },
    [session],
  );

  const travel = useCallback(
    (direction: "past" | "future") => {
      if (!session) return;
      const h = history.current;
      const target = h[direction].pop();
      if (!target) return;
      h[direction === "past" ? "future" : "past"].push(snapshot(session));
      h.group = "";
      setSession({ ...session, ...target, touched: true });
    },
    [session],
  );

  function credit(values: Pick<LocalDraft, "actor" | "comment" | "suggest" | "evidence">) {
    if (!session) return;
    setSession({ ...session, ...values, touched: true });
    setStorage((s) => (s === "other" ? s : "saving"));
  }

  function go(step: Step) {
    // Quick setup applies the form and advances in the same click.
    setSession((current) => (current && current.step !== step ? { ...current, step } : current));
  }

  function replace(input: TournamentInput, imported?: string) {
    if (!session) return;
    history.current.past = [...history.current.past.slice(1 - MAX_UNDO), snapshot(session)];
    history.current.future = [];
    history.current.group = "";
    const next = session.original
      ? { ...input, slug: session.original.slug, verifiedOrganizer: session.original.verifiedOrganizer }
      : input;
    setSession({ ...session, step: 0, input: next, imported, touched: true });
    setStorage((s) => (s === "other" ? s : "saving"));
    setMessage("Loaded the draft. Check each section before publishing.");
  }

  function discard(copy = false) {
    if (!session) return;
    if (!copy) removeDraft(session.id, stamp.current);
    const original = page && inputOf(page.tournament);
    history.current = fresh();
    stamp.current = undefined;
    last.current = undefined;
    const next: LocalDraft = {
      id: original && !copy ? session.id : crypto.randomUUID(),
      input: copy ? { ...session.input, verifiedOrganizer: false } : (original ?? blank()),
      original: copy ? undefined : original,
      stamp: copy ? undefined : page?.tournament.updatedAt,
      step: 0,
      touched: copy,
    };
    if (copy) setPage(undefined);
    setSession(next);
    if (!next.original) window.history.replaceState(window.history.state, "", "/studio?new=1");
    setStorage("ready");
    setMessage(
      copy ? "Saved a separate draft. Choose a new address to publish a copy." : "Local changes cleared.",
    );
  }

  function finish() {
    skipSave.current = true;
    if (session) removeDraft(session.id, stamp.current);
  }

  function updatedAccess(nextStamp: string) {
    if (!page) return;
    const before = page.tournament.updatedAt;
    setPage({ ...page, access: "private", tournament: { ...page.tournament, updatedAt: nextStamp } });
    // A key change only bumps the stamp. Keep open field edits, including
    // the undo stack. An older unresolved content conflict must stay open.
    setSession((prev) => (prev?.stamp === before ? { ...prev, stamp: nextStamp } : prev));
  }

  function receive(next: Page) {
    if (!page || next.tournament.id !== page.tournament.id) {
      setMessage("The tournament at this address changed. Save a copy and reopen Studio.");
      return;
    }
    const input = inputOf(next.tournament);
    // Keep an organizer’s unfinished work available for the normal merge
    // workflow if they reviewed a community edit while drafting their own.
    setPage(next);
    setSession((prev) =>
      !prev || prev.touched || prev.original?.slug !== next.tournament.slug
        ? prev
        : { ...prev, input, original: input, stamp: next.tournament.updatedAt },
    );
  }

  const latest = page && inputOf(page.tournament);
  const conflict =
    session?.original && page && latest && session.stamp !== page.tournament.updatedAt
      ? rebase(session.original, session.input, latest)
      : null;

  function reconcile(useLatest: Field[]) {
    if (!session || !conflict || !latest || !page) return;
    const input = { ...conflict.merged, ...Object.fromEntries(useLatest.map((key) => [key, latest[key]])) };
    history.current = fresh();
    setSession({ ...session, input, original: latest, stamp: page.tournament.updatedAt, touched: true });
    setMessage("Merged with the latest version. Review the changes before saving.");
  }
  return {
    session,
    page,
    setPage,
    receive,
    updatedAccess,
    change,
    credit,
    message,
    setMessage,
    failure,
    storage,
    go,
    replace,
    discard,
    finish,
    conflict,
    reconcile,
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
    travel,
    flush,
  };
}

export type Editor = ReturnType<typeof useDraft>;
