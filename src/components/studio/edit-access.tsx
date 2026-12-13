"use client";

import { useState } from "react";
import { CheckCircle, KeyRound, ShieldCheck } from "lucide-react";
import { editAccessApi, newEditKeyHeader } from "@/lib/studio/policy";
import { same } from "@/lib/studio/changes";
import { inputOf } from "@/lib/studio/draft";
import { forgetKey, published, rememberKey, secureKey, storedKey, type Page } from "@/lib/studio/storage";
import { reviewHeaders, type Credential } from "./review-access";
import { KeyActions } from "./review";
import { Modal, Text, Toggle } from "./fields";

interface CurrentAccess {
  stamp: string;
  access: Page["access"];
  scorekeepers: number;
}

async function checkAccess(url: string, auth: Credential): Promise<CurrentAccess> {
  const response = await fetch(url, {
    headers: reviewHeaders(auth),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw Error(
      response.status === 403
        ? "That key can’t manage this event. Check you have the latest key."
        : "Couldn’t confirm access. Try again.",
    );
  return response.json();
}

export function EditAccess({
  page,
  close,
  changed,
  receive,
}: {
  page: Page;
  close: () => void;
  changed: (stamp?: string) => void;
  receive: (updated: Page) => void;
}) {
  const { slug, name, updatedAt } = page.tournament;
  const url = editAccessApi(slug);
  const [saved, setSaved] = useState(() => storedKey(slug));
  const [reviewer, setReviewer] = useState(page.access !== "private");
  const [key, setKey] = useState("");
  const [current, verified] = useState<CurrentAccess>();
  const [replacement, prepare] = useState("");
  const [remember, setRemember] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [done, finish] = useState(false);
  const [error, warn] = useState("");
  const [busy, work] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const auth = { key: reviewer ? key.trim() : key.trim() || saved, reviewer };

  function forget() {
    if (!window.confirm("Remove the saved edit key from this browser? Keep a backup. The key will still work."))
      return;
    if (!forgetKey(slug, saved)) {
      warn("The local key changed. Reopen this dialog to check it.");
      return;
    }
    changed();
    setSaved("");
    setKey("");
    verified(undefined);
    warn("");
  }

  async function check() {
    if (busy || !auth.key) return;
    work(true);
    warn("");
    try {
      const result = await checkAccess(url, auth);
      if (result.stamp !== updatedAt || result.access !== page.access) {
        warn("This event changed after you opened it. Reload Studio and review the current page.");
        return;
      }
      verified(result);
      setRemember(!reviewer && saved === auth.key);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Couldn’t confirm access. Try again.");
    } finally {
      work(false);
    }
  }

  function acknowledge(stamp: string) {
    if (remember) {
      if (!rememberKey(slug, replacement)) warn("Storage is unavailable here. Keep the downloaded copy.");
    } else if (saved && !forgetKey(slug, saved))
      warn("Check the saved key in this browser before editing again.");
    changed(stamp);
    finish(true);
    setKey("");
    setSaved("");
    setUncertain(false);
  }

  async function rotate() {
    if (busy || !replacement || !confirmed || !current) return;
    work(true);
    warn("");
    try {
      const response = await fetch(url, {
        method: "PATCH",
        cache: "no-store",
        signal: AbortSignal.timeout(14000),
        headers: {
          ...reviewHeaders(auth),
          "Content-Type": "application/json",
          [newEditKeyHeader]: replacement,
        },
        body: JSON.stringify({ stamp: current.stamp, revokeScorekeepers: true }),
      });
      if (response.status >= 500) throw Error();
      const result = await response.json();
      if (!response.ok) {
        warn(result.message || "Couldn’t replace the key. Check your access.");
        return;
      }
      acknowledge(result.stamp);
    } catch {
      // A server can commit a change before a mobile connection drops.
      // Only a successful authenticated check proves the candidate is live.
      setUncertain(true);
      await verifyReplacement();
    } finally {
      work(false);
    }
  }

  async function verifyReplacement() {
    work(true);
    warn("");
    try {
      const result = await checkAccess(url, { key: replacement, reviewer: false });
      if (result.stamp === updatedAt) throw Error();
      // Another edit could already have landed. Read the current page
      // before continuing rather than rebasing a draft onto unseen data.
      const latest = await published(slug);
      if (
        latest.tournament.id !== page.tournament.id ||
        latest.access !== "private" ||
        latest.tournament.updatedAt !== result.stamp
      )
        throw Error();
      if (same(inputOf(latest.tournament), inputOf(page.tournament))) acknowledge(result.stamp);
      else {
        if (remember && !rememberKey(slug, replacement))
          warn("Keep your downloaded copy. Local storage is unavailable.");
        if (!remember && saved) forgetKey(slug, saved);
        setSaved("");
        setKey("");
        setUncertain(false);
        finish(true);
        changed();
        receive(latest);
      }
    } catch {
      warn(
        "The connection was interrupted. Keep both keys until the new one can be verified. You can also try them in My tournaments.",
      );
    } finally {
      work(false);
    }
  }

  return (
    <Modal
      title="Edit access"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{name}</h3>
      {done ? (
        <>
          <p className="flex items-start gap-2 text-sm leading-6 text-emerald" role="status">
            <CheckCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
            The new key is active. Previous edit and scorekeeper keys have stopped working.
          </p>
          <KeyActions value={replacement} slug={slug} />
          <p className="st-hint">
            {remember && !error ? "Saved on this device." : "Use your private backup for future edits."} Give
            trusted co-organizers the new key separately from the page link.
          </p>
          <button className="st-button st-primary self-start" onClick={close}>
            Done
          </button>
        </>
      ) : !current ? (
        <>
          {saved && (
            <>
              <KeyActions value={saved} slug={slug} />
              <button type="button" className="st-link self-start" disabled={busy} onClick={forget}>
                Forget key on this device
              </button>
            </>
          )}
          <form
            className="st-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <div>
              <h3 className="mb-1 text-sm font-semibold">
                {page.access === "private" ? "Replace the edit key" : "Assign an owner"}
              </h3>
              <p className="st-hint">
                {page.access === "private"
                  ? "Replace the key to remove a former co-organizer or secure a lost copy. If you have lost every copy, ask a site reviewer to confirm ownership."
                  : "Only a site reviewer can assign this page. Confirm the organizer’s identity and authority before preparing a private key."}
              </p>
            </div>
            {page.access === "private" && (
              <Toggle
                label="Use a reviewer key"
                disabled={busy}
                checked={reviewer}
                onChange={(v) => {
                  setReviewer(v);
                  setKey("");
                  warn("");
                }}
              />
            )}
            {(reviewer || !saved) && (
              <Text
                label={reviewer ? "Reviewer key" : "Current edit key"}
                type="password"
                autoComplete="off"
                disabled={busy}
                value={key}
                maxLength={512}
                onChange={setKey}
                hint={reviewer ? "The reviewer key stays in this dialog." : undefined}
              />
            )}
            <button className="st-button self-start" type="submit" disabled={busy || !auth.key}>
              <ShieldCheck size={16} />
              Check access
            </button>
          </form>
        </>
      ) : (
        <>
          <div className="st-warning">
            <p>
              Activating a new key revokes the old edit key and all scorekeeper keys. There{" "}
              {current.scorekeepers === 1
                ? "is 1 active scorekeeper key"
                : "are " + current.scorekeepers + " active scorekeeper keys"}
              .
            </p>
            <p className="mt-2">
              The new owner can manage registrations, read prior versions and publish edits. Event details stay
              unchanged.
            </p>
          </div>
          {replacement ? (
            <>
              <KeyActions value={replacement} label="New edit key" slug={slug} />
              <Toggle
                label="Remember the new key on this device"
                disabled={busy}
                checked={remember}
                onChange={setRemember}
              />
              <label className="flex items-start gap-3 text-sm leading-6">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-amber"
                  checked={confirmed}
                  disabled={busy || uncertain}
                  onChange={(e) => confirm(e.target.checked)}
                />
                I saved the new key and understand that previous keys will stop working.
              </label>
              {uncertain ? (
                <button className="st-button st-primary self-start" disabled={busy} onClick={verifyReplacement}>
                  Verify new key
                </button>
              ) : (
                <button
                  className="st-button st-primary self-start"
                  disabled={busy || !confirmed}
                  onClick={rotate}
                >
                  Activate new key
                </button>
              )}
            </>
          ) : (
            <button className="st-button self-start" disabled={busy} onClick={() => prepare(secureKey())}>
              <KeyRound size={16} />
              Prepare new key
            </button>
          )}
        </>
      )}
      {busy && (
        <p className="st-hint" role="status">
          Checking access…
        </p>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
