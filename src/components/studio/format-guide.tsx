"use client";

import { useState } from "react";
import { Check, GitFork, Network, LayoutGrid, Shuffle, Table2 } from "lucide-react";
import { formatEstimate, guideFormats } from "@/lib/studio/format-guide";
import { TOURNAMENT_FORMAT_LABEL } from "@/lib/rules/tier-calculator";
import { isTeam } from "@/lib/lineups";
import { NumberField, type EditorProps } from "./fields";

const icons = {
  "single-elimination": Network,
  "double-elimination": GitFork,
  "round-robin": Table2,
  "groups-playoffs": LayoutGrid,
  "swiss-playoffs": Shuffle,
};
const time = (n: number) =>
  [n >= 60 && Math.floor(n / 60) + "h", n % 60 > 0 && (n % 60) + "m"].filter(Boolean).join(" ");
const inRange = (x: number, min: number, max: number) => Number.isInteger(x) && x >= min && x <= max;

export function FormatGuide({
  data,
  change,
  close,
}: Pick<EditorProps, "data" | "change"> & { close: () => void }) {
  const minimum = Math.max(2, data.participants.length, data.topRankedCount);
  const [size, setSize] = useState(Math.max(data.participantCount, minimum));
  const [duration, setDuration] = useState(90);
  const [parallel, setParallel] = useState(2);
  const [choice, setChoice] = useState(data.format);
  const goodCount = inRange(size, minimum, 512),
    goodLength = inRange(duration, 5, 1440),
    goodSlots = inRange(parallel, 1, 64);
  const rows =
    goodCount && goodLength && goodSlots
      ? guideFormats.map((format) => ({
          format,
          estimate: formatEstimate(format, size, parallel, duration),
        }))
      : [];
  const selected = rows.find((row) => row.format === choice)?.estimate;
  const valid = selected && typeof selected !== "string";
  return (
    <>
      <p className="text-sm text-pewter">
        Compare the draw and playing time for your field. You can adjust each stage in Bracket.
      </p>
      <div className="st-guide-inputs">
        <NumberField
          label={isTeam(data) ? "Teams" : "Players"}
          min={minimum}
          max={512}
          value={size}
          onChange={setSize}
          error={!goodCount ? "Choose " + minimum + " to 512 to fit this roster." : undefined}
        />
        <NumberField
          label="Parallel series"
          min={1}
          max={64}
          value={parallel}
          onChange={setParallel}
          error={!goodSlots ? "Choose 1 to 64." : undefined}
        />
        <NumberField
          label="Minutes per series"
          min={5}
          max={1440}
          value={duration}
          onChange={setDuration}
          error={!goodLength ? "Choose 5 to 1,440." : undefined}
        />
      </div>
      {!!rows.length && (
        <fieldset className="st-guide-options">
          <legend className="sr-only">Choose a format</legend>
          {rows.map(({ format, estimate }) => {
            const Icon = icons[format];
            const unavailable = typeof estimate === "string";
            const selected = choice === format && !unavailable;
            return (
              <label key={format} className="st-guide-row">
                <input
                  type="radio"
                  name="format-plan"
                  value={format}
                  className="sr-only"
                  checked={selected}
                  disabled={unavailable}
                  onChange={() => setChoice(format)}
                />
                <Icon size={20} aria-hidden />
                <span>
                  <strong>{TOURNAMENT_FORMAT_LABEL[format]}</strong>
                  <small>{unavailable ? estimate : estimate.path}</small>
                </span>
                {!unavailable && (
                  <span className="st-guide-numbers">
                    <strong>{time(estimate.minutes)}</strong>
                    <small>
                      {estimate.matches} series · {estimate.slots} {estimate.slots === 1 ? "slot" : "slots"}
                    </small>
                  </span>
                )}
                {!unavailable && (
                  <span className="st-guide-tick">
                    {selected && <Check size={13} strokeWidth={3} aria-hidden />}
                  </span>
                )}
              </label>
            );
          })}
        </fieldset>
      )}
      <p className="st-hint">
        Each round finishes before the next starts. Times include playoffs where shown and exclude breaks.
        Automatic byes take no time. Use Schedule to assign actual times.
      </p>
      {data.bracket.length > 0 && (
        <p className="text-sm text-amber">
          Your current matches and scores will stay in place. Rebuild the draw separately to use a new format.
        </p>
      )}
      <div className="st-guide-actions">
        <span className="min-w-0 text-sm" role="status">
          {valid ? (
            <>
              <strong className="block text-chalk">{TOURNAMENT_FORMAT_LABEL[choice]}</strong>
              <span className="text-pewter">
                {size} {isTeam(data) ? "teams" : "players"} · {time(selected.minutes)}
              </span>
            </>
          ) : (
            "Choose an available format"
          )}
        </span>
        <button
          className="st-button st-primary"
          disabled={!valid}
          onClick={() => {
            change({ participantCount: size, format: choice });
            close();
          }}
        >
          Use this format
        </button>
      </div>
    </>
  );
}
