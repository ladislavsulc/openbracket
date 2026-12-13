"use client";

import { Eye, EyeOff, Star } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import {
  changeFollow,
  initialPreferences,
  preferenceKey,
  readPreferences,
  type Preference,
} from "@/lib/aoe2/follow";

let preferences: Preference | null = null;
let saved = true;
const subscribers = new Set<() => void>();
function load() {
  if (preferences) return preferences;
  try {
    const text = localStorage.getItem(preferenceKey);
    preferences = text ? readPreferences(text) : initialPreferences;
  } catch {
    preferences = initialPreferences;
    saved = false;
  }
  return preferences;
}
const signal = () => subscribers.forEach((fn) => fn());
function storage(event: StorageEvent) {
  if (event.key === preferenceKey || event.key === null) {
    preferences = null;
    saved = true;
    signal();
  }
}
function subscribe(fn: () => void) {
  if (!subscribers.size) window.addEventListener("storage", storage);
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
    if (!subscribers.size) window.removeEventListener("storage", storage);
  };
}
const onServer = () => null;
export function usePreferences() {
  const data = useSyncExternalStore(subscribe, load, onServer);
  return { data, saved: data === null || saved };
}

export function savePreferences(value: Preference) {
  preferences = value;
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(value));
    saved = true;
  } catch {
    saved = false;
  }
  signal();
  return saved;
}

export function setFollowing(keys: string[], followed: boolean) {
  return savePreferences(changeFollow(load(), keys, followed));
}

export function Follow({ keys, name, compact }: { keys: string[]; name: string; compact?: boolean }) {
  const { data } = usePreferences();
  const active = !!data && keys.some((key) => data.follows.includes(key));
  const [message, setMessage] = useState("");
  return (
    <div className="relative flex max-w-full flex-wrap items-center gap-1">
      <button
        className={"follow-button " + (compact ? "short" : "")}
        disabled={!data}
        type="button"
        aria-pressed={active}
        aria-label={(active ? "Following " : "Follow ") + name}
        title={active ? "Unfollow " + name : "Follow " + name}
        onClick={() => {
          try {
            setMessage(setFollowing(keys, !active) ? "" : "Storage unavailable. Saved for this page only.");
          } catch (error) {
            setMessage((error as Error).message);
          }
        }}
      >
        <Star aria-hidden size={16} fill={active ? "currentColor" : "none"} />
        {!compact && (active ? "Following" : "Follow")}
      </button>
      {message && (
        <span role="alert" className="basis-full text-xs text-pewter">
          {message}
        </span>
      )}
    </div>
  );
}

export function ScoreToggle() {
  const { data, saved } = usePreferences();
  const hidden = data?.hideScores;
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        className="follow-button"
        disabled={!data}
        onClick={() => {
          if (data) savePreferences({ ...data, hideScores: !data.hideScores });
        }}
        title="Remember this preference for AoE2 series and brackets on this device"
      >
        {hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
        {hidden ? "Show scores" : "Hide scores"}
      </button>
      {!saved && (
        <span className="text-xs text-pewter" role="status">
          Saved on this page only.
        </span>
      )}
    </div>
  );
}

export function ScoreCover({ children, label }: { children: ReactNode; label: string }) {
  const { data } = usePreferences();
  if (data?.hideScores) return <Reveal label={label}>{children}</Reveal>;
  return <div className={data ? "contents" : "ob-score-pending"}>{children}</div>;
}

function Reveal({ children, label }: { children: ReactNode; label: string }) {
  const [once, setOnce] = useState(false);
  if (!once)
    return (
      <button type="button" className="follow-button my-3" onClick={() => setOnce(true)}>
        <Eye aria-hidden size={16} /> Reveal {label}
      </button>
    );
  return <>{children}</>;
}
