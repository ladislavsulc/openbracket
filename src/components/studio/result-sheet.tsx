"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Download, FileUp, TriangleAlert } from "lucide-react";
import { download } from "@/lib/download";
import { emptyResults, previewResults, sheetBytes, type SheetPreview } from "@/lib/studio/result-sheet";
import type { BracketRound, TournamentInput } from "@/lib/types";
import { Modal } from "./fields";

type Props = {
  data: TournamentInput;
  close: () => void;
  apply: (rounds: BracketRound[], count: number) => void;
};

export default function ResultSheet({ data, close, apply }: Props) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [limit, more] = useState(24);
  const [preview, setPreview] = useState<{ data: TournamentInput; review: SheetPreview }>();
  const template = useMemo(() => emptyResults(data.bracket), [data.bracket]);
  const input = useRef<HTMLTextAreaElement>(null);
  const summary = useRef<HTMLHeadingElement>(null);
  const matches = preview?.data === data ? preview.review : null;
  function edit(value: string) {
    setText(value);
    setPreview(undefined);
    setError("");
    more(24);
  }
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > sheetBytes) {
      setError("Use a CSV or TSV file smaller than 512 KB.");
      return;
    }
    setBusy(true);
    try {
      edit(await file.text());
    } catch {
      setError("Couldn’t read this file. You can paste the rows below.");
    } finally {
      setBusy(false);
    }
  }
  function review() {
    const next = previewResults(data, text);
    if (next.error) {
      setError(next.error);
      input.current?.focus();
      return;
    }
    setError("");
    setPreview({ data, review: next });
    requestAnimationFrame(() => summary.current?.focus());
  }
  return (
    <Modal title="Score sheet" onClose={close}>
      {!matches ? (
        <>
          <div className="st-block st-stack">
            <h3>
              {template.count} {template.count === 1 ? "match is" : "matches are"} ready for scores
            </h3>
            <p className="st-hint">
              Fill in the blank scores, then paste or upload the sheet. Use one row per completed series. Live
              matches and existing results stay as they are.
            </p>
            <button
              type="button"
              className="st-button self-start"
              disabled={!template.count}
              onClick={() =>
                download((data.slug || "tournament") + "-scores.csv", template.text, "text/csv;charset=utf-8")
              }
            >
              <Download size={15} aria-hidden />
              Download blank CSV
            </button>
          </div>
          {preview && (
            <p role="status" className="st-warning">
              The draw changed. Check the rows again before applying.
            </p>
          )}
          <label className="st-field">
            <span className="st-label">Results from your spreadsheet</span>
            <textarea
              value={text}
              ref={input}
              className="st-input font-mono"
              rows={5}
              disabled={busy}
              onChange={(e) => edit(e.target.value)}
              aria-invalid={!!error}
              aria-describedby="st-sheet-help"
              placeholder={"Hazel,2,1,Shade\nSage,2,0,Fern"}
              spellCheck={false}
            />
          </label>
          <p className="st-hint" id="st-sheet-help">
            Paste four columns in this order — player or team, score, score, opponent. Tabs and commas work. For
            a rematch, use the downloaded sheet with match IDs.
          </p>
          {error && (
            <p role="alert" className="st-error">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label className="st-button focus-within:ring-2 focus-within:ring-amber">
              <FileUp size={15} aria-hidden />
              Open CSV or TSV
              <input
                type="file"
                accept=".csv,.tsv,text/csv,text/tab-separated-values"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  void upload(e.currentTarget.files?.[0]);
                  e.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              disabled={busy || !text.trim()}
              className="st-button st-primary"
              onClick={review}
            >
              Check results
            </button>
          </div>
        </>
      ) : (
        <>
          <section>
            <h3 ref={summary} tabIndex={-1}>
              {matches.count} ready · {matches.entries.length - matches.count} skipped
              {matches.blank ? " · " + matches.blank + " blank" : ""}
            </h3>
            <p className="st-hint mt-1">
              Review the scores in draw order within each match. Winners advance in your draft. Use a fresh
              sheet for the next round.
            </p>
          </section>
          <ul className="divide-y divide-line border-y border-line">
            {matches.entries.slice(0, limit).map((entry) => (
              <li key={entry.line} className="flex items-start gap-3 py-3">
                {entry.reason ? (
                  <TriangleAlert className="mt-1 shrink-0 text-amber" size={16} aria-label="Skipped" />
                ) : (
                  <Check className="mt-1 shrink-0 text-emerald" size={16} aria-label="Ready" />
                )}
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold tabular-nums">{entry.description}</p>
                  <p className="st-hint">
                    {["Row " + entry.line, entry.round, entry.id].filter(Boolean).join(" · ")}
                  </p>
                  {entry.reason && <p className="mt-1 text-[13px] text-amber">Skipped · {entry.reason}</p>}
                </div>
              </li>
            ))}
          </ul>
          {matches.entries.length > limit && (
            <button className="st-link self-start" onClick={() => more(limit + 48)}>
              Show more rows
            </button>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="st-button"
              onClick={() => {
                edit(text);
                requestAnimationFrame(() => input.current?.focus());
              }}
            >
              Edit rows
            </button>
            <button
              type="button"
              className="st-button st-primary"
              disabled={!matches.count}
              onClick={() => apply(matches.bracket, matches.count)}
            >
              Apply {matches.count} {matches.count === 1 ? "result" : "results"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
