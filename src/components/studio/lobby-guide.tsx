"use client";

import { Check, ClipboardList, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  civChoices,
  guideSteps,
  handbook,
  hasPicks,
  initialRules,
  longestSeries,
  mapChoices,
  ruleModes,
  ruleSpeeds,
  ruleVictory,
  rulesProblem,
  transfers,
  type MatchRules,
} from "@/lib/aoe2/match-rules";
import { same } from "@/lib/studio/changes";
import { Choice, Modal, Toggle, type EditorProps } from "./fields";

const options = <T extends string>(items: readonly T[]) => items.map((v) => [v, v] as const);
const numbers = (max: number, min = 0) => Array.from({ length: max - min + 1 }, (_, i) => String(i + min));

export function LobbyGuide({ data, change, problems }: EditorProps) {
  const rules = data.matchRules;
  const [form, set] = useState<MatchRules>();
  const problem = rulesProblem(data) || problems.find((p) => p.field === "matchRules")?.text;
  const team = data.teamSize ?? 1;
  const issue = form && rulesProblem({ ...data, matchRules: form });
  const update = (patch: Partial<MatchRules>) => set((r) => r && { ...r, ...patch });
  const longest = form && longestSeries(data, form.games);
  const close = () => {
    if (same(form, rules ?? initialRules) || window.confirm("Discard your changes to the player guide?"))
      set(undefined);
  };
  return (
    <section className="st-block st-stack" id="st-matchRules">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2">
          <ClipboardList size={18} aria-hidden />
          AoE2 player guide
        </h3>
        <button className="st-link min-h-9" onClick={() => set(rules ?? initialRules)}>
          <Settings2 size={16} aria-hidden />
          {rules ? "Edit guide" : "Set lobby & draft rules"}
        </button>
      </div>
      {rules ? (
        <>
          <p className="text-sm">
            {rules.mode} · {rules.speed} speed · {rules.population} population · {rules.victory}
          </p>
          <p className="st-hint">
            Maps · {rules.maps} &nbsp; / &nbsp; Civilizations · {rules.civilizations}
          </p>
          {hasPicks(rules) && (
            <p className="st-hint">
              Each published pairing will open a draft board with the right number of games.
            </p>
          )}
          <button
            type="button"
            className="st-link min-h-8 self-start"
            onClick={() => {
              if (window.confirm("Remove the guide and draft board? Your maps and special rules will stay."))
                change({ matchRules: undefined });
            }}
          >
            <Trash2 size={14} aria-hidden />
            Remove guide
          </button>
        </>
      ) : (
        <p className="st-hint">
          Optional. Give players the lobby settings and a board for map and civilization picks and bans.
        </p>
      )}
      {problem && (
        <p role="alert" className="st-error">
          {problem}
        </p>
      )}
      {form && (
        <Modal title="AoE2 player guide" onClose={close} wide>
          <p className="st-hint">
            Check these suggestions against your event rules. The{" "}
            <a className="underline" href={handbook} target="_blank" rel="noreferrer">
              World’s Edge handbook ↗
            </a>{" "}
            covers delays, teams and restarts.
          </p>
          <div className="st-two">
            <Choice
              label="Lobby mode"
              value={form.mode}
              options={options(ruleModes)}
              onChange={(mode) => update({ mode })}
            />
            <Choice
              label="Victory condition"
              value={form.victory}
              options={options(ruleVictory)}
              onChange={(victory) => update({ victory })}
            />
            <Choice
              label="Game speed"
              value={form.speed}
              options={options(ruleSpeeds)}
              onChange={(speed) => update({ speed })}
            />
            <Choice
              label="Population limit"
              value={String(form.population)}
              options={options(
                Array.from(
                  new Set([
                    25,
                    50,
                    75,
                    100,
                    125,
                    150,
                    175,
                    200,
                    225,
                    250,
                    275,
                    300,
                    350,
                    400,
                    450,
                    500,
                    form.population,
                  ]),
                )
                  .sort((a, b) => a - b)
                  .map(String),
              )}
              onChange={(v) => update({ population: Number(v) })}
            />
            <Choice
              label="Spectator delay"
              value={String(form.delay)}
              options={numbers(30).map((s) => [s, s === "0" ? "Off" : s + " min"] as const)}
              onChange={(v) => update({ delay: Number(v) })}
            />
            {team > 1 && (
              <Choice
                label="Resource transfers"
                value={form.transfers}
                options={options(transfers)}
                onChange={(transfers) => update({ transfers })}
              />
            )}
            <Toggle
              label="Hide civilizations in the lobby"
              checked={form.hidden}
              onChange={(hidden) => update({ hidden })}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <h3>Picks & bans</h3>
            <span className="st-hint">
              {team}v{team} · {data.mapPool.length} maps in the pool
            </span>
          </div>
          <div className="st-two">
            <Choice
              label="Map selection"
              value={form.maps}
              options={options(mapChoices)}
              onChange={(maps) =>
                update({
                  maps,
                  mapBans: 0,
                  opener: undefined,
                })
              }
            />
            <Choice
              label="Civilization selection"
              value={form.civilizations}
              options={options(civChoices)}
              onChange={(civilizations) => update({ civilizations, civBans: 0 })}
            />
            {form.maps === "Draft" && (
              <Choice
                label="Map bans per side"
                value={String(form.mapBans)}
                options={options(numbers(8))}
                onChange={(v) => update({ mapBans: Number(v) })}
              />
            )}
            {form.civilizations === "Draft" && (
              <Choice
                label="Civilization bans per side"
                value={String(form.civBans)}
                options={options(numbers(8))}
                onChange={(v) => update({ civBans: Number(v) })}
              />
            )}
            {form.maps === "Draft" && (
              <Choice
                label="Opening map"
                value={form.opener ?? ""}
                options={[
                  ["", "Pick during the draft"],
                  ...options([...new Set(data.mapPool.map((m) => m.name.trim()).filter(Boolean))]),
                ]}
                onChange={(v) => update({ opener: v || undefined })}
              />
            )}
            {hasPicks(form) && (
              <Choice
                label="First pick"
                value={form.first}
                options={[
                  ["A", "Side A · listed first"],
                  ["B", "Side B · listed second"],
                ]}
                onChange={(first) => update({ first })}
              />
            )}
            {(hasPicks(form) || form.maps === "Pool order") && (
              <Choice
                label="Default series length"
                value={String(form.games)}
                options={numbers(15, 1).map((s) => [s, s + (s === "1" ? " game" : " games")] as const)}
                hint="Used before a match is selected. Each match uses its own length."
                onChange={(v) => update({ games: Number(v) })}
              />
            )}
          </div>
          {!!guideSteps(form, team).length && (
            <div className="rounded-lg border border-line p-4">
              <h3 className="!text-base">Player instructions</h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-6 text-pewter">
                {guideSteps(form, team).map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              {hasPicks(form) && (
                <p className="mt-2 text-sm">
                  Longest setup · {longest} {longest === 1 ? "game" : "games"}
                </p>
              )}
            </div>
          )}
          {issue && (
            <p role="alert" className="st-warning">
              {issue} You can apply the guide now and finish the setup before publishing.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button className="st-button" type="button" onClick={close}>
              Cancel
            </button>
            <button
              className="st-button st-primary"
              type="button"
              onClick={() => {
                change({ matchRules: form });
                set(undefined);
              }}
            >
              <Check size={16} aria-hidden />
              Apply player guide
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
