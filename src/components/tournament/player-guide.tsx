"use client";

import { Copy, Download, ListChecks, Swords } from "lucide-react";
import { useState } from "react";
import { brief, eventBoard, guideSteps, hasPicks, lobbyRows } from "@/lib/aoe2/match-rules";
import { download } from "@/lib/download";
import type { TournamentRecord } from "@/lib/types";

export function PlayerGuide({ t, preview }: { t: TournamentRecord; preview?: boolean }) {
  const [notice, report] = useState("");
  const [manual, setManual] = useState("");
  const rules = t.matchRules;
  if (!rules) return null;
  const steps = guideSteps(rules, t.teamSize);
  const text = () =>
    brief(t, preview ? undefined : new URL("/tournaments/" + t.slug + "#maps-rules", location.origin).href);
  const picks = hasPicks(rules);
  return (
    <section aria-label="Player guide" className="discovery space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-bold">Player guide</h3>
        <div className="flex flex-wrap gap-2 text-sm">
          <button
            type="button"
            className="control"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text());
                setManual("");
                report("Player guide copied.");
              } catch {
                setManual(text());
                report("Select and copy the instructions below.");
              }
            }}
          >
            <Copy size={15} aria-hidden />
            Copy guide
          </button>
          <button
            type="button"
            className="control"
            onClick={() => download((t.slug || "event") + "-guide.txt", text(), "text/plain;charset=utf-8")}
          >
            <Download size={15} aria-hidden />
            Save text
          </button>
        </div>
      </div>
      {notice && (
        <p role="status" className="text-sm text-pewter">
          {notice}
        </p>
      )}
      {manual && (
        <textarea
          className="w-full rounded-md border border-line bg-elevated p-3 text-sm"
          rows={6}
          aria-label="Player guide text"
          value={manual}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <dl className="grid grid-cols-2 gap-4 rounded-lg border border-line bg-elevated p-4 sm:grid-cols-3 lg:grid-cols-4">
        {[...lobbyRows(rules, t.teamSize), ...(t.gameVersion ? [["Game build", t.gameVersion]] : [])].map(
          ([key, v]) => (
            <div key={key} className="min-w-0">
              <dt className="text-xs text-pewter">{key}</dt>
              <dd className="mt-1 text-[15px] font-semibold [overflow-wrap:anywhere]">{v}</dd>
            </div>
          ),
        )}
      </dl>
      {!!steps.length && (
        <div>
          <h4 className="flex items-center gap-2 font-semibold">
            <ListChecks size={17} aria-hidden />
            Maps & civilizations
          </h4>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6 text-pewter">
            {steps.map((step) => (
              <li key={step} className="[overflow-wrap:anywhere]">
                {step}
              </li>
            ))}
          </ul>
        </div>
      )}
      {picks && !preview && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-5">
          <a className="control primary" href={eventBoard(t.slug)}>
            <Swords size={16} aria-hidden />
            Open draft board
          </a>
          <p className="min-w-0 flex-[1_1_260px] text-sm leading-6 text-pewter">
            {t.bracket.length ? (
              <>
                For a specific pairing, open the board from{" "}
                <a className="text-amber underline" href="#results">
                  Matches
                </a>
                .
              </>
            ) : (
              "Use the default series length until the draw is posted."
            )}{" "}
            Share picks by link.
          </p>
        </div>
      )}
    </section>
  );
}
