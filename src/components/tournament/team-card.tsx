import { Crown } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { profilePath, rankedId } from "@/lib/aoe2/identity";
import { starters } from "@/lib/lineups";
import type { GameSlug, Participant } from "@/lib/types";

export function TeamCard({ team, size, game }: { team: Participant; size: number; game: GameSlug }) {
  const members = team.members ?? [];
  const bench = members.filter((p) => p.role === "substitute");
  const lineup = [...members.filter((p) => p.role !== "substitute"), ...bench];
  const open = size - starters(members);
  return (
    <li className="min-w-0 overflow-hidden rounded-lg border border-line bg-elevated">
      <div className="flex items-center gap-3 bg-white/[.025] px-4 py-3">
        <span className="grid min-h-9 min-w-9 place-items-center rounded-md bg-line px-2 font-mono text-xs font-semibold text-amber [overflow-wrap:anywhere]">
          {team.seed || "–"}
        </span>
        <div className="min-w-0 flex-1">
          <h5 className="flex items-center gap-2 font-semibold [overflow-wrap:anywhere]">
            {team.country && <CountryFlag code={team.country} decorative={false} />}
            <bdi>{team.name}</bdi>
          </h5>
          <p className="mt-0.5 text-xs text-pewter">
            {team.confirmed ? "Confirmed" : "Pending"} · {starters(members)} of {size} starters
            {bench.length > 0 && " · " + bench.length + (bench.length === 1 ? " sub" : " subs")}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-line px-4">
        {lineup.map((member, index) => {
          const account = rankedId(member.profileUrl);
          return (
            <li key={index} className="flex min-h-11 items-center gap-2 py-1 text-sm">
              {member.country && <CountryFlag code={member.country} decorative={false} />}
              <a
                href={member.eventOnly ? undefined : profilePath(member.name, game, member.profileUrl)}
                className="min-w-0 flex-1 py-1.5 font-medium [overflow-wrap:anywhere] hover:text-amber"
              >
                <bdi>{member.name}</bdi>
                {account && <small className="ml-1.5 inline-block text-xs text-pewter">DE #{account}</small>}
              </a>
              {member.role === "captain" && (
                <span className="flex items-center gap-1 text-xs text-amber">
                  <Crown size={13} aria-hidden />
                  Captain
                </span>
              )}
              {member.role === "substitute" && <span className="text-xs text-pewter">Substitute</span>}
            </li>
          );
        })}
        {open > 0 && (
          <li className="py-3 text-sm text-pewter">
            {open === size ? "Lineup to be announced" : open === 1 ? "1 open place" : open + " open places"}
          </li>
        )}
      </ul>
    </li>
  );
}
