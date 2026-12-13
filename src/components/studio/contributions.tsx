"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Copy, Search, ShieldCheck } from "lucide-react";
import type { ProfileReceipt } from "@/lib/profile-contribution";

const receiptsKey = "openbracket:contributions:1";
type Saved = { id: string; subject: string; date: string };
const valid = (value: string) => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
export const tracker = "/studio/community/edits";
const linkFor = (id: string) => tracker + "#" + id;

function savedReceipts(): Saved[] {
  try {
    const list = JSON.parse(localStorage.getItem(receiptsKey) || "[]");
    return Array.isArray(list)
      ? list.filter((i) => i && valid(i.id) && typeof i.subject === "string" && typeof i.date === "string")
      : [];
  } catch {
    return [];
  }
}

export function keepReceipt(id: string, subject: string) {
  try {
    const entries = savedReceipts().filter((i) => i.id !== id);
    entries.unshift({ id, subject, date: new Date().toISOString().slice(0, 10) });
    localStorage.setItem(receiptsKey, JSON.stringify(entries.slice(0, 100)));
  } catch {
    /* The full receipt is also shown on screen. */
  }
}

export function ReceiptCard({ receipt, title }: { receipt: ProfileReceipt; title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section role="status" className="rounded-xl border border-emerald/40 bg-surface p-5 text-sm sm:p-6">
      <CheckCircle2 className="mb-3 text-emerald" size={24} aria-hidden />
      <h2 className="section-title">{title}</h2>
      <p className="my-2 leading-6 text-pewter">
        Save this receipt to check your submission. An editor checks the evidence before anything goes public.
      </p>
      <p className="my-4 flex flex-wrap items-center gap-2">
        <code className="break-all select-all">{receipt.id}</code>
        <button
          type="button"
          className="control"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(receipt.id);
              setCopied(true);
            } catch {
              const node = document.createRange();
              const code = document.querySelector("main code");
              if (code) {
                node.selectNodeContents(code);
                window.getSelection()?.removeAllRanges();
                window.getSelection()?.addRange(node);
              }
            }
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Copied" : "Copy receipt"}
        </button>
      </p>
      <a className="more-link" href={linkFor(receipt.id)}>
        Check status <ArrowRight size={14} />
      </a>
    </section>
  );
}

export function Contributions() {
  const [list, setList] = useState<Saved[]>([]);
  const [id, setId] = useState("");
  const [result, setResult] = useState<ProfileReceipt>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function check(value: string) {
    const reference = value.trim();
    setResult(undefined);
    if (!valid(reference)) {
      setError("Enter the full receipt, including hyphens.");
      return;
    }
    setBusy(true);
    setError("");
    history.replaceState(null, "", linkFor(reference));
    try {
      const response = await fetch("/api/v1/corrections?receipt=" + reference, {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 404) throw Error("No submission matches that receipt. Check the number.");
      if (!response.ok) throw Error("The inbox is unavailable. Try again shortly.");
      setResult(await response.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t load that submission.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setList(savedReceipts());
    const reference = location.hash.slice(1);
    if (valid(reference)) {
      setId(reference);
      void check(reference);
    }
  }, []);
  return (
    <div className="split">
      <div>
        <form
          className="rounded-xl border border-line bg-surface p-4 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            void check(id);
          }}
        >
          <label className="small-title" htmlFor="receipt">
            Check a receipt
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <input
              required
              id="receipt"
              autoComplete="off"
              placeholder="Paste your receipt"
              className="control flex-auto font-mono"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setError("");
                setResult(undefined);
              }}
              disabled={busy}
              maxLength={70}
            />
            <button type="submit" className="control primary" disabled={busy}>
              <Search size={16} /> {busy ? "Checking…" : "Check status"}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-4 text-sm text-red-300">
              {error}
            </p>
          )}
          {result && (
            <div role="status" className="mt-5 border-t border-line pt-4 text-sm leading-6">
              <h2 className="small-title mb-2">
                {result.status === "resolved"
                  ? result.profile || result.tournament || result.page
                    ? "Published"
                    : "Resolved"
                  : result.status === "declined"
                    ? "Declined"
                    : "Awaiting review"}
              </h2>
              {result.profile ? (
                <a href={"/players/" + result.profile} className="more-link">
                  View published profile <ArrowRight size={15} />
                </a>
              ) : result.page ? (
                <a href={result.page + "#community-notes"} className="more-link">
                  View updated page <ArrowRight size={15} />
                </a>
              ) : result.tournament ? (
                <a href={"/tournaments/" + result.tournament} className="more-link">
                  View published tournament <ArrowRight size={15} />
                </a>
              ) : (
                <p className="text-pewter">
                  {result.status === "pending"
                    ? "Your suggestion is in the editor inbox. You can close this page."
                    : result.status === "declined"
                      ? "An editor declined this change. You can submit a revised suggestion with new evidence."
                      : "An editor marked the correction as resolved."}
                </p>
              )}
            </div>
          )}
        </form>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-2">
          <h2 className="small-title">On this device</h2>
          {!!list.length && (
            <button
              className="quiet-link"
              onClick={() => {
                try {
                  localStorage.removeItem(receiptsKey);
                  setList([]);
                } catch {
                  setError("Couldn’t clear local receipts.");
                }
              }}
            >
              Clear local history
            </button>
          )}
        </div>
        <p className="my-3 text-sm leading-6 text-pewter">
          {list.length
            ? "Only the last 100 receipts are saved in this browser. Clearing this list keeps your submissions in review."
            : "Receipts appear here after you suggest a correction, profile or tournament edit from this browser."}
        </p>
        {list.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={busy}
            className="row-link flex w-full items-center gap-4 py-4 text-left text-sm"
            onClick={() => {
              setId(item.id);
              void check(item.id);
              document.getElementById("receipt")?.scrollIntoView({ block: "center" });
            }}
          >
            <span className="min-w-0 flex-1">
              <span className="row-title">{item.subject}</span>
              <span className="mt-1 block font-mono text-xs text-pewter">
                {item.id.slice(0, 8)} · {item.date}
              </span>
            </span>
            <ArrowRight size={16} className="text-amber" aria-hidden />
          </button>
        ))}
      </div>
      <aside className="space-y-5">
        <h2 className="section-title">Contribute to AoE2</h2>
        {[
          ["/studio/players/new", "Write a player profile", "Add a competitor or improve a biography."],
          [
            "/games/aoe2/coverage#suggest",
            "Report a correction",
            "Flag an incorrect result, missing event or outdated page.",
          ],
          ["/studio", "Run a tournament", "Start a bracket, set dates and keep scores up to date."],
        ].map(([href, name, description]) => (
          <a key={href} href={href} className="row-link block py-2 text-sm">
            <span className="row-title">{name} →</span>
            <span className="mt-1 block leading-5 text-pewter">{description}</span>
          </a>
        ))}
        <a className="quiet-link" href="/studio/review">
          <ShieldCheck size={15} /> Editor inbox
        </a>
      </aside>
    </div>
  );
}
