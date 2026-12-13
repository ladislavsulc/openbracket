"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, UserPlus } from "lucide-react";
import { registrationState } from "@/lib/registration";
import { isTeam } from "@/lib/lineups";
import { utcMatchDate } from "@/lib/utc";
import type { TournamentRecord } from "@/lib/types";

const EntryDialog = dynamic(() => import("./entry-dialog").then((mod) => mod.EntryDialog), {
  loading: () => (
    <span className="text-sm" role="status">
      Opening registration…
    </span>
  ),
});

function host(url: string) {
  try {
    const target = new URL(url);
    if (target.protocol === "https:" && !target.username && !target.password) return target.host;
  } catch {
    /* A preview can contain an unfinished URL. */
  }
}

const action =
  "inline-flex min-h-11 items-center gap-2 rounded-md bg-amber px-4 py-2 text-sm font-bold text-ground hover:brightness-110";

export function RegistrationBanner({
  tournament: t,
  preview,
}: {
  tournament: TournamentRecord;
  preview: boolean;
}) {
  const signup = t.registration;
  const local = "openbracket:registration:v1:" + t.id;
  const [dialog, open] = useState<"apply" | "receipt" | null>(null);
  const [key, setKey] = useState("");
  const [now, setTime] = useState<number>();
  const until = Date.parse(signup?.deadline || "");
  useEffect(() => {
    try {
      setKey(!preview ? (localStorage.getItem(local) ?? "") : "");
    } catch {
      /* Can still enter a key. */
    }
    if (!signup) return;
    let timer: number;
    function tick() {
      const current = Date.now();
      setTime(current);
      window.clearTimeout(timer);
      if (current < until) timer = window.setTimeout(tick, Math.min(2147483647, until - current + 50));
    }
    tick();
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", tick);
    };
  }, [signup, until, preview, local]);
  const state = now == null ? "off" : registrationState(t, now);
  const active = state === "open";
  if (!signup && !key) return null;
  const name = isTeam(t) ? "Register a team" : "Register to play";
  const domain = signup?.mode === "external" && host(signup.url);
  const own = signup?.mode === "openbracket";
  return (
    <section
      id="register"
      className="mt-5 scroll-mt-24 border-t border-white/15 pt-5"
      aria-label="Tournament registration"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 text-sm">
          <h2 className={"font-semibold " + (active ? "text-emerald" : "text-chalk")}>
            {active
              ? "Registration open"
              : state === "full"
                ? "Field full"
                : state === "closed"
                  ? "Registration closed"
                  : "Registration"}
          </h2>
          {signup && Number.isFinite(until) && (
            <p className="mt-1 text-[13px] text-pewter">
              Deadline · <time dateTime={signup.deadline}>{utcMatchDate(new Date(until))}</time>
            </p>
          )}
          {signup?.instructions && (
            <p className="mt-2 leading-6 break-words whitespace-pre-line">{signup.instructions}</p>
          )}
        </div>
        {(own || active || key) && (
          <div className="flex max-w-full flex-wrap items-center gap-4">
            {!preview && (key || own) && (
              <button
                className={
                  key && own ? action : "min-h-11 text-sm font-semibold text-amber underline underline-offset-4"
                }
                onClick={(e) => {
                  e.currentTarget.focus();
                  open("receipt");
                }}
              >
                {key ? "My entry" : "Check entry"}
              </button>
            )}
            {active &&
              !(own && key) &&
              (preview ? (
                <span className={action}>{name}</span>
              ) : own ? (
                <button
                  className={action}
                  onClick={(e) => {
                    e.currentTarget.focus();
                    open("apply");
                  }}
                >
                  <UserPlus size={16} aria-hidden />
                  {name}
                </button>
              ) : signup?.mode === "external" && domain ? (
                <a
                  target="_blank"
                  rel="noreferrer nofollow ugc"
                  className={action + " max-w-full break-all"}
                  href={signup.url}
                >
                  {name} on {domain}
                  <ArrowUpRight size={17} className="shrink-0" aria-hidden />
                </a>
              ) : null)}
          </div>
        )}
      </div>
      {dialog && (
        <EntryDialog
          tournament={t}
          initial={dialog}
          saved={key}
          active={active && own}
          dismiss={() => open(null)}
          remember={(value) => {
            setKey(value);
            try {
              if (value) localStorage.setItem(local, value);
              else localStorage.removeItem(local);
              return localStorage.getItem(local) === (value || null);
            } catch {
              return false;
            }
          }}
        />
      )}
    </section>
  );
}
