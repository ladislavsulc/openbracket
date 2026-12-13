"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import { MAP_CATALOG, mapSlugFromName } from "@/lib/maps";
import {
  civNames,
  durationLabel,
  formatSeries,
  gameScore,
  logProblem,
  recordingLink,
  victory,
} from "@/lib/series-details";
import type { BracketMatch, SeriesGame, TournamentInput } from "@/lib/types";
import { Choice, Modal, Text, move } from "./fields";
import { MapThumbnail } from "../ui/map-thumbnail";

type Props = {
  match: BracketMatch;
  tournament: TournamentInput;
  onClose: () => void;
  preserveLog?: boolean;
  update: (patch: Partial<BracketMatch>) => void;
};
type Row = Omit<SeriesGame, "seconds" | "winner"> & { key: string; time: string; winner: "A" | "B" | "" };
const blank = (): Row => ({ key: crypto.randomUUID(), map: "", winner: "", civsA: [], civsB: [], time: "" });
const civOptions: [string, string][] = [["", "Unknown"], ...civNames.map((c) => [c, c] as [string, string])];

function asGame(row: Row, i: number): SeriesGame {
  const name = "Game " + (i + 1);
  const { winner, map, civsA, civsB, time } = row;
  if (!map.trim()) throw Error(name + " needs a map.");
  if (!winner) throw Error("Pick the winner of " + name.toLowerCase() + ".");
  const vod = row.vod?.trim() || undefined;
  if (vod && !recordingLink(vod)) throw Error(name + " needs a public HTTPS video link or an empty field.");
  const parts = time ? time.match(/^(\d{1,4}):([0-5]\d)$/) : undefined;
  const seconds = parts ? Number(parts[1]) * 60 + Number(parts[2]) : undefined;
  if (time && (!seconds || seconds >= 86400))
    throw Error(name + " needs minutes and seconds, for example 31:06.");
  return { map: map.trim(), winner, civsA: civsA.filter(Boolean), civsB: civsB.filter(Boolean), seconds, vod };
}

export function GameLog({ match: m, tournament: t, onClose, update, preserveLog }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    m.games?.length
      ? m.games.map((game) => ({
          ...game,
          key: crypto.randomUUID(),
          time: game.seconds ? durationLabel(game.seconds) : "",
        }))
      : [blank()],
  );
  const [error, setError] = useState("");
  const [edited, setEdited] = useState(false);
  const size = t.teamSize ?? 1;
  const names = [m.entrantA.label, m.entrantB.label];
  const maps = Array.from(
    new Set([
      ...t.mapPool.map((item) => item.name),
      ...MAP_CATALOG.filter((item) => item.game === "aoe2").map((item) => item.name),
    ]),
  );
  const scoreA = rows.filter((r) => r.winner === "A").length,
    scoreB = rows.filter((r) => r.winner === "B").length;
  const locked = (!m.playAll && Math.max(scoreA, scoreB) >= victory(m)) || rows.length >= m.bestOf;
  const set = (next: Row[]) => {
    setRows(next);
    setEdited(true);
    setError("");
  };
  const change = (i: number, patch: Partial<Row>) =>
    set(rows.map((r, j) => (i === j ? { ...r, ...patch } : r)));
  const close = () => {
    if (!edited || window.confirm("Discard the changes in this game log?")) onClose();
  };
  const save = () => {
    try {
      const games = rows.map(asGame);
      const { a, b } = gameScore(games);
      const complete = m.playAll ? games.length === m.bestOf : Math.max(a, b) === victory(m);
      const next: BracketMatch = {
        ...m,
        games,
        entrantA: { ...m.entrantA, score: a },
        entrantB: { ...m.entrantB, score: b },
        status: complete || m.ruling ? "completed" : m.status === "live" ? "live" : "pending",
      };
      const problem = logProblem(next);
      if (problem) throw Error(problem);
      if (
        !m.games?.length &&
        ((m.entrantA.score ?? 0) > 0 || (m.entrantB.score ?? 0) > 0) &&
        (a !== m.entrantA.score || b !== m.entrantB.score) &&
        !window.confirm("Replace the manual score with " + a + "–" + b + " from these games?")
      )
        return;
      update({ games, entrantA: next.entrantA, entrantB: next.entrantB, status: next.status });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Modal title={"Game log · " + m.id} onClose={close}>
      <p className="st-hint">
        Add games in the order played. Save to calculate the score and advance a series winner. Civilization,
        duration and video are optional.
      </p>
      <datalist id="log-maps">
        {maps.map((name) => (
          <option value={name} key={name} />
        ))}
      </datalist>
      {rows.map((row, i) => {
        const num = i + 1,
          inPool = t.mapPool.some((map) => map.name.toLowerCase() === row.map.trim().toLowerCase());
        const map = maps.find((name) => name.toLowerCase() === row.map.trim().toLowerCase());
        return (
          <section className="st-block st-stack" key={row.key} aria-label={"Game " + num}>
            <div className="flex items-center justify-between gap-2">
              <h3>Game {num}</h3>
              <div className="flex">
                <button
                  type="button"
                  className="st-icon"
                  aria-label={"Move game " + num + " up"}
                  disabled={!i}
                  onClick={() => set(move(rows, i, i - 1))}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  className="st-icon"
                  aria-label={"Move game " + num + " down"}
                  disabled={i === rows.length - 1}
                  onClick={() => set(move(rows, i, i + 1))}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  type="button"
                  className="st-icon"
                  aria-label={"Remove game " + num}
                  disabled={rows.length === 1}
                  onClick={() => set(rows.filter((_, k) => i !== k))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <div className="flex items-end gap-3">
              <Text
                id={"game-map-" + num}
                className="min-w-0 flex-1"
                label={"Map for game " + num}
                value={row.map}
                list="log-maps"
                placeholder="Map name"
                maxLength={120}
                onChange={(map) => change(i, { map })}
              />
              {map && (
                <MapThumbnail
                  slug={mapSlugFromName(map)}
                  name={map}
                  game="aoe2"
                  className="h-12 w-16 shrink-0 rounded-md"
                />
              )}
            </div>
            {row.map && !!t.mapPool.length && !inPool && (
              <p className="st-hint text-amber">This map is outside your tournament pool.</p>
            )}
            <div className="grid min-w-0 grid-cols-2 gap-3">
              {(["A", "B"] as const).map((side, j) => {
                const field = side === "A" ? "civsA" : "civsB";
                return (
                  <div key={side} className="grid min-w-0 gap-3">
                    <button
                      type="button"
                      aria-pressed={row.winner === side}
                      className={"st-button min-w-0 " + (row.winner === side ? "st-picked" : "")}
                      aria-label={names[j] + " won game " + num}
                      onClick={() => change(i, { winner: side })}
                    >
                      {row.winner === side && <Check size={15} />}
                      <span className="min-w-0 [overflow-wrap:anywhere]">{names[j]} won</span>
                    </button>
                    {Array.from({ length: size }, (_, index) => (
                      <Choice
                        key={index}
                        label={size === 1 ? "Civilization " + side : "Player " + side + (index + 1)}
                        value={row[field][index] ?? ""}
                        options={civOptions}
                        onChange={(value) => {
                          const picks = [...row[field]];
                          picks[index] = value;
                          change(i, { [field]: picks });
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
            <div className="st-two">
              <Text
                label="Duration (min:sec)"
                placeholder="31:06"
                maxLength={7}
                value={row.time}
                onChange={(time) => change(i, { time })}
              />
              <Text
                label="Game video"
                type="url"
                placeholder="https://…"
                value={row.vod}
                maxLength={1200}
                onChange={(vod) => change(i, { vod })}
              />
            </div>
          </section>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="st-link"
          disabled={locked || rows.some((r) => !r.winner || !r.map.trim())}
          onClick={() => {
            set([...rows, blank()]);
            requestAnimationFrame(() => document.getElementById("game-map-" + (rows.length + 1))?.focus());
          }}
        >
          <Plus size={16} />
          Add game
        </button>
        {!preserveLog && !!m.games?.length && (
          <button
            className="st-link"
            onClick={() => {
              if (window.confirm("Remove the entire game log? The match score will stay.")) {
                update({ games: undefined });
                onClose();
              }
            }}
          >
            Remove log, keep score
          </button>
        )}
      </div>
      <div className="sticky bottom-0 z-10 grid gap-2 border-t border-line bg-surface py-3">
        {error && (
          <p role="alert" className="st-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="font-mono text-sm text-amber">
            {formatSeries(m)} · {scoreA} – {scoreB}
          </p>
          <button type="button" className="st-button st-primary" onClick={save}>
            <Check size={16} /> Save game log
          </button>
        </div>
      </div>
    </Modal>
  );
}
