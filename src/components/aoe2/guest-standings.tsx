import { ArrowUpRight, Trophy } from "lucide-react";
import { LineupMember } from "./lineup-names";
import { guestNames, type GuestStandings } from "@/lib/aoe2/guest-events";
import { SectionHead, Source } from "./elements";
import { ScoreCover, ScoreToggle } from "./follow-controls";

export function GuestResults({ slug, record }: { slug: string; record: GuestStandings }) {
  const { final, places } = record;
  return (
    <section id="standings" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">Standings</h2>
        <ScoreToggle />
      </div>
      <p className="mb-4 text-sm leading-6 text-pewter">
        {record.otherEntrants ? "The payout table covers the top " + places.length + " players. " : ""}
        This event is outside the Tournament Elo archive. Its results are separate from rated player histories.
      </p>
      <ScoreCover label="standings">
        {final && (
          <div className="mb-4 rounded-lg border border-line bg-elevated p-4">
            <h3 className="table-label">Grand final · Best of five</h3>
            <p className="mt-3 flex flex-wrap items-center gap-3 text-lg font-semibold">
              <LineupMember handle={final.sides[0]} reference={slug} />{" "}
              <span className="font-mono text-amber">{final.scores.join("–")}</span>{" "}
              <LineupMember handle={final.sides[1]} reference={slug} />
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <a className="more-link" href={final.video} rel="noreferrer">
                Watch the final <ArrowUpRight size={14} aria-hidden />
              </a>
              <a className="quiet-link" href={final.report} rel="noreferrer">
                Full draw on AoE2.com <ArrowUpRight size={14} aria-hidden />
              </a>
            </div>
          </div>
        )}
        <ol className="border-t border-line">
          {places.map(([position, name]) => (
            <li key={name} className="row-link flex items-center gap-3 py-3 text-sm">
              <span className="flex w-12 items-center gap-2 font-semibold tabular-nums">
                <span className="sr-only">Place </span>
                {position}
                {position === 1 && <Trophy aria-hidden className="text-amber" size={16} />}
              </span>
              <span className="font-semibold">
                <LineupMember handle={name} reference={slug} />
              </span>
            </li>
          ))}
        </ol>
      </ScoreCover>
      <div className="mt-4">
        <Source href={record.source} date={record.checked}>
          Esports Earnings · Standings
        </Source>
      </div>
      {record.otherEntrants && (
        <div className="mt-7">
          <SectionHead title="Participants" />
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
            {guestNames.get(slug)?.map((name) => (
              <li key={name} className="py-2 [overflow-wrap:anywhere]">
                <LineupMember handle={name} reference={slug} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
