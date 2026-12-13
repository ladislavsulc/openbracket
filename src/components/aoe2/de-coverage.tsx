import { HUB, number } from "@/lib/aoe2/calendar";
import type { deCoverage } from "@/lib/aoe2/coverage";
import { archiveEvent, archiveProfile } from "@/lib/aoe2/identity";
import { launchArticle } from "@/lib/aoe2/eras";

export function DeCoverage({ data }: { data: ReturnType<typeof deCoverage> }) {
  const rows: [string, number, number, string][] = [
    ["Source tables checked", data.checked, data.entries, "/tournaments?year=de"],
    ["Players matched to a roster", data.matched, data.people, "/players?era=de"],
    ["Events with series", data.scored, data.visible, "/tournaments?year=de&coverage=scores"],
  ];
  return (
    <section className="my-6 rounded-xl border border-line bg-surface p-4 sm:p-5" id="de-coverage">
      <h3 className="small-title text-chalk">Definitive Edition coverage</h3>
      <p className="mt-2 text-sm leading-6 text-pewter">
        Tournament Elo records since the{" "}
        <a className="underline underline-offset-2" href={launchArticle}>
          November 14, 2019 launch
        </a>
        . Other organizers and team competitions have separate coverage.
      </p>
      <dl className="my-3">
        {rows.map(([label, found, total, path]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-sm"
          >
            <dt>
              <a className="font-medium text-chalk hover:text-amber hover:underline" href={HUB + path}>
                {label}
              </a>
            </dt>
            <dd className="shrink-0 tabular-nums text-pewter">
              <strong className={found === total ? "text-emerald" : "text-chalk"}>{number(found)}</strong> /{" "}
              {number(total)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-[13px] leading-5 text-pewter">
        We match each player whose latest listed appearance falls in this era to a roster by ID. The event count
        excludes empty duplicate and placeholder pages. A checked table can still be incomplete.
      </p>
      {data.selective > 0 && (
        <a className="more-link mt-2" href={HUB + "/tournaments?year=de&coverage=partial"}>
          {number(data.selective)} selective or incomplete
        </a>
      )}
      {data.standings.map((row) => (
        <a
          className="mt-2 block text-sm font-medium text-amber hover:underline"
          key={row.id}
          href={archiveEvent(row.id)}
        >
          {row.name} · Standings only
        </a>
      ))}
      {data.missing.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer py-2 font-medium text-amber">
            Check {data.missing.length} unmatched player IDs
          </summary>
          <div className="flex flex-wrap gap-3">
            {data.missing.map((id) => (
              <a className="more-link min-h-9" key={id} href={archiveProfile(id)}>
                Player #{id}
              </a>
            ))}
          </div>
        </details>
      )}
      {data.blanks.length > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer py-2 text-pewter hover:text-amber">
            Excluded source records · All years ({data.blanks.length})
          </summary>
          {data.blanks.map((row) => (
            <a
              key={row.id}
              href={archiveEvent(row.id)}
              className="row-link flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <span>{row.name}</span>
              <span className="text-pewter">{row.target ? "See edition" : "No entries"}</span>
            </a>
          ))}
        </details>
      )}
    </section>
  );
}
