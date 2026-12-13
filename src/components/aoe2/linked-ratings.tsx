import { ArrowUpRight, ChevronRight } from "lucide-react";
import { accountsByElo, accountCheck, accountDate, accountSource } from "@/lib/aoe2/accounts";
import { day, number, HUB } from "@/lib/aoe2/calendar";
import { boardFor, boardLink } from "@/lib/aoe2/ladder";

export function LinkedRatings({ id }: { id: number }) {
  const account = accountsByElo.get(id);
  if (!account?.boards?.length) return null;
  return (
    <section id="ranked" aria-label="Ranked DE account">
      <h2 className="small-title">Ranked DE account</h2>
      <div className="mb-3 mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <bdi className="font-semibold [overflow-wrap:anywhere]">{account.name}</bdi>
        <span className="text-sm text-pewter">DE #{account.profile}</span>
      </div>
      {account.boards.map((row) => (
        <a
          key={row.mode}
          className="row-link flex items-center justify-between gap-3 py-3"
          href={boardLink(row.mode, account.profile)}
        >
          <span>
            <span className="row-title text-sm">{boardFor(row.mode).label}</span>
            <span className="mt-1 block text-xs text-pewter">
              Rank #{number(row.rank)} · {number(row.wins + row.losses)} games
            </span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-lg text-amber">
            {row.rating}
            <ChevronRight aria-hidden size={16} />
          </span>
        </a>
      ))}
      <p className="mt-2 text-[13px] leading-5 text-pewter">
        Ladder ratings on {day(accountDate)}. Tournament Elo is calculated separately.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <a
          className="more-link min-h-8"
          href={accountSource(account.line)}
          target="_blank"
          rel="noreferrer"
          title={"ID checked " + accountCheck}
        >
          ID source <ArrowUpRight size={14} aria-hidden />
        </a>
        <a className="quiet-link min-h-8" href={HUB + "/coverage?player=" + id}>
          Report a mismatch
        </a>
      </div>
    </section>
  );
}
