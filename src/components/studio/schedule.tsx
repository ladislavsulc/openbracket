"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, CalendarDays, Clock, Copy, Plus, Trash2 } from "lucide-react";
import { matchBroadcasts } from "@/lib/broadcast";
import { BroadcastTools } from "./broadcast-planner";
import { newSlot, copySlot, dayLabel, clockValue } from "@/lib/studio/schedule";
import type { ScheduleSlot, BracketMatch } from "@/lib/types";
import { Heading, TimeField, NumberField, Text, Disclosure, move, type EditorProps } from "./fields";

export function Schedule({ data: d, change, draw }: EditorProps & { draw: () => void }) {
  const [local, setLocal] = useState(false);
  const [zone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Device time");
  const [limit, more] = useState(12);
  const [showMatches, expand] = useState(8);
  const linked = matchBroadcasts(d).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const patch = (id: string, update: Partial<BracketMatch>) =>
    change(
      {
        bracket: d.bracket.map((r) => ({
          ...r,
          matches: r.matches.map((m) => (m.id === id ? { ...m, ...update } : m)),
        })),
      },
      "broadcast-" + id + Object.keys(update)[0],
    );
  const slots = d.schedule;
  const set = (schedule: ScheduleSlot[], group?: string) => change({ schedule }, group);
  const update = (i: number, patch: Partial<ScheduleSlot>) => {
    set(
      slots.map((s, j) => (i === j ? { ...s, ...patch } : s)),
      "slot-" + i + Object.keys(patch)[0],
    );
  };
  const full = slots.length >= 256;
  function add(next?: ScheduleSlot, index = slots.length) {
    if (index >= limit) more(index + 1);
    const row = next ?? newSlot(d.startDate, slots.at(-1));
    set([...slots.slice(0, index), row, ...slots.slice(index)]);
    requestAnimationFrame(() => document.getElementById("slot-" + row.id)?.focus());
  }
  return (
    <div id="st-schedule" className="st-stack">
      <Heading title="Schedule">
        Set match times from your draw or add standalone broadcast blocks. Fans can view the schedule in their
        local time.
      </Heading>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Schedule time zone" className="st-segments">
          <button aria-pressed={!local} onClick={() => setLocal(false)}>
            UTC
          </button>
          <button aria-pressed={local} onClick={() => setLocal(true)}>
            {zone.replaceAll("_", " ")}
          </button>
        </div>
        {slots.length > 1 && (
          <button
            className="st-link"
            onClick={() => set([...slots].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)))}
          >
            <Clock size={15} aria-hidden /> Sort by start time
          </button>
        )}
      </div>
      <BroadcastTools data={d} change={change} local={local} draw={draw} />
      {!!linked.length && (
        <section>
          <h3>From the bracket · {linked.length}</h3>
          <p className="st-hint mt-1 mb-3">
            Change a time here or on the match. The calendar follows the draw as players advance.
          </p>
          {linked.slice(0, showMatches).map((row) => (
            <Disclosure
              key={row.id}
              label={
                <span className="min-w-0 flex-1 text-left [overflow-wrap:anywhere]">
                  <span className="block font-medium text-chalk">{row.title}</span>
                  <span className="text-[13px] text-pewter tabular-nums">
                    {clockValue(row.startsAt, local).replace("T", " ")} · {row.stage} · {row.matchId}
                  </span>
                </span>
              }
            >
              <div className="st-two">
                <TimeField
                  label={"Start " + row.matchId}
                  local={local}
                  value={row.startsAt}
                  onChange={(v) => {
                    if (v) patch(row.matchId!, { scheduledAt: v });
                  }}
                />
                <NumberField
                  label="Broadcast minutes"
                  min={5}
                  max={1440}
                  value={(Date.parse(row.endsAt!) - Date.parse(row.startsAt)) / 60000}
                  onChange={(v) => {
                    if (Number.isInteger(v) && v >= 5 && v <= 1440)
                      patch(row.matchId!, { broadcastMinutes: v });
                  }}
                />
              </div>
              <button
                className="st-link self-start"
                onClick={() => patch(row.matchId!, { broadcastMinutes: undefined })}
              >
                Keep match time, remove from schedule
              </button>
              <button
                className="st-link self-start"
                onClick={() => patch(row.matchId!, { scheduledAt: undefined, broadcastMinutes: undefined })}
              >
                Clear match time
              </button>
            </Disclosure>
          ))}
          {linked.length > showMatches && (
            <button className="st-link mt-3" onClick={() => expand(showMatches + 24)}>
              Show more match times
            </button>
          )}
        </section>
      )}
      {!!slots.length && <h3>Standalone blocks · {slots.length}</h3>}
      {!slots.length && !linked.length && (
        <div className="st-empty">
          <CalendarDays size={30} aria-hidden />
          <h3>No broadcast times yet</h3>
          <p>Add your opening show or first match. You can fill in the rest after publishing.</p>
        </div>
      )}
      {slots.slice(0, limit).map((row, i) => {
        const badEnd = row.endsAt && !(Date.parse(row.endsAt) > Date.parse(row.startsAt));
        const outside =
          row.startsAt &&
          d.startDate &&
          d.endDate &&
          (row.startsAt.slice(0, 10) < d.startDate || row.startsAt.slice(0, 10) > d.endDate);
        return (
          <section className="st-block st-stack" key={row.id}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 truncate">
                {i + 1} · {row.dayLabel || "New slot"}
              </h3>
              <div className="flex">
                <button
                  className="st-icon"
                  aria-label={"Move slot " + (i + 1) + " up"}
                  disabled={!i}
                  onClick={() => set(move(slots, i, i - 1))}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  className="st-icon"
                  aria-label={"Move slot " + (i + 1) + " down"}
                  disabled={i === slots.length - 1}
                  onClick={() => set(move(slots, i, i + 1))}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  className="st-icon"
                  aria-label={"Duplicate slot " + (i + 1)}
                  title="Duplicate after this slot"
                  disabled={full}
                  onClick={() => add(copySlot(row), i + 1)}
                >
                  <Copy size={16} />
                </button>
                <button
                  className="st-icon"
                  aria-label={"Remove slot " + (i + 1)}
                  onClick={() => set(slots.filter((_, k) => i !== k))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <Text
              id={"slot-" + row.id}
              label="Title"
              maxLength={300}
              value={row.title}
              placeholder="e.g. Round of 16 · Day 1"
              onChange={(title) => update(i, { title })}
            />
            <div className="st-two">
              <TimeField
                label="Starts"
                value={row.startsAt}
                local={local}
                onChange={(startsAt) => update(i, { startsAt, dayLabel: dayLabel(startsAt) })}
              />
              <TimeField
                label="Ends (optional)"
                value={row.endsAt}
                local={local}
                onChange={(v) => update(i, { endsAt: v || undefined })}
              />
            </div>
            {badEnd && <p className="st-error">End this block after its start time.</p>}
            {outside && (
              <p className="st-hint text-amber">This block starts outside the tournament dates in UTC.</p>
            )}
            <Disclosure
              label={
                row.stage || row.streamChannel
                  ? [row.stage, row.bestOf, row.streamChannel].filter(Boolean).join(" · ")
                  : "Stage, format & stream"
              }
            >
              <div className="st-two">
                <Text
                  label="Stage"
                  value={row.stage}
                  placeholder="Quarterfinals"
                  maxLength={120}
                  onChange={(stage) => update(i, { stage })}
                />
                <Text
                  label="Series format"
                  value={row.bestOf}
                  placeholder="Bo5"
                  maxLength={16}
                  onChange={(bestOf) => update(i, { bestOf })}
                />
                <Text
                  label="Twitch channel or stream URL"
                  value={row.streamChannel}
                  placeholder="Channel name"
                  maxLength={200}
                  onChange={(streamChannel) => update(i, { streamChannel })}
                />
                <Text
                  label="Day label (UTC)"
                  value={row.dayLabel}
                  maxLength={80}
                  onChange={(dayLabel) => update(i, { dayLabel })}
                />
              </div>
            </Disclosure>
          </section>
        );
      })}
      {slots.length > limit && (
        <button className="st-link self-start" onClick={() => more(limit + 12)}>
          Show more schedule blocks
        </button>
      )}
      <button className="st-button self-start" disabled={full} onClick={() => add()}>
        <Plus size={16} aria-hidden />
        Add schedule slot
      </button>
    </div>
  );
}
