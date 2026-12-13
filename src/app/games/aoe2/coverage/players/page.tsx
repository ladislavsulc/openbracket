import { withPageSchema } from "@/components/structured-data";
import { ArrowLeft } from "lucide-react";
import { PageHead, Source } from "@/components/aoe2/elements";
import { PlayerChecks } from "@/components/aoe2/player-checks";
import { HUB, number } from "@/lib/aoe2/calendar";
import { asOf, players, events } from "@/lib/aoe2/catalog";
import { getArchive } from "@/lib/aoe2/results.server";
import { playerCoverage } from "@/lib/aoe2/player-coverage";
import { pageMetadata } from "@/lib/social";

export const metadata = pageMetadata({
  title: "AoE2 player records and missing results",
  description:
    "Review tournament histories, check published roster and score dates, and help fill gaps in the Age of Empires II archive.",
  alternates: { canonical: HUB + "/coverage/players" },
});

async function PlayerRecords() {
  const { archive } = await getArchive();
  const report = playerCoverage(players, events, archive.events);
  return (
    <>
      <a className="quiet-link mt-4" href={HUB + "/coverage"}>
        <ArrowLeft size={14} aria-hidden />
        Sources & coverage
      </a>
      <PageHead title="Player records" actions={<Source date={asOf} />}>
        Help complete tournament histories. We check each player ID against 1v1 rosters and scores in this
        edition of the archive.
      </PageHead>
      <dl className="mb-7 grid grid-cols-2 gap-4 border-y border-line py-5 sm:grid-cols-4">
        {[
          ["Profiles", report.total],
          ["On a roster", report.rostered],
          ["With results", report.withResults],
          ["With dated results", report.dated],
        ].map(([label, count]) => (
          <div key={label}>
            <dt className="table-label">{label}</dt>
            <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">{number(Number(count))}</dd>
          </div>
        ))}
      </dl>
      <PlayerChecks rows={report.issues} counts={report.counts} />
    </>
  );
}

export default withPageSchema(PlayerRecords, metadata, "WebPage");
