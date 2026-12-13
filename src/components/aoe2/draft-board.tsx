"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  ClipboardList,
  Link2,
  Redo2,
  RotateCcw,
  Settings2,
  Undo2,
} from "lucide-react";
import tree from "@/content/aoe2/civilizations.json";
import { boardPath, guideSteps } from "@/lib/aoe2/match-rules";
import { mapSlugFromName } from "@/lib/maps";
import { searchText } from "@/lib/aoe2/calendar";
import {
  choices,
  eventDraft,
  fingerprint,
  fragment,
  mapPlan,
  played,
  practice,
  readSequence,
  textSummary,
  turns,
  type Board,
  type Step,
  type Side,
} from "@/lib/aoe2/veto";
import { MapThumbnail } from "../ui/map-thumbnail";
import { PageHead } from "./elements";
import { SearchBox } from "./directory";
import "./draft-board.css";

const Setup = dynamic(() => import("./draft-setup").then((m) => m.DraftSetup), {
  loading: () => <p role="status">Opening setup…</p>,
});
const focus = new Map(tree.rows.map((c) => [c.name, c.focus]));
const sides = ["A", "B"] as const;
const actionName = (action: "pick" | "ban") => (action === "ban" ? "Ban" : "Pick");
const noun = (pool: "maps" | "civilizations") => (pool === "maps" ? "map" : "civilization");
type Session = { board: Board; history: number[]; cursor: number };
const initial = (board: Board, history: number[] = []): Session => ({ board, history, cursor: history.length });

async function load(url: URL, signal: AbortSignal): Promise<Board> {
  const event = url.searchParams.get("event");
  if (event === null) return practice(url.searchParams);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(event) || event.length > 96)
    throw Error("The tournament address is invalid.");
  const match = url.searchParams.get("match") ?? undefined;
  const response = await fetch("/api/v1/tournaments/" + event, { signal, cache: "no-store" });
  if (!response.ok)
    throw Error(
      response.status === 404
        ? "This event is no longer available."
        : "Couldn’t load the published draw. Try again.",
    );
  const t = await response.json();
  if (t.slug !== event) throw Error("The requested event doesn’t match the published draw.");
  return eventDraft(t, match);
}

function SideSummary({ b, side, active, steps }: { b: Board; side: Side; active?: Side; steps: Step[] }) {
  const relevant = steps.filter((step) => step.side === side);
  const picks = relevant.filter((step) => step.action === "pick");
  const bans = relevant.filter((step) => step.action === "ban");
  return (
    <section
      aria-label={b.names[side] + " choices"}
      className="pick-side"
      data-side={side}
      data-active={active === side}
    >
      <h3 className="pick-name">{b.names[side]}</h3>
      <p className="mt-1 text-[13px] text-pewter">
        {picks.length} {picks.length === 1 ? "pick" : "picks"} · {bans.length}{" "}
        {bans.length === 1 ? "ban" : "bans"}
      </p>
      {!!picks.length && (
        <p className="mt-2 text-sm leading-6 text-chalk">{picks.map((s) => s.name).join(" · ")}</p>
      )}
      {!!bans.length && (
        <p className="mt-1 text-[13px] leading-5 text-pewter">
          <span className="sr-only">Banned </span>
          <s>{bans.map((s) => s.name).join(" · ")}</s>
        </p>
      )}
    </section>
  );
}

function Summary({ b, steps, active }: { b: Board; steps: Step[]; active?: Side }) {
  const maps = mapPlan(b, steps);
  return (
    <aside aria-label="Draft summary" className="pick-summary">
      <div className="grid min-w-0 grid-cols-2 gap-2.5">
        {sides.map((side) => (
          <SideSummary key={side} b={b} side={side} steps={steps} active={active} />
        ))}
      </div>
      {b.rules.maps !== "See event rules" && (
        <div className="border-t border-line pt-4">
          <h3 className="mb-2 text-sm font-semibold">Map order</h3>
          <ol className="grid gap-1">
            {Array.from({ length: b.games }, (_, i) => (
              <li className="flex items-center gap-3 py-1 text-[14px]" key={i}>
                <span className="shrink-0 font-mono text-xs text-pewter">
                  G{String(i + 1).padStart(2, "0")}
                </span>
                <span className={"min-w-0 [overflow-wrap:anywhere] " + (!maps[i] ? "text-pewter" : "")}>
                  {maps[i] ?? "Open"}
                </span>
                {i === 0 && b.rules.opener && <span className="ml-auto text-xs text-pewter">Fixed</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
      {!!steps.length && (
        <details className="group border-t border-line pt-1.5">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
            Turn history · {steps.length}
            <ChevronDown size={16} className="group-open:rotate-180" aria-hidden />
          </summary>
          <ol className="space-y-2 text-[13px] leading-5">
            {steps.map((s, i) => (
              <li key={i}>
                <span className="mr-2 font-mono text-pewter">{i + 1}</span>
                <b data-side={s.side} className="pick-name">
                  {b.names[s.side]}
                </b>
                {" " + (s.action === "ban" ? "banned" : "picked") + " " + s.name}
              </li>
            ))}
          </ol>
        </details>
      )}
    </aside>
  );
}

function ErrorState({ problem, reset }: { problem: string; reset?: string }) {
  return (
    <p
      role="alert"
      className="my-4 flex flex-wrap items-center gap-4 rounded-lg border border-line p-4 text-sm"
    >
      {problem}
      <a className="more-link" href={reset || boardPath}>
        {reset ? "Start a fresh board" : "Open a practice draft"}
      </a>
      <button className="quiet-link" onClick={() => location.reload()}>
        Retry
      </button>
    </p>
  );
}

export function DraftBoard() {
  const [session, set] = useState<Session>();
  const [error, warn] = useState<{ problem: string; reset?: string }>();
  const [setup, configure] = useState(false);
  const [query, search] = useState("");
  const [message, notify] = useState("");
  const [manual, write] = useState("");
  const [reset, ask] = useState(false);
  const [review, inspect] = useState(false);
  const current = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let controller: AbortController;
    function open() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const url = new URL(location.href);
      set(undefined);
      warn(undefined);
      clear();
      configure(false);
      load(url, signal)
        .then((b) => {
          if (signal.aborted) return;
          try {
            set(initial(b, readSequence(b, url.hash)));
          } catch (e) {
            warn({ problem: (e as Error).message, reset: b.url });
          }
        })
        .catch((e) => {
          if (!signal.aborted) warn({ problem: e.message || "Unable to load the draw." });
        });
    }
    open();
    window.addEventListener("hashchange", open);
    return () => {
      controller.abort();
      window.removeEventListener("hashchange", open);
    };
  }, []);

  function clear() {
    inspect(false);
    search("");
    notify("");
    write("");
    ask(false);
  }
  function commit(value: Session, focusTurn = false) {
    clear();
    set(value);
    const hash = fragment(value.board, value.history.slice(0, value.cursor));
    window.history.replaceState(window.history.state, "", value.board.url + hash);
    if (focusTurn)
      requestAnimationFrame(() => {
        const node = current.current;
        if (!node) return;
        node.focus({ preventScroll: true });
        if (node.getBoundingClientRect().top < 80) node.scrollIntoView({ block: "start" });
      });
  }
  if (!session)
    return (
      <>
        <PageHead title="Draft board">Choose maps and civilizations for your series.</PageHead>
        {error ? (
          <ErrorState {...error} />
        ) : (
          <p role="status" className="text-sm text-pewter">
            Opening the draft…
          </p>
        )}
      </>
    );
  const { board: b, cursor, history } = session;
  const plan = turns(b),
    next = plan[cursor],
    sequence = history.slice(0, cursor);
  const steps = played(b, sequence);
  const used = new Map(steps.filter((s) => s.pool === next?.pool).map((s) => [s.id, s]));
  const completed = !next;
  const last = steps.at(-1);
  const pool = next?.pool;
  const rows = next
    ? choices(b, pool)
        .map((name, id) => ({ name, id }))
        .filter(({ name }) =>
          searchText(name + (pool === "maps" ? "" : " " + (focus.get(name) ?? ""))).includes(searchText(query)),
        )
    : [];
  const short =
    b.size +
    "v" +
    b.size +
    " · " +
    (b.all ? "All " : "Up to ") +
    b.games +
    (b.games === 1 ? " game" : " games");
  const link = () => new URL(b.url + fragment(b, sequence), location.origin).href;
  async function copy(summary = false) {
    const text = summary ? textSummary(b, steps) + "\n" + link() : link();
    write("");
    try {
      await navigator.clipboard.writeText(text);
      notify(
        summary
          ? "Summary copied."
          : completed
            ? "Draft link copied."
            : "Turn link copied. Send the link privately to the next player.",
      );
    } catch {
      write(text);
      notify("Select and copy the text below.");
    }
  }
  return (
    <div className="pick-board">
      <PageHead
        title="Draft board"
        back={b.event ? ["/tournaments/" + b.event + "#maps-rules", b.title] : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            {!b.event && (
              <button className="control" onClick={() => configure(true)}>
                <Settings2 size={16} aria-hidden />
                Setup
              </button>
            )}
            <button className="control primary" onClick={() => copy()}>
              <Link2 size={16} aria-hidden />
              {completed ? "Copy draft link" : "Copy turn link"}
            </button>
          </div>
        }
      >
        <span className="mr-2">
          {b.event ? b.match || "Tournament settings" : "Practice"} · {short}
        </span>
        {!b.event && (
          <a className="quiet-link" href="/games/aoe2/maps">
            Build a pool →
          </a>
        )}
      </PageHead>
      {setup && (
        <Setup
          key={fingerprint(b)}
          initial={b}
          close={() => configure(false)}
          apply={(board) => {
            if (cursor && !window.confirm("Start a new board and clear these picks?")) return;
            configure(false);
            commit(initial(board), true);
          }}
        />
      )}
      {message && (
        <p className="mb-3 text-sm text-amber" role="status">
          {message}
        </p>
      )}
      {manual && (
        <textarea
          className="control mb-3 w-full"
          aria-label="Draft to share"
          readOnly
          rows={manual.includes("\n") ? 7 : 2}
          value={manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div className="pick-layout" data-active={!!next}>
        <section className="min-w-0" aria-label="Make a selection">
          <div className="pick-controls flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="min-w-0 flex-[1_1_180px]" role="status" aria-atomic="true">
              <p className="mb-1 text-[13px] text-pewter">
                {next ? "Turn " + (cursor + 1) + " of " + plan.length : cursor + " choices recorded"}
                {next?.game && " · Game " + next.game}
              </p>
              <h2 className="pick-heading" tabIndex={-1} ref={current}>
                {next && last && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="text-sm text-pewter [overflow-wrap:anywhere]">
                      <span className="pick-name" data-side={last.side}>
                        {b.names[last.side]}
                      </span>
                      {" " + (last.action === "ban" ? "banned" : "picked") + " "}
                      <strong className="font-medium text-chalk">{last.name}</strong>
                    </p>
                    <button
                      type="button"
                      className="more-link pick-review"
                      onClick={() => inspect(!review)}
                      aria-expanded={review}
                      aria-controls="compact-summary"
                    >
                      {review ? "Hide summary" : "Review picks"}
                      <ChevronDown className={review ? "rotate-180" : ""} size={14} aria-hidden />
                    </button>
                    <div className="pick-review w-full" id="compact-summary" hidden={!review}>
                      {review && <Summary b={b} steps={steps} active={next.side} />}
                    </div>
                  </div>
                )}
                {next ? (
                  <>
                    <span className="pick-name" data-side={next.side}>
                      {b.names[next.side]}
                    </span>
                    {" " + (next.action === "ban" ? "bans" : "picks") + " a " + noun(pool)}
                  </>
                ) : (
                  "Draft complete"
                )}
              </h2>
            </div>
            <div className="flex shrink-0 gap-1" role="group" aria-label="Turn controls">
              <button
                type="button"
                className="control"
                disabled={!cursor}
                aria-label="Undo last turn"
                title="Undo"
                onClick={() => commit({ ...session, cursor: cursor - 1 })}
              >
                <Undo2 size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="control"
                disabled={cursor === history.length}
                aria-label="Redo turn"
                title="Redo"
                onClick={() => commit({ ...session, cursor: cursor + 1 })}
              >
                <Redo2 size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="control"
                disabled={!cursor}
                aria-label="Reset draft"
                title="Reset"
                onClick={() => ask(!reset)}
              >
                <RotateCcw size={16} aria-hidden />
              </button>
            </div>
          </div>
          <div className="my-4 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
            <div
              className="h-full bg-amber"
              style={{ width: plan.length ? (100 * cursor) / plan.length + "%" : "100%" }}
            />
          </div>
          {reset && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-line p-3 text-sm">
              Clear every choice?
              <button type="button" className="control" onClick={() => commit(initial(b), true)}>
                Start over
              </button>
              <button type="button" className="quiet-link" onClick={() => ask(false)}>
                Cancel
              </button>
            </div>
          )}
          {next ? (
            <>
              {b.rules.opener && (
                <p className="mb-3 text-sm text-pewter">
                  Game 1 is fixed on <b className="text-chalk">{b.rules.opener}</b>.
                </p>
              )}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                {!cursor && (
                  <p className="max-w-[35rem] flex-[1_1_290px] text-sm leading-6 text-pewter">
                    Pass the screen or copy a link after each turn. Links save a snapshot of your choices.
                  </p>
                )}
                {(pool === "civilizations" || b.maps.length > 12) && (
                  <SearchBox
                    label={pool === "maps" ? "Find a map" : "Find a civilization or specialty"}
                    placeholder={pool === "maps" ? "Find a map" : "Find a civilization"}
                    value={query}
                    onChange={search}
                  />
                )}
              </div>
              <div className="pick-grid" data-pool={pool}>
                {rows.map(({ name, id }) => {
                  const usedBy = used.get(id);
                  const fixed = pool === "maps" && b.rules.opener === name;
                  const info = usedBy
                    ? (usedBy.action === "ban" ? "Banned" : "Picked") + " · " + b.names[usedBy.side]
                    : fixed
                      ? "Game 1"
                      : null;
                  return (
                    <button
                      key={pool + id}
                      type="button"
                      className="pick-option"
                      disabled={!!info}
                      aria-label={
                        info
                          ? name + " · " + info
                          : pool === "maps"
                            ? actionName(next.action) + " " + name
                            : undefined
                      }
                      onClick={() =>
                        commit({ ...session, history: [...sequence, id], cursor: cursor + 1 }, true)
                      }
                    >
                      {pool === "maps" && (
                        <MapThumbnail
                          slug={mapSlugFromName(name)}
                          game="aoe2"
                          name={name}
                          className="aspect-[8/5] w-full bg-elevated"
                        />
                      )}
                      <span className="pick-caption">
                        {!info && pool === "civilizations" && (
                          <span className="sr-only">{actionName(next.action)} </span>
                        )}
                        <strong className="block font-semibold">{name}</strong>{" "}
                        {info ? (
                          <span className="pick-tag" data-side={usedBy?.side}>
                            {usedBy?.action === "ban" ? (
                              <Ban size={13} aria-hidden />
                            ) : (
                              <Check size={14} aria-hidden />
                            )}
                            {info}
                          </span>
                        ) : pool === "civilizations" ? (
                          <span className="mt-1 block text-[12px] leading-4 text-pewter">
                            {focus.get(name)}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              {!rows.length && (
                <p className="text-sm text-pewter">
                  Nothing found.{" "}
                  <button className="more-link" onClick={() => search("")}>
                    Clear search
                  </button>
                </p>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <p className="text-sm leading-6 text-pewter">
                Check the selection together before starting play. This board records no match results.
              </p>
              <button type="button" className="control" onClick={() => copy(true)}>
                <ClipboardList size={16} aria-hidden />
                Copy summary
              </button>
              <div className="whitespace-pre-line rounded-lg border border-line bg-surface p-4 text-sm leading-7 [overflow-wrap:anywhere]">
                {textSummary(b, steps)}
              </div>
              {b.event && (
                <a className="more-link" href={"/tournaments/" + b.event + "#maps-rules"}>
                  Check the lobby settings →
                </a>
              )}
            </div>
          )}
        </section>
        <Summary b={b} steps={steps} active={next?.side} />
      </div>
      <details className="mt-7 border-t border-line py-4">
        <summary className="cursor-pointer text-sm font-medium">How this draft works</summary>
        <ul className="mt-3 max-w-3xl list-disc space-y-2 pl-5 text-sm text-pewter">
          {guideSteps(b.rules, b.size).map((step) => (
            <li key={step}>{step}</li>
          ))}
          <li>
            Links are snapshots. They don’t sync. Anyone with a link can continue a copy. Both sides should
            confirm the final draft.
          </li>
        </ul>
      </details>
    </div>
  );
}
