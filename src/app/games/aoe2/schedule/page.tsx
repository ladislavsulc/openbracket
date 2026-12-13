import { withPageSchema } from "@/components/structured-data";
import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";
import { PageHead } from "@/components/aoe2/elements";
import { ScoreToggle } from "@/components/aoe2/follow-controls";
import { MatchSchedule } from "@/components/aoe2/match-schedule";
import { HUB } from "@/lib/aoe2/calendar";
import { schedulePath } from "@/lib/aoe2/fixtures";
import { pageMetadata } from "@/lib/social";

export const metadata: Metadata = pageMetadata({
  title: "AoE2 match schedule and streams",
  description:
    "Find the next Age of Empires II match in your time zone, check the tournament channel and save individual start times to your calendar.",
  alternates: { canonical: schedulePath },
});

function Schedule() {
  return (
    <>
      <PageHead
        title="Match schedule"
        actions={
          <div className="flex flex-wrap gap-2">
            <ScoreToggle />
            <a className="control" href={HUB + "/tournaments"}>
              <CalendarDays size={16} /> <span className="hidden sm:inline">Tournament calendar</span>
              <span className="sm:hidden">Events</span>
            </a>
          </div>
        }
      />
      <MatchSchedule />
      <p className="mt-7 max-w-3xl text-sm leading-6 text-pewter">
        Times come from published draws, organizer schedules and timed announcements. A live label means a
        scorer has marked a match live. Channels can be offline between matches. Events without a start time
        stay on the{" "}
        <a className="text-amber underline" href={HUB + "/tournaments"}>
          tournament calendar
        </a>
        . Calendar downloads save the current times. Check back for changes.
      </p>
    </>
  );
}

export default withPageSchema(Schedule, metadata, "CollectionPage");
