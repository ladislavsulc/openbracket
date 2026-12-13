"use client";

import { Check, Plus } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { useLeaderboard } from "@/components/aoe2/use-leaderboard";
import { day } from "@/lib/aoe2/calendar";
import { playerKey, rankedId } from "@/lib/aoe2/identity";
import {
  boardFor,
  boardLink,
  boards,
  filterBoard,
  ladderDate,
  modeChoices,
  publicName,
  type LadderRow,
} from "@/lib/aoe2/ladder";
import { regionFromCountryCode } from "@/lib/countries";
import type { Participant } from "@/lib/types";
import { Text, Choice, Modal } from "./fields";

export function RankedEntrants({
  roster,
  onAdd,
  close,
  remaining,
}: {
  roster: Pick<Participant, "name" | "profileUrl">[];
  remaining?: number;
  onAdd: (participants: Participant[]) => void;
  close: () => void;
}) {
  const [mode, setMode] = useState(remaining != null ? "rm_team" : boards[0].mode);
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const [chosen, setChosen] = useState<Participant[]>([]);
  const board = boardFor(mode);
  const { rows, loading, error, retry } = useLeaderboard(board, !!q.trim());
  const matches = useMemo(() => filterBoard(rows, { q }).slice(0, 10), [rows, q]);
  const existing = new Set(roster.map((p) => rankedId(p.profileUrl)));
  const picked = new Set(chosen.map((p) => rankedId(p.profileUrl)));
  const names = new Set([...roster, ...chosen].map((p) => playerKey(p.name, "aoe2")));
  function select(row: LadderRow) {
    const id = row[1];
    if (existing.has(id)) return;
    if (picked.has(id)) {
      setChosen(chosen.filter((p) => rankedId(p.profileUrl) !== id));
      return;
    }
    const label = publicName(row);
    const name = names.has(playerKey(label, "aoe2")) ? label + " #" + id : label;
    const entrant: Participant = {
      id: "de-" + id,
      name,
      profileUrl: boardLink(mode, id),
      country: row[3] || undefined,
      region: row[3] ? regionFromCountryCode(row[3]) : undefined,
      confirmed: false,
    };
    setChosen([...chosen, entrant]);
  }

  return (
    <Modal title="Add ranked players" onClose={close}>
      <p className="st-hint">
        Use the DE profile ID to confirm a player’s identity.{" "}
        {remaining != null
          ? "Check each account before saving the lineup."
          : "Selected players join your roster as pending."}{" "}
        Ratings are from {day(ladderDate)}.
      </p>
      <Choice label="Ranked ladder" options={modeChoices} value={mode} onChange={setMode} />
      <Text
        autoFocus
        label="Find a ranked player"
        value={query}
        onChange={setQuery}
        maxLength={100}
        placeholder="Handle or DE profile ID"
        autoComplete="off"
      />
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chosen.map((p) => (
            <button
              key={p.id}
              className="st-button max-w-full"
              onClick={() => setChosen(chosen.filter((c) => c.id !== p.id))}
              aria-label={"Unselect " + p.name}
            >
              <bdi className="truncate">{p.name}</bdi> ×
            </button>
          ))}
        </div>
      )}
      {loading && (
        <p role="status" className="st-hint">
          Checking ranked accounts…
        </p>
      )}
      {error && (
        <p role="alert" className="st-warning">
          The leaderboard couldn’t load.{" "}
          <button className="st-link" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {!error && !loading && (
        <div className="max-h-[36dvh] overflow-y-auto overscroll-contain">
          {!matches.length && (
            <p className="st-hint">No matching account. Try another ladder or add the player manually.</p>
          )}
          {matches.map((row) => {
            const id = row[1],
              selected = picked.has(id),
              already = existing.has(id);
            const label = publicName(row);
            return (
              <button
                key={id}
                type="button"
                className="flex w-full items-center gap-2 border-b border-line px-2 py-2.5 text-left text-sm hover:bg-white/5 focus-visible:-outline-offset-2 aria-pressed:bg-amber/10"
                onClick={() => select(row)}
                aria-pressed={selected || already}
                disabled={already || (!selected && chosen.length >= (remaining ?? 512 - roster.length))}
              >
                {row[3] && <CountryFlag code={row[3]} decorative={false} />}
                <span className="min-w-0 flex-1">
                  <bdi className="block truncate font-medium">{label}</bdi>
                  <span className="block text-xs text-pewter">DE #{id}</span>
                </span>
                <span className="font-mono text-amber">{row[4]}</span>
                {already ? (
                  <span className="text-xs text-pewter">In roster</span>
                ) : selected ? (
                  <Check size={17} className="text-emerald" aria-hidden />
                ) : (
                  <Plus size={17} className="text-pewter" aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="st-button" onClick={close}>
          Cancel
        </button>
        <button
          className="st-button st-primary"
          disabled={!chosen.length}
          onClick={() => onAdd(chosen.map((p, index) => ({ ...p, seed: String(roster.length + index + 1) })))}
        >
          Add {chosen.length || ""} {chosen.length === 1 ? "player" : "players"}
        </button>
      </div>
    </Modal>
  );
}
