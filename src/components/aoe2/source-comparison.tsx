import { ArrowRight, ArrowUpRight } from "lucide-react";
import audit from "@/content/aoe2/source-audit.json";
import { EO, number } from "@/lib/aoe2/calendar";
import { byEvent } from "@/lib/aoe2/catalog";
import { archiveEvent } from "@/lib/aoe2/identity";
import { seriesBySlug, seriesPath } from "@/lib/aoe2/tournament-series";
import { Source } from "./elements";

export function SourceComparison() {
  const { player, tournament, placeholders, checked } = audit;
  const missing = player.missing.length + tournament.missing.length;
  const extra = player.extra.length + tournament.extra.length;
  return (
    <section id="source-comparison" className="scroll-mt-24">
      <h2 className="section-title">Public page check</h2>
      <p className="mt-2 text-sm leading-6 text-pewter">
        We compare identifiers in the AoE Tournament Elo sitemap with its API at each refresh. This checks which
        pages we have indexed. Match and roster coverage is measured separately.
      </p>
      <dl className="my-4 grid grid-cols-2 gap-3 border-y border-line py-4">
        {(
          [
            ["Player pages", player],
            ["Tournament pages", tournament],
          ] as const
        ).map(([label, group]) => (
          <div key={label}>
            <dt className="text-sm text-pewter">{label}</dt>
            <dd className="mt-1 text-sm text-pewter">
              <strong className="text-xl text-chalk tabular-nums">{number(group.matched)}</strong> of{" "}
              {number(group.linked)} matched
            </dd>
          </div>
        ))}
      </dl>
      {(!!missing || !!extra) && (
        <p className="mb-3 text-sm text-amber">
          {number(missing)} sitemap entries and {number(extra)} API entries are awaiting comparison.
        </p>
      )}
      {!!placeholders.length && (
        <details className="mb-4 text-sm">
          <summary className="cursor-pointer py-1 font-medium text-chalk hover:text-amber">
            {placeholders.length} empty tournament pages mapped to existing events
          </summary>
          <p className="my-3 leading-6 text-pewter">
            These source pages had no players or series at the last review. We link the corresponding
            competition once.
          </p>
          <ul>
            {placeholders.map((row) => {
              const group = "series" in row && row.series ? seriesBySlug.get(row.series) : undefined;
              const event = byEvent.get(row.events[0]);
              return (
                <li key={row.id} className="row-link flex flex-wrap items-center justify-between gap-2 py-3">
                  <a
                    className="inline-flex min-h-7 items-center gap-1 underline decoration-line underline-offset-4 hover:text-amber"
                    href={EO + row.path}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {row.name} <ArrowUpRight size={14} aria-hidden />
                  </a>
                  {group ? (
                    <a className="more-link" href={seriesPath(group.slug)}>
                      {group.name} series <ArrowRight size={14} aria-hidden />
                    </a>
                  ) : (
                    event && (
                      <a className="more-link" href={archiveEvent(event.id)}>
                        {event.name} results <ArrowRight size={14} aria-hidden />
                      </a>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <Source date={checked} href={EO + "/sitemap.xml"}>
        AoE Tournament Elo sitemap
      </Source>
    </section>
  );
}
