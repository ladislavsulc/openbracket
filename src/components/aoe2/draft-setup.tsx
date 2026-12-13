"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { boardPath } from "@/lib/aoe2/match-rules";
import { poolLink, readMapPool } from "@/lib/aoe2/map-pool";
import { practice, turns, type Board } from "@/lib/aoe2/veto";
import { Modal, Choice } from "../studio/fields";
import "../studio/studio.css";

const range = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, index) => String(min + index));
const options = (items: string[]) => items.map((v) => [v, v] as const);

export function DraftSetup({
  initial,
  close,
  apply,
}: {
  initial: Board;
  close: () => void;
  apply: (b: Board) => void;
}) {
  const [values, set] = useState(() => new URLSearchParams(initial.url.split("?")[1]));
  const pool = readMapPool(values.get("pool") ?? "");
  const mapDraft = values.get("maps") === "1";
  const civDraft = values.get("civs") === "1";
  function change(patch: Record<string, string>) {
    const next = new URLSearchParams(values);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    set(next);
  }
  let board: Board | undefined;
  let problem: string | undefined;
  try {
    board = practice(values);
  } catch (e) {
    problem = (e as Error).message;
  }
  return (
    <Modal title="Set up a draft" onClose={close}>
      <p className="st-hint">
        Try a series before you play. Share each turn with the other side or use one screen together.
      </p>
      <div className="st-two">
        <Choice
          label="Players per side"
          value={values.get("team")!}
          options={range(1, 4).map((n) => [n, n + "v" + n] as const)}
          onChange={(team) => change({ team })}
        />
        <Choice
          label="Games to plan"
          value={values.get("games")!}
          options={options(range(1, 15))}
          onChange={(games) => change({ games })}
        />
        <Choice
          label="What to draft"
          value={mapDraft ? (civDraft ? "both" : "maps") : "civs"}
          options={[
            ["both", "Maps and civilizations"],
            ["maps", "Maps only"],
            ["civs", "Civilizations only"],
          ]}
          onChange={(type) => change({ maps: type === "civs" ? "0" : "1", civs: type === "maps" ? "0" : "1" })}
        />
        <Choice
          label="First pick"
          value={values.get("first")!}
          options={[
            ["A", "Side A"],
            ["B", "Side B"],
          ]}
          onChange={(first) => change({ first })}
        />
        {mapDraft && (
          <Choice
            label="Map bans per side"
            value={values.get("mb")!}
            options={options(range(0, 8))}
            onChange={(mb) => change({ mb })}
          />
        )}
        {civDraft && (
          <Choice
            label="Civilization bans per side"
            value={values.get("cb")!}
            options={options(range(0, 8))}
            onChange={(cb) => change({ cb })}
          />
        )}
      </div>
      {mapDraft && (
        <>
          <Choice
            label="Opening map"
            value={values.get("opener") ?? ""}
            options={[["", "Pick during draft"], ...pool.map((m) => [m.slug, m.name] as const)]}
            onChange={(opener) => change({ opener })}
          />
          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {pool.length} {pool.length === 1 ? "map" : "maps"}
              </span>
              <a className="st-link min-h-9" href={poolLink(pool)}>
                Change pool <ArrowRight size={14} aria-hidden />
              </a>
            </div>
            <p className="st-hint">{pool.map((m) => m.name).join(" · ")}</p>
          </div>
        </>
      )}
      {problem && (
        <p className="st-warning" role="alert">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a className="st-link min-h-10" href={boardPath}>
          Restore defaults
        </a>
        <button
          className="st-button st-primary"
          type="button"
          disabled={!board}
          onClick={() => {
            if (board) apply(board);
          }}
        >
          Begin draft {board && <span>· {turns(board).length} turns</span>}
          <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </Modal>
  );
}
