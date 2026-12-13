"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ListChecks,
  LockKeyhole,
  Map as MapIcon,
  Network,
  Users,
} from "lucide-react";
import {
  emptySetup,
  quickDraft,
  quickFormats,
  quickPools,
  setupSchema,
  type QuickSetup,
} from "@/lib/studio/quick-start";
import { byes } from "@/lib/studio/bracket";
import { address } from "@/lib/studio/draft";
import type { TournamentInput } from "@/lib/types";
import { ListingStart } from "./event-finder";
import { Area, Choice, Modal, NumberField, Text, date } from "./fields";
import "./quick-setup.css";

const resumeKey = "openbracket:quick:1";
function restore() {
  try {
    const saved = setupSchema.safeParse(JSON.parse(sessionStorage.getItem(resumeKey) ?? "null"));
    if (saved.success) return saved.data;
  } catch {
    /* Continue without tab storage. */
  }
  return emptySetup;
}
const entries = [
  ["later", "Invite later", CalendarDays],
  ["roster", "Paste roster", ListChecks],
  ["signup", "Open sign-ups", Users],
] as const;
const pools = Object.entries(quickPools).map(([id, [label]]) => [id as QuickSetup["pool"], label] as const);

export function QuickStart({
  finish,
  close,
}: {
  finish: (data: TournamentInput) => void;
  close: () => void;
}) {
  const [values, set] = useState(restore);
  const [recovered, saved] = useState(values !== emptySetup);
  const [blocked, block] = useState(false);
  const [tried, attempt] = useState(false);
  const [now, time] = useState(Date.now);
  const body = useRef<HTMLDivElement>(null);
  const update = (patch: Partial<QuickSetup>) => {
    set((prev) => ({ ...prev, ...patch }));
    time(Date.now());
  };
  useEffect(() => {
    try {
      if (values === emptySetup) sessionStorage.removeItem(resumeKey);
      else sessionStorage.setItem(resumeKey, JSON.stringify(values));
      block(false);
    } catch {
      block(true);
    }
  }, [values]);
  const { draft, estimate, errors } = quickDraft(values, now);
  const error = (field: keyof QuickSetup) => (tried ? errors[field] : undefined);
  const team = values.team !== "1";
  const opening = draft.bracket[0]?.matches.filter((m) => !byes(m)) ?? [];
  const ready = values.entries === "roster";
  const name = values.name.trim();
  const addr = address(name);
  const needsAddress = name.length > 1 && addr.length < 2;
  const needsHost = values.host.trim() && !address(values.host);
  const mode = quickFormats.find(([key]) => key === draft.format)![1];

  function proceed() {
    const timestamp = Date.now();
    const current = quickDraft(values, timestamp);
    attempt(true);
    time(timestamp);
    if (Object.keys(current.errors).length) {
      requestAnimationFrame(() => {
        const issue = body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
        issue?.focus({ preventScroll: true });
        issue?.scrollIntoView({ block: "center" });
      });
      return;
    }
    try {
      sessionStorage.removeItem(resumeKey);
    } catch {
      /* The full draft can still be downloaded. */
    }
    finish(current.draft);
  }

  return (
    <Modal title="AoE2 quick setup" wide onClose={close}>
      <div className="st-quick" ref={body}>
        <div className="st-stack">
          {recovered && (
            <div className="st-notice justify-between gap-2">
              <span>Recovered your setup from this tab.</span>
              <button
                type="button"
                className="st-link shrink-0"
                onClick={() => {
                  set(emptySetup);
                  saved(false);
                  attempt(false);
                }}
              >
                Start over
              </button>
            </div>
          )}
          <div className="st-quick-pair">
            <Text
              label="Tournament name"
              placeholder="e.g. Valley Cup"
              maxLength={140}
              value={values.name}
              onChange={(name) => update({ name })}
              error={error("name")}
            />
            <Text
              label="Organizer"
              placeholder="Name or club"
              maxLength={120}
              value={values.host}
              onChange={(host) => update({ host })}
              error={error("host")}
            />
          </div>
          {(needsAddress || values.slug || error("slug")) && (
            <Text
              label="Tournament address"
              placeholder="valley-cup"
              value={values.slug}
              maxLength={96}
              error={error("slug")}
              onChange={(slug) => update({ slug: slug.toLowerCase() })}
            />
          )}
          {(needsHost || values.hostSlug || error("hostSlug")) && (
            <Text
              label="Organizer address"
              placeholder="valley-club"
              value={values.hostSlug}
              maxLength={96}
              error={error("hostSlug")}
              onChange={(hostSlug) => update({ hostSlug: hostSlug.toLowerCase() })}
            />
          )}
          <div className="st-quick-dates">
            <Text
              label="First day"
              type="date"
              value={values.day}
              error={error("day")}
              onChange={(day) => update({ day, ...(values.end === values.day && { end: "" }) })}
            />
            <Text
              label="Last day"
              type="date"
              value={values.end || values.day}
              min={values.day}
              error={error("end")}
              onChange={(end) => update({ end })}
            />
            <Text
              label="Start time · UTC"
              type="time"
              value={values.opening}
              error={error("opening")}
              hint="Optional"
              onChange={(opening) => update({ opening })}
            />
          </div>
          <div className="st-quick-pair st-quick-format">
            <Choice
              label="Format"
              value={values.format}
              options={quickFormats}
              onChange={(format) => update({ format })}
            />
            <Choice
              label="Players per side"
              value={values.team}
              options={[
                ["1", "1v1"],
                ["2", "2v2"],
                ["3", "3v3"],
                ["4", "4v4"],
              ]}
              onChange={(team) => update({ team })}
            />
          </div>
          <fieldset>
            <legend className="st-label">How will people enter?</legend>
            <div className="st-quick-radios">
              {entries.map(([key, label, Icon]) => (
                <label key={key}>
                  <input
                    type="radio"
                    name="entryMode"
                    className="sr-only"
                    checked={values.entries === key}
                    onChange={() => update({ entries: key })}
                  />
                  <Icon size={16} aria-hidden />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className={ready ? "st-stack" : "st-quick-pair st-quick-pool"}>
            {ready ? (
              <Area
                label={team ? "Confirmed teams" : "Confirmed players"}
                max={60000}
                rows={4}
                error={error("roster")}
                value={values.roster}
                onChange={(roster) => update({ roster })}
                placeholder={team ? "North, Rowan, Sage\nSouth, Fern, Briar" : "Rowan\nSage\nFern\nBriar"}
                hint={
                  team
                    ? "One team per line in seed order. Put a comma before each player. Extra players are substitutes."
                    : "One public handle per line in seed order. Names stay separate until you link them in Participants."
                }
              />
            ) : (
              <NumberField
                label={team ? "Number of teams" : "Number of players"}
                min={2}
                max={512}
                value={values.count}
                onChange={(count) => update({ count })}
                error={error("count")}
              />
            )}
            <Choice
              label="Map pool"
              options={pools}
              value={values.pool}
              onChange={(pool) => update({ pool })}
            />
          </div>
          {values.entries === "signup" && (
            <Text
              label="Close sign-ups · UTC"
              type="datetime-local"
              value={values.deadline}
              error={error("deadline")}
              onChange={(deadline) => update({ deadline })}
              hint="OpenBracket collects entries after publication. You approve each one before it joins the roster."
            />
          )}
        </div>
        <aside className="st-quick-summary" aria-label="Tournament preview">
          <div className="st-quick-art">
            <div className="text-xs font-medium text-amber">
              AoE2 DE · {values.team}v{values.team} · {mode}
            </div>
            <h3>{name || "Your tournament"}</h3>
            <p>
              {date(values.day) || "Dates to come"}
              {values.end && values.end !== values.day ? " – " + date(values.end) : ""}
              {values.opening && " · " + values.opening + " UTC"}
            </p>
          </div>
          <div className="space-y-3 p-4 text-sm">
            {estimate ? (
              <div>
                <div className="mb-1.5 flex flex-wrap items-center gap-2 font-semibold">
                  <Network aria-hidden size={16} className="text-amber" />
                  {draft.participantCount} {team ? "teams" : "players"} · {estimate.matches} series
                </div>
                <p className="leading-5 text-pewter">{estimate.path}</p>
                <p className="mt-1 leading-5 text-pewter">
                  {draft.format === "round-robin"
                    ? "Best of 3 throughout."
                    : draft.participantCount === 2
                      ? "Best of 5 final."
                      : "Best of 3, then a best of 5 final."}
                </p>
              </div>
            ) : (
              <p className="text-pewter">Set the field size to see the draw.</p>
            )}
            {!!opening.length && (
              <section className="border-t border-line pt-3">
                <h4 className="mb-2 font-semibold">
                  {draft.bracket[0].title} · {opening.length} {opening.length === 1 ? "match" : "matches"}
                </h4>
                {opening.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 py-1 text-[13px]"
                  >
                    <span>{m.entrantA.label}</span>
                    <span className="text-xs text-pewter">vs</span>
                    <span className="text-right">{m.entrantB.label}</span>
                  </div>
                ))}
                {opening.length > 4 && <p className="st-hint">See all pairings in Bracket.</p>}
              </section>
            )}
            {!!draft.mapPool.length && (
              <section className="border-t border-line pt-3">
                <h4 className="mb-1.5 flex items-center gap-2 font-semibold">
                  <MapIcon size={16} aria-hidden className="text-amber" />
                  Seven maps · One ban per side
                </h4>
                <p className="leading-5 text-pewter">{draft.mapPool.map((m) => m.name).join(" · ")}</p>
                <details className="mt-3 text-[13px] leading-5 text-pewter">
                  <summary className="min-h-7 cursor-pointer font-medium text-ice">Lobby settings</summary>
                  Random Map · Normal speed · Conquest · 200 population · Hide civilizations · 2 min delay
                  {team ? " · Transfers allowed" : ""} · No civilization repeats per player.
                </details>
              </section>
            )}
            <div className="border-t border-line pt-3">
              <p className="font-mono text-xs leading-5 text-pewter">
                /tournaments/{draft.slug || "your-page"}
              </p>
              <ListingStart name={values.name} slug={draft.slug} linked={false} />
            </div>
          </div>
        </aside>
      </div>
      {tried && !!Object.keys(errors).length && (
        <p role="alert" tabIndex={-1} className="st-error">
          {errors.other || "Check the highlighted details before continuing."}
        </p>
      )}
      <div className="st-quick-footer">
        <span className="flex items-start gap-1.5 text-xs leading-5 text-pewter">
          <LockKeyhole className="mt-0.5 shrink-0" size={14} aria-hidden />
          {blocked
            ? "Tab storage is unavailable. Save a draft before closing."
            : "Private until you publish. Edit any detail in Studio."}
        </span>
        <button type="button" className="st-button st-primary" onClick={proceed}>
          Review draft <ArrowRight size={17} aria-hidden />
        </button>
      </div>
    </Modal>
  );
}
