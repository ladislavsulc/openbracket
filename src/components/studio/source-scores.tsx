"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, ListChecks } from "lucide-react";
import { compareSheet, importSheet } from "@/lib/studio/score-import";
import { linkedEventId } from "@/lib/aoe2/calendar";
import { archiveEvent } from "@/lib/aoe2/identity";
import { useResults } from "../aoe2/use-results";
import type { ScoreSheet } from "@/lib/aoe2/series";
import type { TournamentInput } from "@/lib/types";
import { Modal, type EditorProps } from "./fields";

export function SourceScores({ data: t, change }: { data: TournamentInput; change: EditorProps["change"] }) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState<{ count: number; result: TournamentInput["bracket"] }>();
  const id = linkedEventId(t);
  const eligible = !!id && t.game === "aoe2" && (t.teamSize ?? 1) === 1;
  useEffect(() => {
    const url = new URL(location.href);
    if (!eligible || url.searchParams.get("tool") !== "source") return;
    setOpen(true);
    url.searchParams.delete("tool");
    window.history.replaceState(window.history.state, "", url);
  }, [eligible]);
  const { results, unavailable, retry } = useResults(open && eligible, id);
  const sheet = results?.events.find((row) => row.id === id);
  if (!eligible) return null;
  return (
    <section className="st-block st-stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2">
          <ListChecks className="text-amber" size={18} /> Tournament Elo
        </h3>
        <a className="st-link" href={archiveEvent(id)} target="_blank" rel="noreferrer">
          Source #{id}
          <ArrowUpRight size={14} />
        </a>
      </div>
      <p className="st-hint">
        {t.status === "completed" && t.bracket.length === 1 && t.bracket[0].matches.length === 1
          ? "If the recorded final matches, you can review missing rounds and keep the original final intact."
          : t.bracket.length
            ? "Check empty pairings against reported results. Existing scores, live matches and linked rounds stay untouched."
            : "Start with recorded rounds if the source gives a format and a winner. Check each series before publishing."}
      </p>
      <div className="flex flex-wrap items-center gap-2.5">
        <button className="st-button st-small" onClick={() => setOpen(true)}>
          Review source scores
        </button>
        {applied && applied.result === t.bracket && (
          <p role="status" className="text-sm text-emerald">
            Applied {applied.count} {applied.count === 1 ? "score" : "scores"} to this draft.
          </p>
        )}
      </div>
      {open && (
        <Modal title="Review source scores" onClose={() => setOpen(false)}>
          {sheet ? (
            <Comparison
              key={sheet.checked}
              data={t}
              sheet={sheet}
              onClose={() => setOpen(false)}
              apply={(selected) => {
                const bracket = importSheet(t, sheet, selected);
                change({ bracket });
                setApplied({ count: selected.size, result: bracket });
                setOpen(false);
              }}
            />
          ) : unavailable ? (
            <div role="alert">
              Couldn’t load the score sheet.{" "}
              <button className="st-link" onClick={retry}>
                Retry
              </button>
            </div>
          ) : (
            <p role="status">
              {results
                ? "There’s no score sheet for this event in the current snapshot."
                : "Looking up the score sheet…"}
            </p>
          )}
        </Modal>
      )}
    </section>
  );
}

function Comparison({
  data,
  sheet,
  apply,
  onClose,
}: {
  data: TournamentInput;
  sheet: ScoreSheet;
  apply: (ids: Set<number>) => void;
  onClose: () => void;
}) {
  const { empty, retainFinal, candidates, agreed, notices } = useMemo(
    () => compareSheet(data, sheet),
    [data, sheet],
  );
  const [selected, setSelected] = useState(new Set<number>());
  const [error, setError] = useState("");
  const reasons = new Map<string, number>();
  for (const { reason } of notices) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  return (
    <>
      <p className="st-hint">
        AoE Tournament Elo #{sheet.id} · Checked {sheet.checked.slice(0, 10)} · {sheet.rows.length} series
      </p>
      <div className="grid grid-cols-3 gap-3 text-sm text-pewter">
        {[
          [candidates.length, "Available"],
          [agreed, "Match"],
          [notices.length, "Skipped"],
        ].map(([value, label]) => (
          <div key={label} className="rounded-lg border border-line p-3">
            <span className="block font-mono text-lg text-chalk">{value}</span>
            {label}
          </div>
        ))}
      </div>
      {notices.length > 0 && (
        <details className="st-disclosure">
          <summary>Why were some scores skipped?</summary>
          <div className="st-stack">
            {Array.from(reasons, ([label, count]) => (
              <p key={label} className="text-sm">
                {label} · {count}
              </p>
            ))}
            <a className="st-link self-start" href={archiveEvent(sheet.id)} target="_blank" rel="noreferrer">
              Inspect the full score sheet <ArrowUpRight size={14} />
            </a>
          </div>
        </details>
      )}
      {candidates.length > 0 ? (
        <>
          <p className="st-hint">
            {retainFinal
              ? "The dated final matches. Selected rounds will appear before it. The original final, game log, notes and scheduled time will stay unchanged."
              : empty
                ? "Imported matches are grouped by reported stage. No progression, seed or start time is inferred. Confirm the tournament format and field separately."
                : "Only one-to-one matches with compatible scores can be selected. Pairings are matched by archive identity. Check both opponents and their round."}
          </p>
          <label className="inline-flex min-h-9 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-amber"
              checked={selected.size === candidates.length}
              onChange={(e) =>
                setSelected(e.target.checked ? new Set(candidates.map((c) => c.key)) : new Set())
              }
            />
            Select all {candidates.length} available
          </label>
          <div className="grid">
            {candidates.map(({ key, match: m, title, row }) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-3 border-t border-line py-3 hover:bg-white/5"
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-amber"
                  checked={selected.has(key)}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(key);
                    else next.delete(key);
                    setSelected(next);
                  }}
                />
                <span className="grid min-w-0 flex-1 gap-1 text-sm [overflow-wrap:anywhere]">
                  <span className="text-xs text-pewter">
                    {[title, row[0], "Bo" + m.bestOf, m.ruling?.type].filter(Boolean).join(" · ")}
                  </span>
                  <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                    <span className={"text-right " + (m.entrantA.winner ? "font-medium text-amber" : "")}>
                      {m.entrantA.label}
                    </span>
                    <span className="font-mono">
                      {m.entrantA.score ?? "–"} – {m.entrantB.score ?? "–"}
                    </span>
                    <span className={m.entrantB.winner ? "font-medium text-amber" : ""}>
                      {m.entrantB.label}
                    </span>
                  </span>
                </span>
              </label>
            ))}
          </div>
        </>
      ) : (
        <p className="st-hint">
          There are no unambiguous scores to add. You can enter individual results in the bracket.
        </p>
      )}
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface py-3">
        {error && (
          <p role="alert" className="st-error w-full">
            {error}
          </p>
        )}
        <button className="st-link" onClick={onClose}>
          Cancel
        </button>
        <button
          className="st-button st-primary"
          disabled={!selected.size}
          onClick={() => {
            try {
              apply(selected);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Check size={16} /> Apply {selected.size} {selected.size === 1 ? "score" : "scores"}
        </button>
      </div>
    </>
  );
}
