import { standings, points } from "@/lib/studio/bracket";
import type { BracketRound } from "@/lib/types";
import { CountryFlag } from "@/components/ui/country-flag";

export function Standings({ rounds, highlight }: { rounds: BracketRound[]; highlight?: string }) {
  const groups = standings(rounds);
  const draws = rounds.some((r) => r.matches.some((m) => m.playAll));
  if (!groups.length) return null;
  return (
    <section aria-label="Standings" className="mb-5">
      <h3 className="mb-2 text-lg font-semibold">Standings</h3>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))]">
        {groups.map(({ group, rows }) => (
          <div key={group} className="min-w-0 overflow-auto rounded-lg border border-line">
            <table className="w-full text-right text-[13px] tabular-nums">
              <thead className="bg-elevated text-pewter">
                <tr>
                  <th className="p-3 text-left">{group}</th>
                  <th title="Matches won">W</th>
                  <th className="px-2" title="Matches lost">
                    L
                  </th>
                  {draws && (
                    <th className="pr-2" title="Matches drawn">
                      D
                    </th>
                  )}
                  <th>Games</th>
                  <th className="px-3" title="Points">
                    Pts
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr
                    key={p.label}
                    aria-current={highlight === p.label ? "true" : undefined}
                    className={
                      "border-t border-line " + (highlight === p.label ? "bg-amber/10 text-amber" : "")
                    }
                  >
                    <th scope="row" className="p-3 text-left font-medium">
                      <span className="flex items-center gap-2">
                        <span className="text-pewter">{i + 1}</span>
                        {p.country && <CountryFlag code={p.country} decorative={false} />}
                        <span className="break-all">{p.label}</span>
                      </span>
                    </th>
                    <td>{p.won}</td>
                    <td className="px-2">{p.lost}</td>
                    {draws && <td className="pr-2">{p.drawn}</td>}
                    <td className="whitespace-nowrap">
                      {p.gamesFor}–{p.gamesAgainst}
                    </td>
                    <td className="px-3 font-semibold text-amber">{points(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs leading-5 text-pewter">
        One point per series win or Swiss bye.{draws && " A draw earns half a point."} Ties use game difference,
        games won, then seed and name.
      </p>
    </section>
  );
}
