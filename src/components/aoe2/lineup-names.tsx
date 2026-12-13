"use client";

import { archiveProfile } from "@/lib/aoe2/identity";
import { useLocalIndex } from "./local-links";
import type { PublicProfile } from "@/lib/profile-contribution";
import { ArrowRight, UserPlus } from "lucide-react";
import { day } from "@/lib/aoe2/calendar";
import { lineupId, suggestLineupProfile, type UnlinkedAppearance } from "@/lib/aoe2/lineup-names";

function destination(profiles: PublicProfile[] | undefined, id: string) {
  const match = profiles?.find((p) => p.lineupIds?.includes(id));
  return match && (match.archiveId ? archiveProfile(match.archiveId) : "/players/" + match.slug);
}

export function LineupMember({ reference, handle }: { reference: string; handle: string }) {
  const { data } = useLocalIndex();
  const href = destination(data?.profiles, lineupId({ ref: reference, handle }));
  return href ? (
    <a
      href={href}
      className="inline-block max-w-full leading-7 underline decoration-line underline-offset-4 hover:text-amber"
    >
      {handle}
    </a>
  ) : (
    <>{handle}</>
  );
}

export function LineupNames({ rows }: { rows: UnlinkedAppearance[] }) {
  const { data } = useLocalIndex();
  return (
    <section>
      <h2 className="small-title">Names from event lineups</h2>
      <p className="mt-1 mb-3 max-w-2xl text-sm leading-6 text-pewter">
        Each listing is a separate appearance. Profile links are reviewed because the same handle can belong to
        different people.
      </p>
      <ul className="border-t border-line">
        {rows.map((entry) => {
          const href = destination(data?.profiles, lineupId(entry));
          return (
            <li
              className="row-link flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"
              key={entry.ref + ":" + entry.handle}
            >
              <div className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
                <h3 className="font-semibold">{entry.handle}</h3>
                <div className="my-1 text-[13px] text-pewter">
                  {entry.team && entry.team + " · "}
                  {day(entry.start)}
                </div>
                <a className="more-link min-h-7" href={entry.href}>
                  {entry.event} <ArrowRight size={14} aria-hidden />
                </a>
              </div>
              {href ? (
                <a className="control text-sm" href={href}>
                  View profile
                  <span className="sr-only">
                    {" "}
                    for {entry.handle} at {entry.event}
                  </span>{" "}
                  <ArrowRight size={15} aria-hidden />
                </a>
              ) : (
                <a className="control text-sm" href={suggestLineupProfile(entry)}>
                  <UserPlus size={15} aria-hidden /> Suggest profile
                  <span className="sr-only">
                    {" "}
                    for {entry.handle} at {entry.event}
                  </span>
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
