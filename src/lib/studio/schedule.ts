import type { ScheduleSlot } from "../types";

let day: Intl.DateTimeFormat | undefined;
const two = (n: number) => String(n).padStart(2, "0");

export function dayLabel(start: string) {
  day ??= new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return Number.isFinite(Date.parse(start)) ? day.format(new Date(start)) : "";
}

export function clockValue(iso?: string, local = false) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  const d = new Date(iso);
  if (!local) return d.toISOString().slice(0, 16);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function utcTime(value: string, local = false) {
  if (!value) return "";
  const d = new Date(value + (local ? "" : "Z"));
  if (!Number.isFinite(d.getTime()) || clockValue(d.toISOString(), local) !== value.slice(0, 16)) {
    throw Error("This time is unavailable in the selected time zone. Try another time or use UTC.");
  }
  return d.toISOString().replace(".000Z", "Z");
}

export function newSlot(startDate: string, previous?: ScheduleSlot): ScheduleSlot {
  const base = previous?.startsAt;
  const start =
    previous?.endsAt && Date.parse(previous.endsAt) > Date.parse(base ?? "")
      ? previous.endsAt
      : base && Number.isFinite(Date.parse(base))
        ? new Date(Date.parse(base) + 3600000).toISOString()
        : startDate
          ? startDate + "T16:00:00Z"
          : "";
  return {
    id: crypto.randomUUID(),
    title: "",
    dayLabel: dayLabel(start),
    startsAt: start,
    streamChannel: previous?.streamChannel,
  };
}

export function copySlot(slot: ScheduleSlot): ScheduleSlot {
  const next = newSlot("", slot);
  const duration = Date.parse(slot.endsAt ?? "") - Date.parse(slot.startsAt);
  return {
    ...slot,
    ...next,
    title: slot.title,
    endsAt: duration > 0 ? new Date(Date.parse(next.startsAt) + duration).toISOString() : undefined,
  };
}
