import { ArrowUpRight } from "lucide-react";
import { day } from "@/lib/aoe2/calendar";
import { lineupById } from "@/lib/aoe2/lineup-names";

export function ArchiveLineups({ ids }: { ids?: string[] }) {
  const rows = ids?.flatMap((id) => lineupById.get(id) ?? []).sort((a, b) => b.start.localeCompare(a.start));
  if (!rows?.length) return null;
  return (
    <section className="my-6">
      <h2 className="text-base font-semibold">Confirmed event lineups</h2>
      <ul className="mt-2 border-t border-line">
        {rows.map((item) => (
          <li
            className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 text-sm [overflow-wrap:anywhere]"
            key={item.ref + item.handle}
          >
            <a className="min-w-0 flex-auto hover:text-amber" href={item.href}>
              <span className="font-semibold">{item.event}</span>
              <span className="mt-1 block text-xs text-pewter">
                {[item.handle, item.team, day(item.start)].filter(Boolean).join(" · ")}
              </span>
            </a>
            <a
              href={item.source}
              rel="noreferrer"
              className="inline-flex min-h-8 items-center gap-1 text-amber underline underline-offset-4"
            >
              Source <ArrowUpRight aria-hidden size={14} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
