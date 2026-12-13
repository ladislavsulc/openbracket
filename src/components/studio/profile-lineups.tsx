import { useState } from "react";
import { ArrowUpRight, Users } from "lucide-react";
import { searchText } from "@/lib/aoe2/calendar";
import {
  findLineupNames,
  identifyAppearance,
  lineupById,
  lineupId,
  lineupNames,
} from "@/lib/aoe2/lineup-names";
import { profileBuilder, type PublicProfile } from "@/lib/profile-contribution";
import type { ProfileFields } from "@/lib/studio/profile-draft";

export function ProfileLineups({
  entry,
  aliases,
  profiles,
  disabled,
  change,
}: {
  entry: ProfileFields;
  aliases: readonly string[];
  profiles?: PublicProfile[];
  disabled: boolean;
  change: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const selected = new Set(entry.lineups.split("\n").filter(Boolean));
  const names = new Set([entry.name, ...aliases].map(searchText).filter(Boolean));
  const exact = lineupNames.filter((row) => names.has(searchText(row.handle)) || row.handle === entry.name);
  const candidates = query.trim() ? findLineupNames(query) : exact;
  const ids = [
    ...new Set([
      ...selected,
      ...candidates
        .sort((a, b) => Number(b.source === entry.evidence) - Number(a.source === entry.evidence))
        .map(lineupId),
    ]),
  ];
  const visible = ids.slice(0, selected.size + 8);
  const show = !!exact.length || !!selected.size || expanded;
  return (
    <fieldset disabled={disabled} className="min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <Users aria-hidden size={17} className="text-amber" />
          Event lineups
        </div>
        <button
          type="button"
          className="more-link min-h-8"
          aria-expanded={expanded}
          onClick={() => {
            setQuery("");
            setExpanded(!expanded);
          }}
        >
          {expanded ? "Close search" : "Find another handle"}
        </button>
      </div>
      {show && (
        <p className="mt-1 text-[13px] leading-5 text-pewter">
          Check the source for each appearance. Select only the lineups you can confirm belong to this player.
        </p>
      )}
      {expanded && (
        <label className="mt-3 block">
          Search by handle, team or event
          <input
            type="search"
            className="mt-1 w-full rounded-md border border-line bg-ground px-3 py-2"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      {visible.map((id) => {
        const row = lineupById.get(id);
        const owner = profiles?.find((p) => p.slug !== entry.slug && p.lineupIds?.includes(id));
        return (
          <div key={id} className="mt-3 border-t border-line pt-2 [overflow-wrap:anywhere]">
            <label className="flex min-h-10 cursor-pointer items-start gap-3 py-2 leading-5">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-amber"
                checked={selected.has(id)}
                disabled={!selected.has(id) && (!!owner || selected.size >= 32)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(id);
                  else next.delete(id);
                  change([...next].join("\n"));
                }}
              />
              <span>{identifyAppearance(id)}</span>
            </label>
            <div className="ml-7 flex flex-wrap items-center gap-x-4 text-[13px]">
              {row ? (
                <a className="more-link min-h-7" href={row.source} target="_blank" rel="noreferrer">
                  Check source <ArrowUpRight aria-hidden size={13} />
                </a>
              ) : (
                <span className="text-amber">This appearance is no longer listed. Remove it to continue.</span>
              )}
              {owner && (
                <a className="more-link min-h-7" href={profileBuilder + "?slug=" + owner.slug}>
                  Linked to {owner.name} →
                </a>
              )}
            </div>
          </div>
        );
      })}
      {show && !candidates.length && query.trim() && (
        <p role="status" className="mt-3 text-pewter">
          No matching lineups.
        </p>
      )}
      {ids.length > visible.length && (
        <p className="mt-3 text-pewter">Narrow the search to see more lineups.</p>
      )}
      {selected.size >= 32 && (
        <p role="status" className="mt-3 text-amber">
          Up to 32 appearances per player.
        </p>
      )}
    </fieldset>
  );
}
