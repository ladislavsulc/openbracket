"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, RefreshCw, Search, X } from "lucide-react";
import { boardFor, filterBoard, publicName } from "@/lib/aoe2/ladder";
import { secureKey } from "@/lib/private-key";
import {
  entryHeader,
  registrationConflict,
  signupPath,
  type Applicant,
  type Application,
  type EntryReceipt,
} from "@/lib/registration";
import { utcMatchDate } from "@/lib/utc";
import type { TournamentRecord } from "@/lib/types";
import { useLeaderboard } from "@/components/aoe2/use-leaderboard";
import { Modal, Text } from "@/components/studio/fields";
import { CountryFlag } from "@/components/ui/country-flag";
import "@/components/studio/studio.css";

function EntryPlayer({
  value,
  change,
  label,
  aoe,
  team,
}: {
  value: Applicant;
  change: (value: Applicant) => void;
  label: string;
  aoe: boolean;
  team: boolean;
}) {
  const [lookup, show] = useState(false);
  const [search, query] = useState("");
  const q = useDeferredValue(search.trim());
  const board = boardFor(team ? "rm_team" : "rm_1v1");
  const { rows, loading, error, retry } = useLeaderboard(board, lookup && q.length > 1);
  const results = useMemo(
    () => (lookup && q.length > 1 ? filterBoard(rows, { q }).slice(0, 6) : []),
    [lookup, q, rows],
  );
  return (
    <div className="space-y-2">
      <Text
        label={label}
        autoComplete="off"
        maxLength={80}
        required
        placeholder="Public in-game name"
        value={value.name}
        onChange={(name) => change({ name })}
      />
      {aoe &&
        (value.profile ? (
          <div className="flex flex-wrap items-center gap-2 text-sm text-pewter">
            <CountryFlag code={value.country} />
            <span>DE #{value.profile}</span>
            <button type="button" className="st-link" onClick={() => change({ name: value.name })}>
              <X size={14} />
              Unlink
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="st-link" aria-expanded={lookup} onClick={() => show(!lookup)}>
              <Search size={14} />
              {lookup ? "Close search" : "Find ranked account"}
            </button>
            {lookup && (
              <div className="rounded-lg border border-line p-3">
                <Text
                  label={"Find " + label.toLowerCase() + " on the " + board.label + " ladder"}
                  value={search}
                  onChange={query}
                  autoComplete="off"
                  maxLength={80}
                  placeholder="Handle or DE profile ID"
                />
                {loading && (
                  <p role="status" className="st-hint">
                    Loading ranked players…
                  </p>
                )}
                {error && (
                  <p className="st-hint" role="alert">
                    Couldn’t load the ladder.{" "}
                    <button className="st-link" type="button" onClick={retry}>
                      Retry
                    </button>
                  </p>
                )}
                {!error && !loading && q.length > 1 && !results.length && (
                  <p className="st-hint">
                    No match on this ladder. You can enter a name above without linking a profile.
                  </p>
                )}
                {!error &&
                  !loading &&
                  results.map((row) => (
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2 border-b border-line py-2 text-left text-sm hover:text-amber"
                      key={row[1]}
                      onClick={() => {
                        change({
                          name: publicName(row),
                          country: row[3]?.length === 2 ? row[3] : undefined,
                          profile: row[1],
                        });
                        show(false);
                        query("");
                      }}
                    >
                      <CountryFlag code={row[3]} />
                      <bdi className="min-w-0 flex-1 break-words">{publicName(row)}</bdi>
                      <span className="text-[13px] text-pewter">
                        #{row[1]} · {row[4]} Elo
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </>
        ))}
    </div>
  );
}

const labels = {
  pending: "Awaiting organizer review",
  accepted: "Entry accepted",
  declined: "Entry declined",
  withdrawn: "Entry withdrawn",
};

type Props = {
  tournament: TournamentRecord;
  initial: "receipt" | "apply";
  saved: string;
  active: boolean;
  dismiss: () => void;
  remember: (value: string) => boolean;
};

export function EntryDialog({ tournament: t, initial, saved, active, dismiss, remember }: Props) {
  const [mode, setMode] = useState(initial);
  const [name, setName] = useState("");
  const size = t.teamSize ?? 1;
  const team = size > 1;
  const [players, setPlayers] = useState<Applicant[]>(() => Array.from({ length: size }, () => ({ name: "" })));
  const [consent, setConsent] = useState(false);
  const [working, busy] = useState(false);
  const [key, setKey] = useState(saved);
  const [storage, warn] = useState(false);
  const [receipt, read] = useState<EntryReceipt>();
  const [error, setError] = useState("");
  const [copied, mark] = useState(false);
  const [confirm, ask] = useState(false);
  const [lookup, load] = useState(initial === "receipt" && saved ? saved : "");
  const save = useRef(remember);
  useEffect(() => {
    save.current = remember;
  }, [remember]);
  const result = useRef<HTMLHeadingElement>(null);
  const token = useRef("");
  const endpoint = signupPath(t.slug);
  useEffect(() => {
    if (!lookup || mode !== "receipt") return;
    const controller = new AbortController();
    busy(true);
    fetch(endpoint, { headers: { [entryHeader]: lookup }, cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) throw Error(data.message || "Couldn’t read this registration.");
        read(data);
        setError("");
        warn(!save.current(lookup));
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || "Couldn’t load your entry.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          busy(false);
          load("");
        }
      });
    return () => controller.abort();
    // Only an explicit lookup can issue a request. Typing a key must never submit it.
  }, [lookup, endpoint, mode]);
  useEffect(() => {
    if (receipt) result.current?.focus();
  }, [receipt]);

  async function send(withdraw = false) {
    if (working) return;
    busy(true);
    setError("");
    try {
      const application: Application = {
        players: players.map((p) => ({ ...p, name: p.name.trim() })),
        game: t.game,
        ...(team && { team: name.trim() }),
      };
      if (!withdraw) {
        if (!consent || !active)
          throw Error("Check that registration is open and agree to share the public roster details.");
        const issue = registrationConflict(t, [application]);
        if (issue) throw Error(issue);
        token.current ||= secureKey();
        warn(!remember(token.current));
      }
      const code = withdraw ? key : token.current;
      const response = await fetch(endpoint, {
        method: withdraw ? "DELETE" : "POST",
        headers: { [entryHeader]: code, "Content-Type": "application/json" },
        body: withdraw ? undefined : JSON.stringify({ application, stamp: t.updatedAt, consent }),
      });
      const reply = await response.json();
      if (!response.ok) {
        if (!withdraw && response.status >= 400 && response.status < 500) remember("");
        throw Error(reply.details?.[0]?.message || reply.message || "Couldn’t save your entry.");
      }
      setMode("receipt");
      read(reply);
      ask(false);
      setKey(code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy(false);
    }
  }
  function newEntry() {
    setMode("apply");
    setKey("");
    read(undefined);
    mark(false);
    token.current = "";
    ask(false);
    setConsent(false);
    setError("");
    warn(false);
  }
  return (
    <Modal
      title={mode === "receipt" ? "My entry" : team ? "Register a team" : "Register to play"}
      onClose={() => {
        if (!working) dismiss();
      }}
    >
      <div>
        <h3 className="break-words">{t.name}</h3>
        {t.registration && (
          <p className="st-hint">Deadline · {utcMatchDate(new Date(t.registration.deadline))}</p>
        )}
        {t.registration?.instructions && (
          <p className="mt-2 text-sm leading-6 break-words whitespace-pre-line">
            {t.registration.instructions}
          </p>
        )}
      </div>
      {mode === "apply" &&
        (active ? (
          <form
            className="st-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <p className="st-hint">
              Use only public gamer tags. Leave out email addresses and contact details.{" "}
              {t.game === "aoe2" && "Linking a ranked profile is optional."}
            </p>
            {team && (
              <Text
                label="Team name"
                value={name}
                onChange={setName}
                maxLength={80}
                required
                autoComplete="off"
              />
            )}
            {players.map((player, i) => (
              <EntryPlayer
                key={i}
                label={team ? (i === 0 ? "Captain" : "Player " + (i + 1)) : "Player name"}
                value={player}
                change={(p) => setPlayers(players.map((v, j) => (i === j ? p : v)))}
                team={team}
                aoe={t.game === "aoe2"}
              />
            ))}
            <label className="flex items-start gap-2.5 text-sm leading-6">
              <input
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-amber"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {team ? "I have permission from everyone on this team. " : ""}I agree to share these names and any
              linked profiles and country flags with the organizer and publish them on the roster if accepted.
            </label>
            <button
              className="st-button st-primary"
              type="submit"
              disabled={working || !consent || players.some((p) => !p.name.trim()) || (team && !name.trim())}
            >
              {working ? "Submitting…" : "Submit registration"}
            </button>
            <p className="st-hint">
              Return here to check the decision or withdraw a pending entry. The organizer confirms places.
            </p>
          </form>
        ) : (
          <p className="st-warning">Registration is closed.</p>
        ))}
      {mode === "receipt" && !receipt && (
        <form
          className="st-stack"
          onSubmit={(e) => {
            e.preventDefault();
            load(key);
          }}
        >
          <Text
            label="Private registration key"
            type="password"
            autoComplete="off"
            value={key}
            maxLength={64}
            onChange={(value) => setKey(value.trim())}
            disabled={working}
            hint="Use the key saved when you applied."
          />
          <button
            className="st-button st-primary"
            type="submit"
            disabled={working || !/^[0-9a-f]{64}$/.test(key)}
          >
            {working ? "Checking…" : "Check entry"}
          </button>
          {active && (
            <button className="st-link self-start" type="button" onClick={newEntry} disabled={working}>
              Start a new entry
            </button>
          )}
        </form>
      )}
      {receipt && (
        <>
          <div className="st-notice text-sm">
            <h3 ref={result} tabIndex={-1} className="focus:outline-none">
              {labels[receipt.status]}
            </h3>
            <p className="mt-1 text-[13px] text-pewter">
              {utcMatchDate(new Date(receipt.decidedAt || receipt.createdAt))}
            </p>
            {receipt.status === "pending" && (
              <p className="mt-2 leading-6">
                This request is private. Return to this page to check the decision. You can withdraw until the
                organizer accepts or declines it.
              </p>
            )}
            {receipt.status === "accepted" && (
              <p className="mt-2">
                See the published roster for changes. Contact the organizer if you need to withdraw.
              </p>
            )}
          </div>
          {receipt.status === "pending" && (
            <>
              <p className={storage ? "st-warning" : "st-hint"}>
                {storage
                  ? "Storage is unavailable. Save this private key now to manage your entry."
                  : "Your private key is saved on this browser. Keep a copy to check or withdraw your entry from another device."}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="st-input !w-auto flex-1"
                  aria-label="Your registration key"
                  value={key}
                  type="password"
                  autoComplete="off"
                  readOnly
                  onFocus={(e) => e.target.select()}
                />
                <button
                  type="button"
                  className="st-button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(key);
                      mark(true);
                    } catch {
                      setError("Clipboard access is unavailable. Use Show key to copy it manually.");
                    }
                  }}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? "Copied" : "Copy key"}
                </button>
              </div>
              <details>
                <summary className="text-sm text-pewter">Show key</summary>
                <code className="mt-2 block select-all text-sm break-all">{key}</code>
              </details>
              {confirm ? (
                <div className="st-notice st-stack">
                  <p className="text-sm">
                    Withdraw this registration and remove the submitted names from the review queue?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="st-button" disabled={working} onClick={() => ask(false)}>
                      Keep entry
                    </button>
                    <button
                      type="button"
                      className="st-button"
                      disabled={working}
                      onClick={() => void send(true)}
                    >
                      Confirm withdrawal
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-between gap-2">
                  <button className="st-button" disabled={working} onClick={() => load(key)}>
                    <RefreshCw size={15} />
                    Check status
                  </button>
                  <button className="st-link" disabled={working} onClick={() => ask(true)}>
                    Withdraw entry
                  </button>
                </div>
              )}
            </>
          )}
          {receipt.status === "withdrawn" && active && (
            <button className="st-button" type="button" onClick={newEntry}>
              Register again
            </button>
          )}
          <button type="button" className="st-button st-primary" disabled={working} onClick={dismiss}>
            Done
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="st-error">
          {error}
        </p>
      )}
    </Modal>
  );
}
