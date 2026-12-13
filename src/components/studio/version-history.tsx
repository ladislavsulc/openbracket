"use client";

import { useEffect, useState } from "react";
import { ChevronRight, History, Undo2 } from "lucide-react";
import { diff, type Field } from "@/lib/studio/changes";
import { inputOf, labelFor } from "@/lib/studio/draft";
import { ReviewAccess, reviewHeaders, useReviewAccess } from "./review-access";
import type { TournamentInput } from "@/lib/types";
import { Summary } from "./compare-changes";
import type { Editor } from "./use-draft";

type Entry = { id: string; savedAt: string; changedAt: string; actor: string; summary: string };
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" }) + " UTC";

export function VersionHistory({ editor, close }: { editor: Editor; close: () => void }) {
  const page = editor.page!;
  const draft = editor.session!.input;
  const { slug } = page.tournament;
  const [auth, setAuth] = useReviewAccess(page);
  const [entries, setEntries] = useState<Entry[]>();
  const [entry, setEntry] = useState<Entry>();
  const [version, setVersion] = useState<TournamentInput>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth) return;
    if (!entry && entries) return;
    const controller = new AbortController();
    const headers = reviewHeaders(auth);
    const url =
      "/api/v1/tournaments/" + slug + "/versions" + (entry ? "?id=" + encodeURIComponent(entry.id) : "");
    fetch(url, { headers, cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 403)
          throw new Error("This key doesn’t give you access to the version history.");
        if (response.status === 404)
          throw new Error("That version is no longer available. Reload the history for the latest list.");
        if (!response.ok) throw new Error("Couldn’t load the version history. Try again.");
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (entry) {
          if (body.tournament.id !== page.tournament.id)
            throw new Error("The tournament at this address has changed. Reload the editor.");
          const details = inputOf(body.tournament);
          // Slugs and the verification decision are outside of an organizer edit.
          details.slug = slug;
          details.verifiedOrganizer = page.tournament.verifiedOrganizer;
          if (details.verifiedOrganizer) {
            details.organizerSlug = draft.organizerSlug;
            details.organizers = draft.organizers;
          }
          setVersion(details);
        } else setEntries(body.versions);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setAuth(null);
        setEntry(undefined);
        setEntries(undefined);
        setVersion(undefined);
        setError(e instanceof Error ? e.message : "Couldn’t load history.");
      });
    return () => controller.abort();
  }, [
    slug,
    entry,
    entries,
    auth,
    page.tournament.id,
    page.tournament.verifiedOrganizer,
    draft.organizers,
    draft.organizerSlug,
  ]);

  const fields = version ? (Object.keys(diff(draft, version)) as Field[]) : [];
  if (!auth)
    return (
      <ReviewAccess
        history
        page={page}
        error={error}
        submit={(next) => {
          setError("");
          setAuth(next);
        }}
      />
    );
  if (!entries || (entry && !version)) return <p role="status">Loading tournament history…</p>;
  if (entry && version)
    return (
      <>
        <button
          className="st-link self-start"
          onClick={() => {
            setEntry(undefined);
            setVersion(undefined);
          }}
        >
          ← All versions
        </button>
        <div>
          <h3>{stamp(entry.savedAt)}</h3>
          <p className="st-hint mt-1">
            Review the differences from your current draft. Loading this version stays on this device until you
            publish.
          </p>
        </div>
        {fields.length ? (
          fields.map((field) => (
            <details className="st-disclosure" key={field} open={fields.length === 1 || undefined}>
              <summary>{labelFor(field)}</summary>
              <div className="min-w-0">
                <Summary recovering base={draft} draft={version} field={field} />
              </div>
            </details>
          ))
        ) : (
          <p className="st-empty">Your draft already matches this version.</p>
        )}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface py-3">
          <button className="st-link" onClick={close}>
            Cancel
          </button>
          <button
            className="st-button st-primary"
            disabled={!fields.length}
            onClick={() => {
              editor.replace(version);
              editor.setMessage(
                "Loaded the version from " +
                  stamp(entry.savedAt) +
                  " into your draft. You can undo this before publishing.",
              );
              close();
            }}
          >
            <Undo2 size={16} />
            Load into draft
          </button>
        </div>
      </>
    );
  return (
    <>
      <div>
        <p className="flex items-center gap-2 font-medium">
          <History size={17} className="text-amber" />
          Current publication
        </p>
        <p className="st-hint mt-1">{stamp(page.tournament.updatedAt)}</p>
      </div>
      <p className="st-hint">
        Compare your draft with up to 20 previous versions. Earlier changes without a saved copy are still
        listed in the public audit log.
      </p>
      {!entries.length && (
        <p className="st-empty">Your next published change will save a copy of the current tournament.</p>
      )}
      <div>
        {entries.map((row) => (
          <button
            key={row.id}
            className="flex min-h-14 w-full items-center gap-3 border-t border-line py-3 text-left hover:text-amber"
            onClick={() => setEntry(row)}
          >
            <span className="grid min-w-0 flex-1 gap-1 text-sm [overflow-wrap:anywhere]">
              <span>{stamp(row.savedAt)}</span>
              <span className="text-xs text-pewter">
                Before {row.actor} edited this page on {stamp(row.changedAt)}
              </span>
              <span className="text-sm text-mist">{row.summary}</span>
            </span>
            <ChevronRight className="shrink-0" size={16} />
          </button>
        ))}
      </div>
    </>
  );
}
