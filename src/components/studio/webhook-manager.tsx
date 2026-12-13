"use client";

import { useEffect, useState } from "react";
import { Check, Clipboard, KeyRound, Trash2 } from "lucide-react";
import { GAME_LIST, GAMES } from "@/lib/games";
import type { GameSlug, WebhookRecord } from "@/lib/types";
import { Choice, Text, Toggle, date } from "./fields";

const events = [
  ["tournament.created", "Tournament created"],
  ["tournament.updated", "Tournament updated"],
  ["match.score_updated", "Match score updated"],
] as const;
const gameOptions = [["", "All games"] as const, ...GAME_LIST.map((game) => [game.slug, game.name] as const)];
const api = "/api/v1/webhooks";
const storage = (id: string) => "openbracket:subscription:" + id;
function saved(id: string) {
  try {
    return localStorage.getItem(storage(id)) || "";
  } catch {
    return "";
  }
}

export function WebhookManager() {
  const [url, setUrl] = useState("");
  const [game, setGame] = useState<string>("");
  const [selected, choose] = useState<string[]>([events[0][0]]);
  const [rows, load] = useState<WebhookRecord[]>();
  const [busy, work] = useState(false);
  const [error, warn] = useState("");
  const [message, tell] = useState("");
  const [remove, setRemove] = useState("");
  const [credential, setCredential] = useState("");
  const [newKey, setNewKey] = useState<{ id: string; key: string; stored: boolean }>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(api, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) load(data.webhooks);
      })
      .catch(() => {
        if (!controller.signal.aborted) warn("Couldn’t load subscriptions. Reload to try again.");
      });
    return () => controller.abort();
  }, []);

  async function save(id?: string) {
    if (busy) return;
    work(true);
    warn("");
    tell("");
    try {
      const response = id
        ? await fetch(api + "/" + id, {
            method: "DELETE",
            headers: { "X-OpenBracket-Edit-Key": credential.trim() },
          })
        : await fetch(api, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: url.trim(), events: selected, gameFilter: game || null }),
          });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Couldn’t update this subscription.");
      if (id) {
        try {
          localStorage.removeItem(storage(id));
        } catch {
          /* Optional local copy. */
        }
        load((prev) => prev?.filter((item) => item.id !== id));
        if (newKey?.id === id) setNewKey(undefined);
        tell("Subscription removed.");
        setCredential("");
        setRemove("");
      } else {
        const { webhook, managementKey } = result;
        let stored = false;
        try {
          localStorage.setItem(storage(webhook.id), managementKey);
          stored = true;
        } catch {
          /* Offer a manual copy. */
        }
        setNewKey({ id: webhook.id, key: managementKey, stored });
        setCopied(false);
        load((prev) => [{ ...webhook, url: new URL(webhook.url).origin }, ...(prev ?? [])]);
        setUrl("");
        choose([events[0][0]]);
        setGame("");
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Couldn’t update subscriptions.");
    } finally {
      work(false);
    }
  }
  return (
    <section className="org-columns">
      <div className="min-w-0">
        <h2 className="org-title">Webhook subscriptions</h2>
        <p className="org-copy">
          Send tournament updates to your own service. Only the destination host and event filters appear in the
          directory.
        </p>
        {message && (
          <p role="status" className="my-4 text-sm text-emerald">
            {message}
          </p>
        )}
        {newKey && (
          <div role="status" className="st-block st-stack my-5 text-sm">
            <h3 className="flex items-center gap-2 font-semibold">
              <KeyRound size={17} className="text-amber" />
              Subscription created
            </h3>
            <p>
              Save the management key to remove this webhook later.{" "}
              {newKey.stored ? "This browser saved a copy." : "This browser couldn’t save it."}
            </p>
            <p className="text-xs text-pewter">Subscription {newKey.id.slice(0, 8)}</p>
            <code className="select-all break-all">{newKey.key}</code>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="st-button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(newKey.key);
                    setCopied(true);
                  } catch {
                    warn("Select the key above to copy it.");
                  }
                }}
              >
                {copied ? <Check size={16} /> : <Clipboard size={16} />}
                {copied ? "Copied" : "Copy key"}
              </button>
              <button type="button" className="st-link" onClick={() => setNewKey(undefined)}>
                Hide key
              </button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="st-error my-4">
            {error}
          </p>
        )}
        {!rows && !error && (
          <p role="status" className="org-copy">
            Loading subscriptions…
          </p>
        )}
        {!rows?.length && rows && <div className="org-empty mt-6">No subscriptions yet.</div>}
        {rows?.map((item) => (
          <div key={item.id} className="border-b border-line py-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 break-all font-semibold">{new URL(item.url).host}</h3>
              <span className="font-mono text-xs text-pewter">{item.id.slice(0, 8)}</span>
            </div>
            <p className="org-copy">
              {item.gameFilter ? GAMES[item.gameFilter as GameSlug]?.shortName : "All games"} ·{" "}
              {date(item.createdAt)} · {item.active ? "Active" : "Paused"}
            </p>
            <p className="org-copy">
              {item.events.map((v) => events.find(([key]) => v === key)?.[1] || v).join(" · ")}
            </p>
            {remove === item.id ? (
              <div className="st-block mt-3">
                <Text
                  label="Management key"
                  value={credential}
                  onChange={setCredential}
                  type="password"
                  autoComplete="off"
                  maxLength={64}
                  hint="Removing this subscription stops deliveries to this destination."
                />
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busy || !credential.trim()}
                    className="st-button"
                    onClick={() => save(item.id)}
                  >
                    Confirm removal
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="st-link"
                    onClick={() => {
                      setRemove("");
                      setCredential("");
                      warn("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="st-link mt-2 min-h-9"
                disabled={busy}
                onClick={() => {
                  setRemove(item.id);
                  setCredential(saved(item.id));
                  warn("");
                }}
              >
                <Trash2 size={15} />
                Remove {saved(item.id) ? "subscription" : "with key"}
              </button>
            )}
          </div>
        ))}
      </div>
      <form
        className="org-tile st-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2 className="org-subtitle">Connect a service</h2>
        <Text
          label="Endpoint URL"
          type="url"
          required
          maxLength={2048}
          value={url}
          onChange={setUrl}
          autoComplete="off"
          placeholder="https://…"
          hint="Use an HTTPS endpoint you control."
        />
        <Choice label="Game" options={gameOptions} value={game} onChange={setGame} />
        <fieldset className="flex min-w-0 flex-col">
          <legend className="mb-1 text-sm font-medium">Events</legend>
          {events.map(([id, label]) => (
            <Toggle
              key={id}
              label={label}
              checked={selected.includes(id)}
              onChange={(on) => choose((prev) => (on ? [...prev, id] : prev.filter((key) => key !== id)))}
            />
          ))}
        </fieldset>
        <button
          className="st-button st-primary"
          disabled={busy || !rows || !url.trim() || !selected.length || !!newKey}
        >
          {busy ? "Saving…" : "Register webhook"}
        </button>
        {newKey && <p className="st-hint">Save and hide the current key before adding another subscription.</p>}
        <a className="st-link self-start" href="/api-docs#webhooks">
          Read the delivery guide →
        </a>
      </form>
    </section>
  );
}
