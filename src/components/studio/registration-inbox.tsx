"use client";

import { Check, ChevronLeft, ChevronRight, RefreshCw, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { boardLink } from "@/lib/aoe2/ladder";
import { isTeam } from "@/lib/lineups";
import { registrationConflict, signupPath, type EntryList } from "@/lib/registration";
import { published } from "@/lib/studio/storage";
import { utcMatchDate } from "@/lib/utc";
import { reviewHeaders, ReviewAccess, useReviewAccess } from "./review-access";
import type { Editor } from "./use-draft";

export function RegistrationInbox({ editor, go }: { editor: Editor; go: (step: 1 | 2) => void }) {
  const page = editor.page!;
  const t = page.tournament;
  const [auth, setAuth] = useReviewAccess(page);
  const [queue, setQueue] = useState<EntryList>();
  const [selected, select] = useState<string[]>([]);
  const [offset, setOffset] = useState(0);
  const [busy, working] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, confirm] = useState<"accepted" | "declined" | null>(null);
  const [attempt, retry] = useState(0);
  const endpoint = signupPath(t.slug);
  const current = queue?.items.filter((row) => selected.includes(row.id)) ?? [];
  const room = t.participantCount - t.participants.length;
  const issue = selected.length
    ? registrationConflict(
        t,
        current.map((row) => row.application),
      )
    : undefined;
  const stale = queue && t.updatedAt !== queue.stamp;
  const enabled = t.registration?.mode === "openbracket";
  function refresh(start = offset) {
    retry((n) => n + 1);
    setOffset(start);
    select([]);
    confirm(null);
    setQueue(undefined);
    setError("");
  }
  useEffect(() => {
    if (!auth) return;
    const controller = new AbortController();
    fetch(endpoint + "?offset=" + offset, {
      headers: reviewHeaders(auth),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (res.status === 403) setAuth(null);
        if (!res.ok) throw Error(data.message);
        if (!data.items.length && offset) setOffset(0);
        else setQueue(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || "Couldn’t load registrations.");
      });
    return () => controller.abort();
  }, [endpoint, offset, auth, attempt, setAuth]);

  async function reload() {
    working(true);
    setError("");
    try {
      editor.receive(await published(t.slug));
      refresh();
    } catch {
      setError("Couldn’t refresh the tournament. Reopen Studio to check the roster.");
    } finally {
      working(false);
    }
  }
  async function decide() {
    if (!auth || !queue || !action || !selected.length || busy || stale) return;
    working(true);
    setError("");
    setNotice("");
    try {
      const result = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...reviewHeaders(auth) },
        body: JSON.stringify({
          ids: selected,
          status: action,
          stamp: queue.stamp,
          ...(action === "accepted" && { publish: true }),
        }),
      });
      const response = await result.json();
      if (!result.ok) throw Error(response.message || "Review failed. Refresh to check the queue.");
      const count = selected.length;
      setNotice(
        action === "accepted"
          ? count + (count === 1 ? " entry added" : " entries added") + " to the published roster."
          : count + (count === 1 ? " entry declined." : " entries declined."),
      );
      select([]);
      confirm(null);
      if (action === "accepted") await reload();
      else refresh();
    } catch (e) {
      setError((e as Error).message);
      confirm(null);
    } finally {
      working(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words">{t.name}</h3>
        <button className="st-link" onClick={() => go(1)}>
          Registration settings
        </button>
      </div>
      {!enabled && (
        <p className="st-hint">
          OpenBracket sign-ups are off. Choose “Apply on OpenBracket” in Format &amp; prizes to accept entries.
        </p>
      )}
      {enabled && t.registration && (
        <p className="st-hint">
          {Math.max(room, 0)} {isTeam(t) ? "team" : "player"} slots available · Deadline{" "}
          {utcMatchDate(new Date(t.registration.deadline))}
          {" · "}
          <a className="st-link" href={"/tournaments/" + t.slug + "#register"} target="_blank" rel="noreferrer">
            Entry page ↗
          </a>
        </p>
      )}
      {!auth ? (
        <ReviewAccess
          page={page}
          submit={(credential) => {
            setError("");
            setAuth(credential);
          }}
          error={error}
          entries
        />
      ) : (
        <>
          {notice && (
            <div role="status" className="st-notice text-sm">
              <p>{notice}</p>
              <button type="button" className="st-link mt-2" onClick={() => go(2)}>
                <Users size={15} />
                Go to roster
              </button>
            </div>
          )}
          {error && (
            <p className="st-error" role="alert">
              {error}
            </p>
          )}
          {stale && (
            <p role="alert" className="st-warning">
              Another editor updated this tournament. Refresh before making a decision.
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <h3>{queue ? queue.pending + " pending" : error ? "Pending entries" : "Loading entries…"}</h3>
            <button className="st-button" disabled={busy} onClick={reload}>
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
          {queue && !queue.items.length && <p className="st-hint">No registrations are waiting for review.</p>}
          {queue && !!queue.items.length && (
            <>
              <p className="st-hint">
                Check public handles and DE profile IDs before approving. Players enter these themselves. Choose
                up to 32 entries at a time.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={busy || action !== null}
                  className="st-link"
                  onClick={() =>
                    select(queue.items.slice(0, Math.max(0, Math.min(32, room))).map((item) => item.id))
                  }
                >
                  Select up to {Math.min(queue.items.length, 32, Math.max(room, 0))}
                </button>
                {selected.length > 0 && (
                  <button
                    type="button"
                    disabled={busy || action !== null}
                    className="st-link"
                    onClick={() => select([])}
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <div className="max-h-[42dvh] overflow-y-auto pe-1">
                {queue.items.map(({ id, createdAt, application: entry }) => (
                  <div key={id} className="border-b border-line py-3 first:pt-1">
                    <label className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-amber"
                        aria-label={"Select " + (entry.team || entry.players[0].name)}
                        disabled={busy || !!action || (!selected.includes(id) && selected.length >= 32)}
                        onChange={(e) =>
                          select(e.target.checked ? [...selected, id] : selected.filter((k) => k !== id))
                        }
                        checked={selected.includes(id)}
                      />
                      <strong className="min-w-0 flex-1 basis-36 break-words">
                        <bdi>{entry.team || entry.players[0].name}</bdi>
                      </strong>
                      <span className="text-xs text-pewter">{utcMatchDate(new Date(createdAt))}</span>
                    </label>
                    {entry.players.map((p, i) => (
                      <div
                        className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pl-8 text-[13px] text-pewter"
                        key={i}
                      >
                        {p.country && <CountryFlag code={p.country} />}
                        {entry.team && (
                          <bdi className="break-all">
                            {p.name}
                            {!i && " · Captain"}
                          </bdi>
                        )}
                        {p.profile && (
                          <a
                            className="min-h-6 text-amber underline underline-offset-4"
                            href={boardLink(entry.team ? "rm_team" : "rm_1v1", p.profile)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            DE #{p.profile} ↗
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {queue.pending > 50 && (
                <div className="flex justify-between gap-2">
                  <button
                    type="button"
                    className="st-button"
                    disabled={!offset || busy || !!action}
                    onClick={() => refresh(offset - 50)}
                  >
                    <ChevronLeft size={15} />
                    Previous
                  </button>
                  <button
                    type="button"
                    className="st-button"
                    disabled={offset + 50 >= queue.pending || busy || !!action}
                    onClick={() => refresh(offset + 50)}
                  >
                    Next
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
              {issue && (
                <p role="alert" className="st-warning">
                  {issue}
                </p>
              )}
              {action ? (
                <div className="st-notice st-stack text-sm">
                  <p className="break-words">
                    {action === "accepted" ? "Add to the public roster" : "Decline these entries"} ·{" "}
                    {current
                      .map((item) => item.application.team || item.application.players[0].name)
                      .join(", ")}
                  </p>
                  {action === "accepted" && (
                    <p className="st-hint">
                      This updates the published roster immediately. Current seeds, brackets and scores stay as
                      they are. Check the draw after registration closes.
                    </p>
                  )}
                  {action === "accepted" && editor.session?.touched && (
                    <p className="st-warning">
                      Your local edits are preserved. You’ll review them against the updated roster before
                      saving.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="st-button" disabled={busy} onClick={() => confirm(null)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="st-button st-primary"
                      disabled={busy || stale}
                      onClick={decide}
                    >
                      {busy ? "Saving…" : action === "accepted" ? "Publish to roster" : "Confirm decline"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="st-button"
                    disabled={busy || !selected.length || stale}
                    onClick={() => confirm("declined")}
                  >
                    <X size={15} />
                    Decline
                  </button>
                  <button
                    type="button"
                    className="st-button st-primary"
                    disabled={busy || !selected.length || stale || !enabled || !!issue}
                    onClick={() => confirm("accepted")}
                  >
                    <Check size={15} />
                    Accept selected ({selected.length})
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
