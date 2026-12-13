"use client";

import { Check, Copy, KeyRound, Link2, UserMinus } from "lucide-react";
import { useEffect, useState } from "react";
import { type TournamentRecord } from "@/lib/types";
import { utcMatchDate } from "@/lib/utc";
import {
  type ScorePass,
  deskPath,
  eventOpen,
  fixtureList,
  matchLabel,
  maxScorekeepers,
  playable,
  scoreAccessApi,
} from "@/lib/studio/scoring";
import { Choice, Modal, Text } from "./fields";
import { connect, scoreMessage, type ScoreAuth } from "./score-connection";

function CopyField({ name, value, secret }: { name: string; value: string; secret?: boolean }) {
  const [copied, set] = useState(false);
  return (
    <div className="st-field">
      <label htmlFor={secret ? "grant-key" : "grant-url"}>{name}</label>
      <div className="flex gap-2">
        <input
          id={secret ? "grant-key" : "grant-url"}
          className="st-input min-w-0 flex-1"
          value={value}
          readOnly
          type={secret ? "password" : "text"}
          autoComplete="off"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          className="st-button"
          type="button"
          aria-label={"Copy " + name.toLowerCase()}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              set(true);
            } catch {
              window.prompt("Copy " + name.toLowerCase(), value);
            }
          }}
        >
          {copied ? <Check size={15} /> : secret ? <Copy size={15} /> : <Link2 size={15} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

export function Passes({ t, auth, onClose }: { t: TournamentRecord; auth: ScoreAuth; onClose: () => void }) {
  const url = scoreAccessApi(t.slug);
  const options = fixtureList(t).filter((r) => playable(r.match));
  const [matchId, pick] = useState(options[0]?.match.id ?? "");
  const picked = options.find((row) => row.match.id === matchId);
  const [label, rename] = useState("");
  const [hours, duration] = useState("8");
  const [busy, work] = useState(false);
  const [message, warn] = useState("");
  const [list, set] = useState<ScorePass[]>();
  const [fresh, show] = useState<{ key: string; pass: ScorePass }>();
  const [stale, conflict] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    connect<{ passes: ScorePass[]; stamp: string }>(url, auth, "GET", undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          set(result.passes);
          conflict(result.stamp !== t.updatedAt);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) warn(scoreMessage(error));
      });
    return () => controller.abort();
  }, [auth, url, t.updatedAt]);
  const leave = () => {
    if (!busy && (!fresh || window.confirm("Close this key? It can’t be shown again."))) onClose();
  };
  return (
    <Modal title="Scorekeeper access" onClose={leave}>
      {fresh ? (
        <div className="st-stack">
          <div className="st-notice">
            <Check size={19} className="shrink-0 text-emerald" aria-hidden />
            <div>
              <h3 className="font-medium">Key ready for {fresh.pass.label}</h3>
              <p className="st-hint mt-1">
                {fresh.pass.matchLabel || "All open matches"} · Until{" "}
                {utcMatchDate(new Date(fresh.pass.expiresAt))}
              </p>
            </div>
          </div>
          <p className="st-hint">
            Share the desk address and key privately. The key is shown once. Anyone who has it can publish
            scores within its scope.
          </p>
          <CopyField name="Desk address" value={location.origin + deskPath(t.slug)} />
          <CopyField name="Scorekeeper key" value={fresh.key} secret />
          <button className="st-button st-primary self-start" onClick={() => show(undefined)}>
            I’ve saved the key
          </button>
        </div>
      ) : (
        <>
          <p className="st-hint">
            Give someone access to publish scores and AoE2 game logs. They can’t edit schedules, rosters or
            completed matches. Their display name appears in the public change history.
          </p>
          {!list && !message && (
            <p role="status" className="st-hint">
              Loading active keys…
            </p>
          )}
          {stale && (
            <div className="st-warning">
              The draw changed. Close this window and refresh before assigning a scorekeeper.
            </div>
          )}
          {list &&
            !stale &&
            (options.length && eventOpen(t) && list.length < maxScorekeepers ? (
              <form
                className="st-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!label.trim() || busy) return;
                  warn("");
                  work(true);
                  try {
                    const grant = await connect<{ key: string; pass: ScorePass }>(url, auth, "POST", {
                      label: label.trim(),
                      matchId: matchId || undefined,
                      hours: Number(hours),
                      stamp: t.updatedAt,
                    });
                    show(grant);
                    set([grant.pass, ...list]);
                    rename("");
                  } catch (error) {
                    warn(scoreMessage(error));
                  } finally {
                    work(false);
                  }
                }}
              >
                <Text
                  label="Public display name"
                  placeholder="e.g. North stage"
                  value={label}
                  onChange={rename}
                  autoComplete="off"
                  required
                  maxLength={48}
                />
                <Choice
                  label="Matches they can score"
                  value={matchId}
                  onChange={pick}
                  hint={picked ? matchLabel(picked.match) : "This key will also cover matches added later."}
                  options={[
                    ...options.map(
                      ({ match, round }) =>
                        [match.id, match.id + " · " + matchLabel(match) + " · " + round] as const,
                    ),
                    ["", "All open matches"],
                  ]}
                />
                <Choice
                  label="Access duration"
                  value={hours}
                  onChange={duration}
                  options={["1", "4", "8", "12", "24", "48", "72"].map((h) => [
                    h,
                    h + (h === "1" ? " hour" : " hours"),
                  ])}
                />
                <button
                  type="submit"
                  className="st-button st-primary self-start"
                  disabled={busy || !label.trim()}
                >
                  <KeyRound size={16} /> Create scorekeeper key
                </button>
              </form>
            ) : (
              <p className="st-hint">
                {list.length >= maxScorekeepers
                  ? "Revoke a key before creating another."
                  : "Add a match with two confirmed opponents to an open event first."}
              </p>
            ))}
          {message && (
            <p className="st-error" role="alert">
              {message}
            </p>
          )}
          {list && (
            <section className="border-t border-line pt-5">
              <h3 className="font-display text-lg font-bold">Active keys · {list.length}</h3>
              {list.map((pass) => (
                <div
                  key={pass.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-0"
                >
                  <div className="min-w-0 flex-1 basis-44 break-words">
                    <p className="font-medium">{pass.label}</p>
                    <p className="st-hint mt-0.5">{pass.matchLabel || "All open matches"}</p>
                    <p className="st-hint">Until {utcMatchDate(new Date(pass.expiresAt))}</p>
                  </div>
                  <button
                    className="st-button"
                    disabled={busy}
                    aria-label={"Revoke key for " + pass.label}
                    onClick={async () => {
                      if (!window.confirm("Revoke scoring access for " + pass.label + "?")) return;
                      work(true);
                      warn("");
                      try {
                        await connect(url, auth, "DELETE", { id: pass.id });
                        set(list.filter((row) => row.id !== pass.id));
                      } catch (error) {
                        warn(scoreMessage(error));
                      } finally {
                        work(false);
                      }
                    }}
                  >
                    <UserMinus size={16} /> Revoke
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </Modal>
  );
}
