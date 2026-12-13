"use client";

import { download } from "@/lib/download";
import { CalendarPlus } from "lucide-react";
import { calendarId, singleCalendar, type CalendarDate } from "@/lib/aoe2/ical";

export function CalendarDownload({ event, compact }: { event: CalendarDate; compact?: boolean }) {
  const label = event.end.length === 7 ? "Save start date" : "Add to calendar";
  return (
    <button
      type="button"
      className={
        compact
          ? "relative inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium hover:border-pewter"
          : "control"
      }
      aria-label={label + " for " + event.name}
      onClick={() =>
        download("aoe2-" + calendarId(event) + ".ics", singleCalendar(event), "text/calendar;charset=utf-8")
      }
    >
      <CalendarPlus size={16} aria-hidden />
      {compact ? <span className="hidden sm:inline">Calendar</span> : label}
    </button>
  );
}
