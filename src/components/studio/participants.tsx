"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, ClipboardPaste, Link2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { EntrantLink } from "./entrant-link";
import { PlayerPicker } from "@/components/aoe2/player-picker";
import { PlayerFace } from "@/components/aoe2/elements";
import { CountryFlag } from "@/components/ui/country-flag";
import type { Competitor } from "@/lib/aoe2/catalog";
import { loadCatalog } from "@/lib/aoe2/client";
import { playerKey, rankedId } from "@/lib/aoe2/identity";
import { isTeam, lineupProblem, starters, versus } from "@/lib/lineups";
import { entrantIndex, previewRoster, previewTeams, profileId } from "@/lib/studio/roster";
import { asEntrant } from "@/lib/studio/draft";
import type { Participant } from "@/lib/types";
import { Area, Heading, Modal, Text, Toggle, move, type EditorProps } from "./fields";

const SeedTools = dynamic(() => import("./seed-tools").then((m) => m.SeedTools), {
  loading: () => <p role="status">Loading seeds…</p>,
});
const LineupEditor = dynamic(() => import("./lineup-editor").then((mod) => mod.LineupEditor));
const RankedEntrants = dynamic(() => import("./ranked-entrants").then((mod) => mod.RankedEntrants));

const reseed = (list: Participant[]) => list.map((p, i) => ({ ...p, seed: String(i + 1) }));

export function Participants({ data: d, change }: EditorProps) {
  const roster = d.participants;
  const teams = isTeam(d);
  const [seeding, setSeeding] = useState(false);
  const [asOf, setChecked] = useState<string>();
  const [players, setPlayers] = useState<Competitor[]>([]);
  const [failed, setFailed] = useState(false);
  const [ladder, setLadder] = useState(false);
  const [matchNames, matchKnown] = useState(false);
  const [paste, setPaste] = useState<string | null>(null);
  const [editing, setEditing] = useState<Participant>();
  const [editingError, setEditingError] = useState("");
  const [filter, setFilter] = useState("");
  const [notice, setNotice] = useState("");
  const [limit, setLimit] = useState(30);
  const key = (name: string) => playerKey(name, d.game);
  const index = useMemo(() => entrantIndex(players), [players]);

  useEffect(() => {
    if (d.game !== "aoe2") return;
    let active = true;
    loadCatalog()
      .then((c) => {
        if (active) {
          setPlayers(c.players);
          setChecked(c.playersChecked || c.asOf);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [d.game]);

  const exclude = new Set(
    roster.flatMap((p) => {
      const id = profileId(p) || index.get(key(p.name))?.id;
      return id ? [id] : [];
    }),
  );
  function setRoster(participants: Participant[]) {
    change({ participants, participantCount: Math.max(d.participantCount, participants.length) });
  }
  function add(p: Competitor) {
    if (roster.length >= 512) return;
    setRoster([...roster, asEntrant(p, String(roster.length + 1))]);
    setNotice(p.name + " added.");
    setFilter("");
  }
  const pasted = useMemo(() => {
    const links = matchNames ? index : new Map();
    return teams
      ? previewTeams(paste ?? "", roster, d.game, d.teamSize!, links)
      : previewRoster(paste ?? "", roster, d.game, links);
  }, [paste, roster, index, matchNames, teams, d.game, d.teamSize]);
  const rows = roster
    .map((p, i) => ({ p, i }))
    .filter(({ p }) =>
      [p.name, p.country, p.team, p.seed, ...(p.members?.map((m) => m.name) ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
    );
  function open(p: Participant) {
    setEditingError("");
    setEditing(p);
  }
  const originalIndex = editing ? roster.findIndex((p) => p.id === editing.id) : -1;
  function apply() {
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) return setEditingError("Enter a player or team name.");
    if (roster.some((p, i) => i !== originalIndex && key(p.name) === key(name)))
      return setEditingError(name + " is already in this field.");
    const old = roster[originalIndex];
    const updated = { ...editing, name };
    if (
      old &&
      key(old.name) !== key(name) &&
      old.profileUrl === updated.profileUrl &&
      !rankedId(old.profileUrl)
    ) {
      updated.profileUrl = undefined;
      updated.avatarUrl = undefined;
      if (d.game === "aoe2" && !teams) updated.eventOnly = true;
    }
    if (old && old.profileUrl !== updated.profileUrl) {
      updated.id = crypto.randomUUID();
      updated.avatarUrl = undefined;
    }
    if (
      !teams &&
      profileId(updated) &&
      roster.some((p, i) => i !== originalIndex && profileId(p) === profileId(updated))
    )
      return setEditingError("That tournament profile is already in this field.");
    if (teams) {
      const problem = lineupProblem({
        ...d,
        participants: [...roster.filter((p) => p.id !== updated.id), updated],
      });
      if (problem) return setEditingError(problem);
    }
    if (!old) setRoster([...roster, updated]);
    else {
      const bracket = d.bracket.map((r) => ({
        ...r,
        matches: r.matches.map((m) => {
          const replace = (e: typeof m.entrantA) =>
            key(e.label) === key(old.name)
              ? { ...e, label: name, seed: updated.seed, country: updated.country }
              : e;
          return { ...m, entrantA: replace(m.entrantA), entrantB: replace(m.entrantB) };
        }),
      }));
      change({ participants: roster.map((p, i) => (i === originalIndex ? updated : p)), bracket });
    }
    setNotice(name + (old ? " updated." : " added."));
    setEditing(undefined);
  }
  const canAdd = roster.length < 512;
  const confirmed = roster.filter((p) => p.confirmed).length;
  return (
    <div id="st-participants" className="st-stack">
      <Heading title="Participants">
        {teams
          ? versus(d.teamSize!) + " · Seed teams in draw order. Choose a team to edit its lineup."
          : "Seed players in draw order. A roster can stay open after the announcement."}
      </Heading>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto flex items-center gap-2 text-sm text-pewter">
          <Users size={16} aria-hidden />
          <strong className="text-chalk">
            {roster.length} / {d.participantCount}
          </strong>{" "}
          · {confirmed} confirmed
        </span>
        <button
          disabled={!canAdd}
          className="st-button"
          onClick={() => {
            matchKnown(false);
            setPaste("");
          }}
        >
          <ClipboardPaste size={15} aria-hidden />
          Paste list
        </button>
        <button
          disabled={!canAdd}
          className="st-button"
          onClick={() =>
            open({
              name: "",
              eventOnly: !teams && d.game === "aoe2" ? true : undefined,
              id: crypto.randomUUID(),
              confirmed: true,
              seed: String(roster.length + 1),
            })
          }
        >
          <Plus size={16} aria-hidden /> {teams ? "Add team" : "Add manually"}
        </button>
      </div>
      {!teams && d.game === "aoe2" && canAdd && (
        <div>
          <p className="st-label">Add from the AoE2 directory</p>
          {players.length ? (
            <PlayerPicker
              label="Add from the AoE2 directory"
              players={players}
              onSelect={add}
              exclude={exclude}
              clearAfterSelect
              placeholder={"Search " + players.length.toLocaleString("en-US") + " players"}
            />
          ) : (
            <p className="st-hint">
              {failed ? "The player directory is offline. Add manually or paste names." : "Looking up players…"}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="st-hint">Check the player’s team for this event.</p>
            <button type="button" className="st-link" onClick={() => setLadder(true)}>
              Add from ranked ladders →
            </button>
          </div>
          {ladder && (
            <RankedEntrants
              roster={roster}
              close={() => setLadder(false)}
              onAdd={(pending) => {
                setRoster([...roster, ...pending]);
                setFilter("");
                setLadder(false);
                setNotice(
                  pending.length === 1
                    ? pending[0].name + " added as pending."
                    : pending.length + " players added as pending.",
                );
              }}
            />
          )}
        </div>
      )}
      {teams && roster.length > 0 && (
        <p className="st-hint">
          {roster.filter((p) => starters(p.members ?? []) === d.teamSize).length} of {roster.length} starting
          lineups complete
          {" · "}
          {roster.reduce((sum, p) => sum + (p.members?.length ?? 0), 0)} players listed
        </p>
      )}
      {seeding && (
        <Modal title="Seed the field" onClose={() => setSeeding(false)}>
          <SeedTools
            data={d}
            players={players}
            asOf={asOf}
            offline={failed}
            apply={(next) => {
              setRoster(next);
              setSeeding(false);
              setFilter("");
              setLimit(30);
              setNotice("Seeds updated. Use Undo to restore the previous order.");
            }}
          />
        </Modal>
      )}
      {notice && (
        <p role="status" className="flex items-center gap-2 text-sm text-emerald">
          <Check size={15} aria-hidden />
          {notice}
        </p>
      )}
      {roster.length ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {roster.length >= 8 && (
              <input
                className="st-input min-w-0 flex-1"
                style={{ width: "auto", minWidth: 140 }}
                type="search"
                aria-label="Filter roster"
                placeholder="Find an entrant"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
            {roster.length >= 2 && (
              <button className="st-link" onClick={() => setSeeding(true)}>
                Seeding tools
              </button>
            )}
            <button className="st-link" onClick={() => setRoster(reseed(roster))}>
              Reseed in list order
            </button>
            {confirmed < roster.length && (
              <button
                className="st-link"
                onClick={() => {
                  if (window.confirm("Mark every listed entrant as confirmed?"))
                    setRoster(roster.map((p) => ({ ...p, confirmed: true })));
                }}
              >
                Confirm all
              </button>
            )}
            {roster.length >= 2 && roster.length !== d.participantCount && (
              <button className="st-link" onClick={() => change({ participantCount: roster.length })}>
                Set field to {roster.length}
              </button>
            )}
          </div>
          {d.bracket.length > 0 && (
            <p className="st-hint">
              Moves reseed the list. Current matchups stay in place until you rebuild the draw.
            </p>
          )}
          <ol className="st-roster">
            {rows.slice(0, limit).map(({ p, i }) => {
              const id = profileId(p);
              const account = rankedId(p.profileUrl);
              return (
                <li key={p.id} className="st-person">
                  <span className="st-seed" title={"Seed " + (p.seed || "unassigned")}>
                    {p.seed || "–"}
                  </span>
                  <PlayerFace player={{ id: id ?? -1, name: p.name }} size={34} />
                  <button
                    onClick={() => open(p)}
                    className="min-w-0 flex-1 text-left"
                    aria-label={"Edit " + p.name}
                  >
                    <span className="flex items-center gap-2">
                      <strong className="truncate font-semibold">{p.name || "Unnamed"}</strong>
                      {p.country && <CountryFlag code={p.country} decorative={false} />}
                      {(id || account) && (
                        <Link2 size={13} className="shrink-0 text-ice" aria-label="Linked profile" />
                      )}
                      <Pencil size={12} className="shrink-0 text-meta" aria-hidden />
                    </span>
                    <span className="block truncate text-xs text-pewter">
                      {teams
                        ? p.members?.length
                          ? p.members.map((m) => m.name).join(" · ")
                          : "Add a lineup"
                        : account
                          ? "DE #" + account
                          : p.team ||
                            p.region ||
                            (id ? "AoE2 profile" : p.eventOnly ? "Event only" : "Manual entry")}
                    </span>
                  </button>
                  <button
                    className="st-confirm"
                    aria-pressed={p.confirmed}
                    aria-label={"Confirmed " + p.name}
                    onClick={() =>
                      setRoster(roster.map((e, j) => (i === j ? { ...e, confirmed: !e.confirmed } : e)))
                    }
                  >
                    {p.confirmed ? <Check size={13} aria-hidden /> : null}
                    {p.confirmed ? "Confirmed" : "Pending"}
                  </button>
                  <div className="flex">
                    <button
                      className="st-icon"
                      disabled={i === 0 || !!filter}
                      aria-label={"Move " + p.name + " up"}
                      onClick={() => setRoster(reseed(move(roster, i, i - 1)))}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      className="st-icon"
                      disabled={i === roster.length - 1 || !!filter}
                      aria-label={"Move " + p.name + " down"}
                      onClick={() => setRoster(reseed(move(roster, i, i + 1)))}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      className="st-icon"
                      aria-label={"Remove " + p.name}
                      onClick={() => {
                        if (
                          d.bracket.length &&
                          !window.confirm(
                            "Remove " +
                              p.name +
                              " from the roster? Existing matches will keep this name until edited.",
                          )
                        )
                          return;
                        setRoster(roster.filter((_, k) => i !== k));
                        setNotice(p.name + " removed. Use Undo to restore.");
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          {!rows.length && <p className="st-hint">No entrants match this filter.</p>}
          {rows.length > limit && (
            <button className="st-link" onClick={() => setLimit(limit + 30)}>
              Show more · {rows.length - limit} remaining
            </button>
          )}
        </>
      ) : (
        <div className="st-empty">
          <Users size={30} aria-hidden />
          <h3>No entrants yet</h3>
          <p>Add names as they come in, or continue with {d.participantCount} open places.</p>
        </div>
      )}
      {paste !== null && (
        <Modal title={teams ? "Paste teams" : "Paste participants"} onClose={() => setPaste(null)}>
          <Area
            label={teams ? "One team per line" : "One player or team per line"}
            max={100000}
            rows={7}
            value={paste}
            onChange={setPaste}
            placeholder={teams ? "North, Ava, Lee\nSouth, Alex, Sam" : "Hera, CA, 1\nLiereyy, AT, 2\nYo, CN, 3"}
            hint={
              teams
                ? "Use a team name followed by players, separated by commas or tabs. The first " +
                  d.teamSize +
                  " are starters. Additional players are substitutes."
                : "Paste names, CSV or spreadsheet rows. Optional columns are country code, seed and team. A header can change the order."
            }
          />
          {d.game === "aoe2" && (
            <div>
              <Toggle
                label="Match unique tournament names and aliases"
                checked={matchNames}
                onChange={matchKnown}
                disabled={!players.length}
              />
              <p className="st-hint">
                {matchNames
                  ? "Check each link before adding. A name can belong to someone else."
                  : "Names stay on this event until you link them to a player."}
              </p>
            </div>
          )}
          {!!paste && (
            <div className="st-stack">
              <p className="text-sm">
                {pasted.pending.length} to add ·{" "}
                {
                  pasted.pending
                    .flatMap((p) => (teams ? (p.members ?? []) : [{ name: p.name, profileUrl: p.profileUrl }]))
                    .filter(profileId).length
                }{" "}
                linked · {pasted.duplicates.length} duplicates skipped
              </p>
              {!!pasted.duplicates.length && (
                <p className="st-hint break-words">
                  Already listed — {pasted.duplicates.slice(0, 10).join(", ")}
                </p>
              )}
              {pasted.problems.slice(0, 4).map((p) => (
                <p role="alert" key={p} className="st-error">
                  {p}
                </p>
              ))}
              <ol className="max-h-56 divide-y divide-line overflow-auto">
                {pasted.pending.map((p) => (
                  <li key={p.name} className="flex items-center gap-3 py-2 text-sm">
                    <span className="text-pewter">{p.seed}</span>
                    <strong className="min-w-0 flex-1 truncate">{p.name}</strong>
                    {teams ? (
                      <span className="min-w-0 flex-1 text-pewter [overflow-wrap:anywhere]">
                        {p.members?.map((m) => m.name + (m.role === "substitute" ? " (sub)" : "")).join(", ") ||
                          "Open lineup"}
                      </span>
                    ) : (
                      <>
                        <span className="max-w-36 truncate text-pewter">{p.team}</span>
                        {p.country}
                        {profileId(p) ? (
                          <span className="text-ice">Linked</span>
                        ) : (
                          <span className="text-pewter">Manual</span>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <button
            className="st-button st-primary self-end"
            disabled={!pasted.pending.length || !!pasted.problems.length}
            onClick={() => {
              setRoster([...roster, ...pasted.pending.map((p) => ({ ...p, id: p.id || crypto.randomUUID() }))]);
              setNotice("Added " + pasted.pending.length + " entrants.");
              setFilter("");
              setPaste(null);
            }}
          >
            Add {pasted.pending.length} {teams ? "teams" : "entrants"}
          </button>
        </Modal>
      )}
      {editing && (
        <Modal
          title={
            teams
              ? originalIndex < 0
                ? "Add team"
                : "Edit team"
              : originalIndex < 0
                ? "Add participant"
                : "Edit participant"
          }
          onClose={() => setEditing(undefined)}
        >
          <Text
            label={teams ? "Team name" : "Player or team name"}
            maxLength={160}
            value={editing.name}
            error={editingError}
            onChange={(name) => {
              if (profileId(editing) && key(name) !== key(editing.name)) {
                setEditing({ ...editing, name, profileUrl: undefined, avatarUrl: undefined, eventOnly: true });
              } else setEditing({ ...editing, name });
            }}
          />
          <div className="st-two">
            <Text
              label="Seed"
              maxLength={32}
              value={editing.seed}
              onChange={(seed) => setEditing({ ...editing, seed })}
            />
            <Text
              label="Country code"
              maxLength={8}
              placeholder="CZ"
              value={editing.country}
              onChange={(country) => setEditing({ ...editing, country: country.toUpperCase() })}
            />
            {!teams && (
              <Text
                label="Team"
                maxLength={120}
                value={editing.team}
                onChange={(team) => setEditing({ ...editing, team })}
              />
            )}
            <Text
              label="Region"
              maxLength={60}
              value={editing.region}
              onChange={(region) => setEditing({ ...editing, region })}
            />
          </div>
          {teams && (
            <LineupEditor
              field={d}
              team={editing}
              onChange={(next) => {
                setEditing(next);
                setEditingError("");
              }}
              players={players}
            />
          )}
          <Toggle
            label={teams ? "Confirmed team" : "Confirmed entrant"}
            checked={editing.confirmed}
            onChange={(confirmed) => setEditing({ ...editing, confirmed })}
          />
          {d.game === "aoe2" && !teams && (
            <EntrantLink
              entry={editing}
              players={players}
              exclude={
                new Set(roster.flatMap((p, i) => (i !== originalIndex && profileId(p) ? [profileId(p)!] : [])))
              }
              update={(next) => {
                setEditing({ ...editing, ...next, avatarUrl: undefined });
                setEditingError("");
              }}
            />
          )}
          {!teams && originalIndex >= 0 && (
            <p className="st-hint">Name corrections also update matching bracket entries.</p>
          )}
          {editingError && teams && (
            <p role="alert" className="st-error">
              {editingError}
            </p>
          )}
          <button className="st-button st-primary self-end" onClick={apply}>
            {teams
              ? originalIndex < 0
                ? "Add team"
                : "Save team"
              : originalIndex < 0
                ? "Add participant"
                : "Save participant"}
          </button>
        </Modal>
      )}
    </div>
  );
}
