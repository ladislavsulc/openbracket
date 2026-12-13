import { ArrowUpRight } from "lucide-react";
import { day, HUB } from "@/lib/aoe2/calendar";
import { dateLeads } from "@/lib/aoe2/date-leads";

export function DateChecks() {
  if (!dateLeads.length) return null;
  return (
    <section id="date-checks" className="scroll-mt-24">
      <h2 className="section-title">Dates to confirm</h2>
      <p className="mt-2 text-sm leading-6 text-pewter">
        These sources disagree. We’ve left the events off the calendar until we can confirm the dates. Have an
        announcement or schedule from the organizer?
      </p>
      <div className="mt-4 grid gap-3">
        {dateLeads.map((row) => (
          <article
            key={row.slug}
            id={"check-" + row.slug}
            className="scroll-mt-24 rounded-lg border border-line bg-surface p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="font-semibold text-chalk">{row.name}</h3>
              <span className="text-xs text-pewter">
                {row.field} · Checked {day(row.checked)}
              </span>
            </div>
            <dl className="my-3 divide-y divide-line border-y border-line text-sm">
              {row.reports.map((report) => (
                <div key={report.href} className="flex flex-wrap items-center justify-between gap-x-2 py-1">
                  <dt>
                    <a
                      className="quiet-link inline-flex min-h-9 items-center gap-1"
                      href={report.href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {report.source} <ArrowUpRight size={14} aria-hidden />
                    </a>
                  </dt>
                  <dd className="font-medium tabular-nums text-chalk">
                    <time dateTime={report.date}>{day(report.date)}</time>
                  </dd>
                </div>
              ))}
            </dl>
            <a
              className="more-link"
              href={HUB + "/coverage?dates=" + row.slug + "#suggest"}
              aria-label={"Add evidence for " + row.name}
            >
              Add evidence →
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
