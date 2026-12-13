"use client";

import { ArrowLeftRight, ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { day, HUB, searchText } from "@/lib/aoe2/calendar";
import { archiveProfile } from "@/lib/aoe2/identity";
import { seriesTotals, signed, type Match } from "@/lib/aoe2/series";
import { SearchBox } from "./directory";
import { ScoreCover, ScoreToggle, usePreferences } from "./follow-controls";
import { PlayerFace } from "./elements";

function Player({ player, won, reverse }: { player: Match["left"]; won: boolean; reverse?: boolean }) {
  return (
    <span
      className={
        "flex min-w-0 items-center gap-2 " +
        (reverse ? "flex-row-reverse text-right " : "") +
        (won ? "font-semibold text-chalk" : "text-pewter")
      }
    >
      <span className="hidden sm:inline-flex">
        <PlayerFace player={player} size={29} />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{player.name}</span>
      {won && <span className="sr-only">won</span>}
    </span>
  );
}

function SideInfo({ side }: { side: Match["left"] }) {
  return (
    <div className="min-w-0">
      <a href={side.href ?? archiveProfile(side.id)} className="more-link [overflow-wrap:anywhere]">
        {side.name} <ChevronRight className="shrink-0" size={14} />
      </a>
      {side.rating != null && (
        <p className="text-[13px] text-pewter tabular-nums">
          {side.rating} Elo
          {side.change != null && (
            <>
              {" "}
              <span className={side.change > 0 ? "text-emerald" : "text-pewter"}>({signed(side.change)})</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function Result({ match, tournament, hidden }: { match: Match; tournament: boolean; hidden: boolean }) {
  const [revealed, setRevealed] = useState(false);
  const covered = hidden && !revealed;
  const { left, right, winner, date, stage, bestOf, decision } = match;
  const round = [stage, bestOf && (match.playAll ? "All " : "Bo") + bestOf].filter(Boolean).join(" · ");
  const stageLabel = tournament ? round || "Series" : [match.event, round].filter(Boolean).join(" · ");
  const summary = left.name + " vs " + right.name + " · " + stageLabel + " · Series details";
  return (
    <details className="group border-b border-line" onToggle={(e) => setRevealed(e.currentTarget.open)}>
      <summary
        title={summary}
        className="block list-none py-3.5 text-sm focus-visible:-outline-offset-2 hover:bg-white/[.025] [&::-webkit-details-marker]:hidden"
      >
        <span className="grid gap-2">
          <span className="flex items-start justify-between gap-2 text-[12.5px] leading-5 text-pewter">
            <span className="flex-1 [overflow-wrap:anywhere]">
              {match.origin && (
                <span className={match.origin === "community" ? "text-pewter" : "text-ice"}>
                  {match.origin === "community" ? "Community" : "Verified organizer"} ·{" "}
                </span>
              )}
              {tournament ? round || "Series" : match.event}
              {!tournament && round && <span className="hidden lg:inline"> · {round}</span>}
            </span>
            {date ? (
              <time dateTime={date}>{day(date)}</time>
            ) : (
              match.season && <span>{match.season} season</span>
            )}
            <ChevronDown className="mt-0.5 shrink-0 group-open:rotate-180" size={15} aria-hidden />
          </span>
          <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4 sm:text-[15px]">
            <Player player={left} won={!covered && winner === left.id} reverse />
            {covered ? (
              <span className="rounded-md border border-line bg-elevated px-2 py-1 text-center text-[12px] font-medium text-amber">
                Reveal score
              </span>
            ) : (
              <span className="inline-flex min-w-[72px] items-center justify-center gap-2 rounded-md border border-line bg-surface px-2 py-1 font-mono font-semibold tabular-nums">
                <span className={winner === left.id ? "text-amber" : "text-pewter"}>
                  {match.unscored ? "–" : left.score}
                </span>
                <span className="text-xs text-meta">–</span>
                <span className={winner === right.id ? "text-amber" : "text-pewter"}>
                  {match.unscored ? "–" : right.score}
                </span>
              </span>
            )}
            <Player player={right} won={!covered && winner === right.id} />
          </span>
          {!covered && decision && (
            <span className="text-center text-xs text-pewter">
              {decision === "forfeit" ? "Forfeit" : decision === "admin" ? "Admin decision" : "Decision"}
              {winner ? " · " + (winner === left.id ? left.name : right.name) + " won" : ""}
            </span>
          )}
          {!covered && !winner && !decision && (
            <span className="text-center text-xs text-pewter">
              {match.playAll && left.score === right.score
                ? "Draw"
                : left.score === right.score && left.score > 0
                  ? "Level score · No winner recorded"
                  : "No winner recorded"}
            </span>
          )}
        </span>
      </summary>
      <div className="mb-3 rounded-lg bg-surface px-4 py-3 text-sm">
        {!tournament && (
          <a className="more-link" href={match.href + (match.matchId ? "#results/" + match.matchId : "")}>
            {match.event}
            {round && " · " + round} <ChevronRight className="shrink-0" size={14} />
          </a>
        )}
        {left.rating != null && <p className="my-1 text-[13px] text-pewter">Pre-series rating and change</p>}
        <div className="grid grid-cols-2 gap-3">
          <SideInfo side={left} />
          <SideInfo side={right} />
        </div>
        {left.id > 0 && right.id > 0 && (
          <a className="more-link mt-2" href={HUB + "/players/compare?a=" + left.id + "&b=" + right.id}>
            <ArrowLeftRight size={16} aria-hidden />
            Compare players
          </a>
        )}
      </div>
    </details>
  );
}

export function WinBar({ matches }: { matches: Match[] }) {
  const first = matches[0];
  if (!first) return null;
  const totals = seriesTotals(matches, first.left.id);
  const known = totals.wins + totals.losses;
  if (!known) return null;
  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-amber [overflow-wrap:anywhere]">
          {first.left.name} <strong className="ml-1 font-mono text-lg">{totals.wins}</strong>
        </span>
        <span className="table-label shrink-0">Series won</span>
        <span className="text-right text-ice [overflow-wrap:anywhere]">
          <strong className="mr-1 font-mono text-lg">{totals.losses}</strong> {first.right.name}
        </span>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-sm bg-ice" aria-hidden>
        <div className="bg-amber" style={{ width: (100 * totals.wins) / known + "%" }} />
      </div>
      <p className="mt-2 text-center text-[13px] text-pewter">
        {totals.gamesWon} – {totals.gamesLost} in games
        {totals.decisions > 0 && " · " + totals.decisions + " series by decision"}
        {totals.unresolved > 0 && " · " + totals.unresolved + " without a winner"}
      </p>
    </div>
  );
}

export function SeriesList({
  matches,
  context,
  title = "Series results",
  hideToggle = false,
}: {
  matches: Match[];
  context: "player" | "tournament" | "compare" | "feed";
  title?: string;
  hideToggle?: boolean;
}) {
  const { data } = usePreferences();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(context === "feed" ? 25 : 8);
  const results = useMemo(() => {
    const tokens = query.split(/\s+/).map(searchText).filter(Boolean);
    if (!tokens.length) return matches;
    return matches.filter((m) => {
      const field = searchText([m.left.name, m.right.name, m.event, m.stage, m.date ?? m.season].join(" "));
      return tokens.every((token) => field.includes(token));
    });
  }, [query, matches]);
  if (!matches.length) return null;
  return (
    <section>
      {context !== "compare" && context !== "feed" && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line pb-3">
          <h2 className="section-title">
            {title}{" "}
            <span className="ml-1 font-sans text-sm font-medium tracking-normal text-pewter">
              {results.length}
            </span>
          </h2>
          {!hideToggle && <ScoreToggle />}
          {matches.length > 8 && (
            <div className="w-full lg:w-64">
              <SearchBox
                label={context === "tournament" ? "Filter players or rounds" : "Filter opponent, event or year"}
                placeholder={context === "player" ? "Opponent, event or year" : "Player or round"}
                value={query}
                onChange={(q) => {
                  setQuery(q);
                  setLimit(8);
                }}
              />
            </div>
          )}
        </div>
      )}
      {context === "compare" && (
        <>
          <div className="mt-3">
            <ScoreToggle />
          </div>
          <ScoreCover label="head to head">
            <WinBar matches={matches} />
          </ScoreCover>
        </>
      )}
      <div className={data ? undefined : "ob-score-pending"}>
        {!results.length && (
          <p className="py-4 text-sm text-pewter" role="status">
            No matching series.
          </p>
        )}
        {results.slice(0, limit).map((match, index) => (
          <Result
            hidden={!!data?.hideScores}
            key={[
              !!data?.hideScores,
              match.href,
              match.left.id,
              match.right.id,
              match.date,
              match.stage,
              index,
            ].join("/")}
            match={match}
            tournament={context === "tournament"}
          />
        ))}
      </div>
      {results.length > limit && (
        <button className="control mt-4" type="button" onClick={() => setLimit((prev) => prev + 20)}>
          Show {Math.min(20, results.length - limit)} more series
        </button>
      )}
    </section>
  );
}
