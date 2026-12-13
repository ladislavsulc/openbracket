import { isEra, launchArticle } from "@/lib/aoe2/eras";

export function EraNote({ value, by }: { value: string; by: "events" | "series" | "rosters" }) {
  if (!isEra(value)) return null;
  const subject =
    by === "events"
      ? "Events starting"
      : by === "series"
        ? "Series recorded"
        : "Players on event rosters starting";
  return (
    <p className="my-3 text-[13px] leading-5 text-pewter">
      {subject} {value === "de" ? "on or after" : "before"} the{" "}
      <a
        className="text-chalk underline underline-offset-2"
        href={launchArticle}
        target="_blank"
        rel="noreferrer"
      >
        November 14, 2019 DE launch
      </a>
      . Game versions can vary.
      {by === "series" && " Series without a clear era are omitted."}
    </p>
  );
}
