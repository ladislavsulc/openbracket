"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  ClipboardList,
  LogOut,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserPlus,
} from "lucide-react";
import { utcMatchDate, validStart } from "@/lib/utc";
import { formatSeries } from "@/lib/series-details";
import { editPath, practiceLink } from "@/lib/studio/policy";
import { storedKey } from "@/lib/studio/storage";
import {
  deskPath,
  eventOpen,
  fixtureList,
  playable,
  scoreApi,
  type Result,
  type ScoreSession,
} from "@/lib/studio/scoring";
import { searchText } from "@/lib/aoe2/calendar";
import { CountryFlag } from "@/components/ui/country-flag";
import { Choice, Text } from "./fields";
import { connect, scoreMessage, type ScoreAuth } from "./score-connection";
import "./studio.css";
import "./score-desk.css";

const waiting = () => (
  <div className="st-notice mt-3" role="status">
    Opening score tools…
  </div>
);
const Passes = dynamic(() => import("./score-passes").then((m) => m.Passes), { loading: waiting });
const ScoreEntry = dynamic(() => import("./score-entry").then((m) => m.ScoreEntry), { loading: waiting });
const valid = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 96;
const choices = [
  ["score", "Scorekeeper key"],
  ["owner", "Tournament edit key"],
  ["reviewer", "Reviewer key"],
] as const;
type Login = { auth: ScoreAuth; session: ScoreSession };

function Access({
  initial,
  onOpen,
  message,
}: {
  initial: string;
  onOpen: (value: Login) => void;
  message: string;
}) {
  const [event, change] = useState(initial);
  const [key, assign] = useState("");
  const [kind, pick] = useState<ScoreAuth["kind"]>("score");
  const [busy, work] = useState(false);
  const [error, warn] = useState(message);
  return (
    <section className="desk-auth">
      <div className="mb-6">
        <h2 className="font-display text-[25px] leading-tight font-bold">Report match scores</h2>
        <p className="mt-2 text-sm leading-6 text-pewter">
          Use the address and key provided by the organizer. We keep this sign-in in memory until you leave the
          desk.
        </p>
      </div>
      <form
        className="st-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const slug = event
            .trim()
            .replace(/^https?:\/\/[^/]+\//, "")
            .replace(/^\/?tournaments\//, "")
            .split(/[?#]/)[0]
            .replace(/\/$/, "");
          if (!valid(slug)) {
            warn("Use the tournament slug or a public tournament URL.");
            return;
          }
          const auth = { kind, key: key.trim() };
          work(true);
          warn("");
          try {
            const session = await connect<ScoreSession>(scoreApi(slug), auth);
            history.replaceState(null, "", deskPath(slug));
            onOpen({ session, auth });
          } catch (error) {
            warn(scoreMessage(error));
          } finally {
            work(false);
          }
        }}
      >
        <Text
          label="Tournament address"
          placeholder="spring-cup-2027"
          value={event}
          onChange={change}
          maxLength={260}
          required
          autoComplete="off"
        />
        <Choice
          label="Access type"
          value={kind}
          onChange={(value) => {
            pick(value);
            assign("");
          }}
          options={choices}
        />
        <Text
          label={choices.find(([id]) => id === kind)![1]}
          value={key}
          type="password"
          autoComplete="off"
          maxLength={512}
          onChange={assign}
          required
        />
        {error && (
          <p className="st-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="st-button st-primary" disabled={busy || !key.trim() || !event.trim()}>
          <ShieldCheck size={17} /> {busy ? "Checking…" : "Open score desk"}
        </button>
      </form>
      <a href={practiceLink} className="st-link mt-5">
        <Trophy size={16} aria-hidden /> Practice scoring without a key
      </a>
    </section>
  );
}

function Matches({ login, signOut }: { login: Login; signOut: () => void }) {
  const { auth } = login;
  const [session, set] = useState(login.session);
  const { tournament: t, pass } = session;
  const [busy, work] = useState(false);
  const [warning, warn] = useState("");
  const [message, info] = useState("");
  const [selected, choose] = useState<string>();
  const [managing, manage] = useState(false);
  const [search, showSearch] = useState(false);
  const [q, query] = useState("");
  const [filter, pick] = useState("");
  const [limit, extend] = useState(24);
  const [round, restrict] = useState("");
  const rows = fixtureList(t).filter((row) => !pass?.matchId || pass.matchId === row.match.id);
  const active = rows.find((r) => r.match.id === selected);
  const open = eventOpen(t);
  const status = (row: (typeof rows)[number]) =>
    row.match.status === "completed"
      ? "finished"
      : !playable(row.match)
        ? "waiting"
        : row.match.status === "live"
          ? "live"
          : "ready";
  const categories = ["live", "ready", "waiting", "finished"] as const;
  const counts = categories.map((value) => rows.filter((r) => status(r) === value).length);
  const labels = { live: "Live", ready: "Ready", waiting: "Waiting", finished: "Final" };
  const terms = q.trim().split(/\s+/).map(searchText);
  const visible = rows.filter(
    (row) =>
      (!filter || status(row) === filter) &&
      (!round || row.match.roundId === round) &&
      terms.every((term) =>
        [row.round, row.match.group, row.match.id, row.match.entrantA.label, row.match.entrantB.label].some(
          (value) => value && searchText(value).includes(term),
        ),
      ),
  );
  visible.sort(
    (a, b) =>
      categories.indexOf(status(a)) - categories.indexOf(status(b)) ||
      (a.match.scheduledAt || "z").localeCompare(b.match.scheduledAt || "z"),
  );
  const reset = () => {
    query("");
    pick("");
    restrict("");
    extend(24);
  };
  const reload = async () => {
    work(true);
    info("");
    warn("");
    try {
      const current = await connect<ScoreSession>(scoreApi(t.slug), auth);
      set(current);
      if (!current.tournament.bracket.some((r) => r.id === round)) restrict("");
      info("Using the latest published draw.");
    } catch (reason) {
      warn(scoreMessage(reason));
    } finally {
      work(false);
    }
  };
  const publish = (latest: ScoreSession, result?: Result) => {
    set(latest);
    warn("");
    if (!result) return;
    choose(undefined);
    const row = rows.find((r) => r.match.id === result.matchId);
    if (!row) return;
    const m = row.match;
    info(
      (result.status === "completed" ? "Final" : "Live") +
        " · " +
        m.entrantA.label +
        " " +
        result.a +
        "–" +
        result.b +
        " " +
        m.entrantB.label +
        " published.",
    );
    if (filter === "ready" || (filter === "live" && result.status === "completed")) pick("");
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="font-display text-[23px] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
            {t.name}
          </h2>
          <p className="mt-1 text-[13px] leading-5 text-pewter">
            {pass ? (
              <>
                {pass.label} · {pass.matchId ? "One match" : "All matches"} · Until{" "}
                {utcMatchDate(new Date(pass.expiresAt))}
              </>
            ) : (
              "Organizer access · Published draw"
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!pass && (
            <button className="st-button" type="button" disabled={busy} onClick={() => manage(true)}>
              <UserPlus size={16} /> Scorekeepers
            </button>
          )}
          <button className="st-button" type="button" disabled={busy} onClick={reload}>
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>
      {warning && (
        <p role="alert" className="st-warning mt-3">
          {warning}
        </p>
      )}
      {message && (
        <div role="status" className="st-notice mt-4 text-sm">
          <Check size={18} className="shrink-0 text-emerald" />
          <span className="min-w-0 break-words">{message}</span>
        </div>
      )}
      {!open && <div className="st-warning mt-5">This event is {t.status}. Scores are read-only.</div>}
      {!pass?.matchId && rows.length > 1 && (
        <>
          <div className="desk-filters" role="group" aria-label="Filter by match status">
            {categories.map((id, i) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                disabled={!counts[i] && filter !== id}
                onClick={() => {
                  pick(id === filter ? "" : id);
                  extend(24);
                }}
              >
                <span>{labels[id]}</span>
                <b>{counts[i]}</b>
              </button>
            ))}
          </div>
          <button
            className="st-link min-h-8 sm:hidden!"
            aria-expanded={search}
            aria-controls="desk-controls"
            onClick={() => showSearch(!search)}
          >
            {search ? "Hide search" : "Find a match or round"}{" "}
            <ChevronRight className={search ? "rotate-90" : ""} size={15} />
          </button>
          <div className="desk-search" data-open={search} id="desk-controls">
            <Text
              type="search"
              autoComplete="off"
              label="Find a match"
              value={q}
              placeholder="Name, group or ID"
              onChange={(value) => {
                query(value);
                extend(24);
              }}
            />
            <Choice
              label="Round"
              value={round}
              onChange={(value) => {
                restrict(value);
                extend(24);
              }}
              options={[["", "All rounds"], ...t.bracket.map((r) => [r.id, r.title] as const)]}
            />
          </div>
        </>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[19px] font-bold">
          {visible.length} {visible.length === 1 ? "match" : "matches"}
        </h3>
        {(filter || round || q) && (
          <button className="st-link min-h-8" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {visible.slice(0, limit).map((row) => {
          const { match: m } = row;
          const state = status(row);
          const available = open && playable(m);
          const details = (
            <>
              <div className="flex items-start justify-between gap-3 text-[13px] text-pewter">
                <span className="min-w-0 break-words">
                  {row.round}
                  {m.group ? " · " + m.group : ""} · {formatSeries(m)}
                </span>
                <span
                  data-live={state === "live"}
                  className="inline-flex items-center gap-1 font-semibold data-[live=true]:text-emerald"
                >
                  {state === "live" && <Radio size={15} />}
                  {labels[state]}
                </span>
              </div>
              {[m.entrantA, m.entrantB].map((side, i) => (
                <div key={i} className="flex items-center justify-between gap-2.5 text-[16px] font-semibold">
                  {side.country && <CountryFlag code={side.country} />}
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{side.label}</span>
                  <b
                    className={
                      "font-display text-[22px] leading-none tabular-nums" + (side.winner ? " text-amber" : "")
                    }
                  >
                    {side.score ?? "–"}
                  </b>
                </div>
              ))}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[13px] text-pewter">
                <span className="min-w-0 break-words">
                  {m.id}
                  {validStart(m.scheduledAt) && " · " + utcMatchDate(new Date(m.scheduledAt!))}
                </span>
                {available ? (
                  <span className="st-link">
                    {state === "live" ? "Update score" : "Score match"} <ChevronRight size={14} />
                  </span>
                ) : state === "waiting" ? (
                  "Awaiting opponents"
                ) : null}
              </div>
            </>
          );
          return available ? (
            <button
              className="desk-match"
              key={m.id}
              disabled={busy}
              onClick={() => {
                choose(m.id);
                warn("");
                info("");
              }}
            >
              {details}
            </button>
          ) : (
            <article className="desk-match" key={m.id}>
              {details}
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <div className="st-empty mt-3">
          <ClipboardList size={23} aria-hidden />
          <p>
            {rows.length ? "No matches fit this filter." : "No matches are available in the published draw."}
          </p>
          {rows.length > 0 && (
            <button className="st-link" onClick={reset}>
              Show all matches
            </button>
          )}
        </div>
      )}
      {visible.length > limit && (
        <button className="st-button mt-4" onClick={() => extend(limit + 24)}>
          Show more matches
        </button>
      )}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <a className="st-link min-h-9" href={"/tournaments/" + t.slug} target="_blank" rel="noreferrer">
          View public page <ArrowUpRight size={16} />
        </a>
        {!pass && (
          <a className="st-link min-h-9" href={editPath(t.slug)}>
            Edit in Studio <ChevronRight size={14} />
          </a>
        )}
        <button className="st-button" onClick={signOut}>
          <LogOut size={15} /> Leave desk
        </button>
      </div>
      {managing && !pass && <Passes t={t} auth={auth} onClose={() => manage(false)} />}
      {active && (
        <ScoreEntry t={t} auth={auth} fixture={active} onClose={() => choose(undefined)} onChanged={publish} />
      )}
    </>
  );
}

export function ScoreDesk() {
  const [event, choose] = useState("");
  const [login, authorize] = useState<Login>();
  const [busy, work] = useState(true);
  const [message, warn] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const slug = new URLSearchParams(location.search).get("event");
    if (!slug || !valid(slug)) {
      work(false);
      return;
    }
    choose(slug);
    const key = storedKey(slug);
    if (!key) {
      work(false);
      return;
    }
    const controller = new AbortController();
    const auth: ScoreAuth = { kind: "owner", key };
    connect<ScoreSession>(scoreApi(slug), auth, "GET", undefined, controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) authorize({ auth, session });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          warn("The saved key could not open this desk. Check the tournament and use a current key.");
      })
      .finally(() => {
        if (!controller.signal.aborted) work(false);
      });
    return () => controller.abort();
  }, []);
  const reload = (data?: Login) => {
    authorize(data);
    warn("");
    if (data) choose(data.session.tournament.slug);
    heading.current?.focus();
  };
  return (
    <div className="site-width st-shell">
      <div className="mx-auto max-w-[960px]">
        <a className="st-link mb-2 min-h-8" href="/organizers">
          <ArrowLeft size={15} /> Organizer workspace
        </a>
        <div className="st-toolbar mb-5">
          <h1 className="outline-none" ref={heading} tabIndex={-1}>
            Score desk
          </h1>
        </div>
        {busy ? (
          waiting()
        ) : login ? (
          <Matches login={login} signOut={() => reload()} />
        ) : (
          <Access initial={event} message={message} onOpen={reload} />
        )}
      </div>
    </div>
  );
}
