"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CalendarPlus, ClipboardList, Clock, Upload } from "lucide-react";
import { hasBroadcast, matchBroadcasts } from "@/lib/broadcast";
import {
  addBlocks,
  assignable,
  moveBroadcasts,
  pastedSchedule,
  planBroadcasts,
  type Settings,
} from "@/lib/studio/broadcast-planner";
import { clockValue } from "@/lib/studio/schedule";
import { Area, Choice, Modal, NumberField, TimeField, Toggle, type EditorProps } from "./fields";

type Mode = "schedule" | "paste" | "move";
type Props = Pick<EditorProps, "data" | "change">;
const title = { schedule: "Schedule matches", paste: "Paste a schedule", move: "Move broadcasts" };
const label = (s: string, local: boolean) => clockValue(s, local).replace("T", " ");

function Plan({
  data: d,
  change,
  mode,
  done,
  initialLocal,
}: Props & { mode: Mode; done: (message: string) => void; initialLocal: boolean }) {
  const [settings, set] = useState<Settings>(() => {
    const first = d.startDate ? d.startDate + "T15:00:00Z" : "";
    const earliest =
      mode === "move"
        ? [...matchBroadcasts(d), ...d.schedule]
            .map((s) => s.startsAt)
            .filter(Boolean)
            .sort()[0]
        : "";
    return {
      first: earliest || first,
      minutes: 90,
      pause: 15,
      daily: 4,
      parallel: 1,
      channels: "",
      local: initialLocal,
      round: "",
    };
  });
  const [zone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Device time");
  const [text, paste] = useState("");
  const [readError, error] = useState("");
  const [delta, shift] = useState(15);
  const [blocks, include] = useState(!matchBroadcasts(d).length);
  const [limit, more] = useState(8);
  const { first, minutes, pause, daily, parallel, channels, local, round } = settings;
  const preview = useMemo(() => {
    if (mode === "paste") return pastedSchedule(d, text, local);
    if (mode === "move") return moveBroadcasts(d, first, delta, blocks, round);
    return planBroadcasts(d, settings);
  }, [d, mode, settings, first, delta, blocks, round, text, local]);
  const { warnings, problems, rows } = preview;
  const details = d.bracket.flatMap((r, i) => {
    const count = r.matches.filter((m) =>
      mode === "schedule" ? assignable(m) : m.broadcastMinutes && m.status === "pending",
    ).length;
    return count ? [[String(i), r.title + " (" + count + ")"] as [string, string]] : [];
  });
  const setField = (field: Partial<Settings>) => set((prev) => ({ ...prev, ...field }));
  const dates = rows.map((s) => s.startsAt.slice(0, 10));
  const ok = rows.length > 0 && !problems.length && !readError;
  const name = mode === "schedule" ? "Schedule" : mode === "move" ? "Move" : "Add";
  const count =
    rows.length +
    (mode === "schedule"
      ? rows.length === 1
        ? " match"
        : " matches"
      : rows.length === 1
        ? " broadcast"
        : " broadcasts");
  const example =
    "Title,Start,End,Stage,Best of,Channel\nOpening show," +
    (d.startDate || "2027-01-08") +
    " 14:30,15:00,,,riverclub";
  function apply() {
    if (!ok) return;
    if (mode === "paste") change({ schedule: addBlocks(d, rows) });
    else change(preview.changes);
    done(
      count +
        " " +
        (mode === "move" ? "moved" : mode === "paste" ? "added" : "scheduled") +
        ". You can undo this before publishing.",
    );
  }
  return (
    <Modal title={title[mode]} onClose={() => done("")}>
      <p className="st-hint">
        {mode === "schedule"
          ? "Assign times to pending matches in draw order. Existing times, completed matches and byes stay untouched. Each new round starts in a separate time slot."
          : mode === "move"
            ? "Shift pending broadcasts starting at or after the cutoff. Completed and live matches keep their times."
            : "Paste rows from a spreadsheet, or load a CSV. New blocks go after your existing schedule. Duplicate entries are skipped."}
      </p>
      <div role="group" aria-label="Planner time zone" className="st-segments max-w-full flex-wrap self-start">
        <button type="button" aria-pressed={!local} onClick={() => setField({ local: false })}>
          UTC
        </button>
        <button type="button" aria-pressed={local} onClick={() => setField({ local: true })}>
          {zone.replaceAll("_", " ")}
        </button>
      </div>
      {mode === "paste" ? (
        <>
          <Area
            label="Schedule rows"
            value={text}
            error={readError}
            onChange={(v) => {
              error("");
              paste(v);
            }}
            max={120000}
            placeholder={example}
            rows={5}
            hint="Use Title, Start, End, Stage, Best of, Channel. Title and Start are required. Dates use YYYY-MM-DD HH:MM. A Z or explicit offset overrides this time zone."
          />
          <div className="flex flex-wrap gap-3">
            <label className="st-button">
              <Upload size={15} aria-hidden />
              Choose CSV
              <input
                type="file"
                accept=".csv,.tsv,text/csv,text/tab-separated-values"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > 120000) {
                    error("Choose a CSV smaller than 120 KB.");
                    return;
                  }
                  try {
                    paste(await file.text());
                    error("");
                  } catch {
                    error("Couldn’t open this file. Paste the rows instead.");
                  }
                }}
              />
            </label>
            <a
              className="st-link"
              download="openbracket-schedule.csv"
              href={"data:text/csv;charset=utf-8," + encodeURIComponent(example + "\r\n")}
            >
              Download template
            </a>
          </div>
        </>
      ) : (
        <>
          {details.length > 0 && (
            <Choice
              label="Rounds to include"
              options={[["", "All rounds"], ...details]}
              value={round}
              onChange={(round) => setField({ round })}
            />
          )}
          <TimeField
            label={mode === "move" ? "Starting at or after" : "First start"}
            local={local}
            value={first}
            onChange={(first) => setField({ first })}
          />
          {mode === "schedule" ? (
            <>
              <div className="st-two">
                <NumberField
                  label="Minutes per match"
                  min={5}
                  max={1440}
                  value={minutes}
                  onChange={(minutes) => setField({ minutes })}
                />
                <NumberField
                  label="Break in minutes"
                  min={0}
                  max={1440}
                  value={pause}
                  onChange={(pause) => setField({ pause })}
                />
                <NumberField
                  label="Concurrent matches"
                  min={1}
                  max={16}
                  value={parallel}
                  onChange={(parallel) => setField({ parallel })}
                />
                <NumberField
                  label="Start times per day"
                  min={1}
                  max={96}
                  value={daily}
                  onChange={(daily) => setField({ daily })}
                />
              </div>
              <Area
                label="Streams (optional)"
                rows={2}
                max={32000}
                value={channels}
                placeholder="Channel or https://…"
                onChange={(channels) => setField({ channels })}
                hint="Enter one Twitch channel or HTTPS link per concurrent match, one per line. Existing match links stay unchanged."
              />
            </>
          ) : (
            <>
              <NumberField
                label="Shift in minutes"
                min={-10080}
                max={10080}
                value={delta}
                onChange={shift}
                hint="Use a negative number to start earlier."
              />
              {!!d.schedule.length && (
                <Toggle
                  label="Also move standalone blocks after the cutoff"
                  checked={blocks}
                  onChange={include}
                />
              )}
            </>
          )}
        </>
      )}
      {!!rows.length && (
        <section className="min-w-0 border-t border-line pt-4" aria-label="Schedule preview">
          <h3>Preview · {count}</h3>
          <div className="st-hint my-2" role="status">
            {new Set(dates).size} UTC {new Set(dates).size === 1 ? "day" : "days"} · Times shown in{" "}
            {local ? zone : "UTC"}
          </div>
          {rows.slice(0, limit).map((slot) => (
            <div
              key={slot.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line py-2 text-sm"
            >
              <div className="min-w-0 flex-1 basis-52 [overflow-wrap:anywhere]">
                <p className="font-medium">{slot.title}</p>
                <p className="st-hint">
                  {[slot.matchId, slot.stage, slot.bestOf, slot.streamChannel].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className="text-[13px] text-pewter tabular-nums">
                {label(slot.startsAt, local)}
                {slot.endsAt &&
                  " – " +
                    (label(slot.startsAt, local).slice(0, 10) === label(slot.endsAt, local).slice(0, 10)
                      ? label(slot.endsAt, local).slice(-5)
                      : label(slot.endsAt, local))}
              </span>
            </div>
          ))}
          {rows.length > limit && (
            <button className="st-link mt-2" onClick={() => more(limit + 20)}>
              Show more times
            </button>
          )}
        </section>
      )}
      {!!warnings.length && (
        <div className="st-warning">
          {warnings.slice(0, 5).map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      )}
      {!!problems.length && (
        <div className="st-error" role="alert">
          {problems.slice(0, 5).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {problems.length > 5 && <p>And {problems.length - 5} more. Correct the first rows to continue.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <button className="st-button st-primary" disabled={!ok} onClick={apply}>
          {name} {count}
        </button>
        <button className="st-button" onClick={() => done("")}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}

export function BroadcastTools({
  data,
  change,
  local = false,
  bracket = false,
  draw,
}: { local?: boolean; bracket?: boolean; draw?: () => void } & Props) {
  const [mode, show] = useState<Mode>();
  const [note, announce] = useState("");
  const open = (m: Mode) => {
    announce("");
    show(m);
  };
  const available = data.bracket.some((r) => r.matches.some(assignable));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {available && (
          <button type="button" className="st-button" onClick={() => open("schedule")}>
            <CalendarClock size={16} aria-hidden />
            Schedule matches
          </button>
        )}
        {!data.bracket.length && draw && (
          <button type="button" className="st-button" onClick={draw}>
            <CalendarPlus size={16} aria-hidden />
            Create a draw first
          </button>
        )}
        {!bracket && (
          <button type="button" className="st-button" onClick={() => open("paste")}>
            <ClipboardList size={16} aria-hidden />
            Paste schedule
          </button>
        )}
        {hasBroadcast(data) && (
          <button type="button" className="st-button" onClick={() => open("move")}>
            <Clock size={16} aria-hidden />
            Move broadcasts
          </button>
        )}
      </div>
      {mode && (
        <Plan
          data={data}
          change={change}
          mode={mode}
          initialLocal={local}
          done={(text) => {
            show(undefined);
            announce(text);
          }}
        />
      )}
      {note && (
        <p role="status" className="st-hint">
          {note}
        </p>
      )}
    </div>
  );
}
