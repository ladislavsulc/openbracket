"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Link2, Pencil, Plus, Trash2 } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { PlayerPicker } from "@/components/aoe2/player-picker";
import { PlayerFace } from "@/components/aoe2/elements";
import type { Competitor } from "@/lib/aoe2/catalog";
import { rankedId, playerKey } from "@/lib/aoe2/identity";
import { asMember, lineupProblem, maxLineup, starters, versus, type Field } from "@/lib/lineups";
import { asEntrant } from "@/lib/studio/draft";
import { profileId } from "@/lib/studio/roster";
import type { Participant, TeamMember } from "@/lib/types";
import { Text } from "./fields";
import { EntrantLink } from "./entrant-link";

// Keep the lineup dialog mounted when the ladder bundle loads. Suspending
// both dialogs at once reopens the parent above the picker on slow networks.
const RankedEntrants = dynamic(() => import("./ranked-entrants").then((mod) => mod.RankedEntrants), {
  loading: () => (
    <p role="status" className="st-hint">
      Opening ranked players…
    </p>
  ),
});

export function LineupEditor({
  field,
  team,
  onChange,
  players,
}: {
  field: Field;
  team: Participant;
  onChange: (team: Participant) => void;
  players: Competitor[];
}) {
  const members = team.members ?? [];
  const size = field.teamSize!;
  const others = field.participants.filter((p) => p.id !== team.id);
  const taken = [...others.flatMap((p) => p.members ?? []), ...members];
  const exclude = new Set(taken.map(profileId).filter((n): n is number => !!n));
  const [ladder, setLadder] = useState(false);
  const [manual, setManual] = useState(false);
  const [editing, setEditing] = useState(-1);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const total = starters(members);
  const reserves = members.length - total;
  const full = members.length >= maxLineup;

  function apply(next: TeamMember[], pending = false) {
    const updated = { ...team, members: next, confirmed: team.confirmed && !pending };
    const error = lineupProblem({ ...field, participants: [...others, updated] });
    setProblem(error ?? "");
    if (error) return false;
    onChange(updated);
    return true;
  }
  function add(entries: Pick<Participant, "name" | "profileUrl" | "country">[], pending = false) {
    const next = members.slice();
    for (const p of entries)
      next.push(
        asMember({ ...p, eventOnly: field.game === "aoe2" && !p.profileUrl ? true : undefined }, next, size),
      );
    if (apply(next, pending)) {
      setName("");
      setManual(false);
    }
  }
  function role(index: number, value: TeamMember["role"]) {
    const next = members.map((m, i) => {
      if (i === index) return { ...m, role: value };
      if (m.role === "captain" && value === "captain") return { ...m, role: "player" as const };
      return m;
    });
    apply(next);
  }
  function rename(index: number) {
    const old = members[index];
    const linked =
      rankedId(old.profileUrl) || playerKey(old.name, field.game) === playerKey(name, field.game);
    if (
      apply(
        members.map((m, i) =>
          i === index
            ? {
                ...old,
                name: name.trim(),
                profileUrl: linked ? old.profileUrl : undefined,
                eventOnly: !linked && field.game === "aoe2" ? true : old.eventOnly,
              }
            : m,
        ),
      )
    ) {
      setEditing(-1);
      setName("");
    }
  }
  const editingName = editing >= 0;
  return (
    <section className="st-stack border-t border-line pt-4" aria-label="Team lineup">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3>{versus(size)} lineup</h3>
        <p className="st-hint" role="status">
          {total} / {size} starters · {reserves} subs
        </p>
      </div>
      {!editingName && !full && field.game === "aoe2" && players.length > 0 && (
        <PlayerPicker
          label="Add a player to the lineup"
          players={players}
          onSelect={(p) => add([asEntrant(p)])}
          exclude={exclude}
          clearAfterSelect
          placeholder="Find a player or alias"
        />
      )}
      {!editingName && !full && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="st-link"
            onClick={() => {
              setManual(true);
              setName("");
            }}
          >
            <Plus size={15} aria-hidden /> Enter name
          </button>
          {field.game === "aoe2" && (
            <button type="button" className="st-link" onClick={() => setLadder(true)}>
              Add from ranked ladders →
            </button>
          )}
        </div>
      )}
      {(manual || editingName) && (
        <div className="flex items-end gap-2">
          <Text
            className="min-w-0 flex-1"
            autoFocus
            label="Player name"
            maxLength={160}
            value={name}
            onChange={setName}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && name.trim()) {
                event.preventDefault();
                if (editingName) rename(editing);
                else add([{ name }]);
              }
            }}
          />
          <button
            type="button"
            disabled={!name.trim()}
            className="st-button"
            onClick={() => (editingName ? rename(editing) : add([{ name }]))}
          >
            {editingName ? "Save name" : "Add player"}
          </button>
          <button
            type="button"
            className="st-link self-center"
            onClick={() => {
              setName("");
              setEditing(-1);
              setManual(false);
              setProblem("");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {field.game === "aoe2" && editingName && members[editing] && (
        <EntrantLink
          entry={members[editing]}
          players={players}
          exclude={exclude}
          update={(identity) => {
            if (apply(members.map((member, i) => (i === editing ? { ...member, ...identity } : member)))) {
              setName("");
              setEditing(-1);
              setManual(false);
            }
          }}
        />
      )}
      {problem && (
        <p role="alert" className="st-error">
          {problem}
        </p>
      )}
      {!!members.length && (
        <ul className="divide-y divide-line border-y border-line">
          {members.map((m, i) => (
            <li className="flex flex-wrap items-center gap-2 py-2" key={i}>
              <PlayerFace player={{ id: profileId(m) ?? -1, name: m.name }} size={28} />
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  className="flex max-w-full items-center gap-1.5 text-left text-sm font-medium hover:text-amber"
                  aria-label={"Rename " + m.name}
                  onClick={() => {
                    setManual(false);
                    setEditing(i);
                    setName(m.name);
                    setProblem("");
                  }}
                >
                  <bdi className="truncate">{m.name}</bdi>
                  {m.country && <CountryFlag code={m.country} decorative={false} />}
                  <Pencil size={12} aria-hidden className="shrink-0 text-pewter" />
                </button>
                {m.profileUrl && (
                  <a
                    className="inline-flex max-w-full items-center gap-1 text-xs text-ice hover:underline"
                    target="_blank"
                    rel="noreferrer"
                    href={m.profileUrl}
                  >
                    <Link2 size={12} aria-hidden />
                    {rankedId(m.profileUrl) ? "DE #" + rankedId(m.profileUrl) : "Tournament profile"}
                  </a>
                )}
              </div>
              <NativeSelect
                size="sm"
                aria-label={"Role for " + m.name}
                value={m.role ?? "player"}
                onChange={(e) => role(i, e.target.value as TeamMember["role"])}
              >
                <NativeSelectOption value="player">Player</NativeSelectOption>
                <NativeSelectOption value="captain">Captain</NativeSelectOption>
                <NativeSelectOption value="substitute">Sub</NativeSelectOption>
              </NativeSelect>
              <button
                type="button"
                className="st-icon"
                aria-label={"Remove " + m.name + " from lineup"}
                onClick={() => {
                  setEditing(-1);
                  setName("");
                  onChange({ ...team, members: members.filter((_, idx) => i !== idx) });
                  setProblem("");
                }}
              >
                <Trash2 size={15} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="st-hint">
        {total >= size
          ? "Additional players join as substitutes. Move a starter to the bench before promoting a sub."
          : "You can announce a team before all starters are known."}
      </p>
      {ladder && (
        <RankedEntrants
          roster={taken}
          remaining={maxLineup - members.length}
          close={() => setLadder(false)}
          onAdd={(entries) => {
            add(entries, true);
            setLadder(false);
          }}
        />
      )}
    </section>
  );
}
