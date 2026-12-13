"use client";

import { useMemo, useState } from "react";
import { LockKeyhole, Shuffle } from "lucide-react";
import { isTeam } from "@/lib/lineups";
import { boardFor, ladderDate, modeChoices } from "@/lib/aoe2/ladder";
import { seedPreview, shuffledOrder, type SeedBasis } from "@/lib/studio/seeding";
import { useLeaderboard } from "@/components/aoe2/use-leaderboard";
import { Choice, date, NumberField } from "./fields";
import type { Competitor } from "@/lib/aoe2/catalog";
import type { Participant, TournamentInput } from "@/lib/types";

export function SeedTools({
  data,
  players,
  asOf,
  offline,
  apply,
}: {
  data: TournamentInput;
  players: Competitor[];
  asOf?: string;
  offline: boolean;
  apply: (people: Participant[]) => void;
}) {
  const teams = isTeam(data);
  const roster = data.participants,
    count = roster.length;
  const [basis, choose] = useState<SeedBasis>("shuffle");
  const [mode, setMode] = useState(teams ? "rm_team" : "rm_1v1");
  const [permutation, shuffle] = useState(() => shuffledOrder(count));
  const [held, protect] = useState(0);
  const [limit, show] = useState(40);
  const valid = Number.isInteger(held) && held >= 0 && held < count;
  const rated = basis === "elo" || basis === "ladder";
  const methods: [SeedBasis, string][] = [
    ["shuffle", "Random draw"],
    ["list", "Current list order"],
  ];
  if (data.game === "aoe2") methods.push(["elo", "Tournament Elo"], ["ladder", "DE ladder rating"]);
  const board = boardFor(mode);
  const { rows, loading, error, full, retry } = useLeaderboard(board, basis === "ladder");
  const ratings = useMemo(() => {
    if (basis === "elo")
      return new Map(players.flatMap((p) => (p.rank != null && p.elo != null ? [[p.id, p.elo] as const] : [])));
    if (basis === "ladder" && full) return new Map(rows.map((row) => [row[1], row[4]]));
    return undefined;
  }, [basis, full, players, rows]);
  const ready = basis === "ladder" ? full : basis !== "elo" || !!players.length;
  const preview =
    valid && ready && permutation.length === count
      ? seedPreview(roster, { basis, ratings, permutation, protectedCount: held, teamSize: data.teamSize })
      : [];
  const scored = preview.filter((row) => !row.locked && row.rating != null).length;
  const unrated = preview.length - scored - held;
  return (
    <>
      <p className="text-sm text-pewter">
        Preview new seeds for {count} {teams ? "teams" : "players"}. Protected places follow the current numeric
        seeds, then list order.
      </p>
      <div className="st-two">
        <Choice label="Seeding method" value={basis} options={methods} onChange={choose} />
        <NumberField
          label="Protect top seeds"
          min={0}
          max={count - 1}
          value={held}
          onChange={protect}
          error={!valid ? "Choose 0 to " + (count - 1) + "." : undefined}
        />
      </div>
      {basis === "shuffle" && (
        <button className="st-link self-start" onClick={() => shuffle(shuffledOrder(count))}>
          <Shuffle size={16} aria-hidden />
          Shuffle again
        </button>
      )}
      {basis === "ladder" && (
        <Choice label="Rating ladder" value={mode} options={modeChoices} onChange={setMode} />
      )}
      {rated && (
        <p className="st-hint">
          {basis === "ladder"
            ? "AoE II Companion · " + date(ladderDate) + ". "
            : "Active tournament ratings" + (asOf ? " · " + date(asOf) : "") + ". "}
          {teams
            ? "Teams use the average of all starters, excluding substitutes. Every starter needs a rating. "
            : ""}
          Only linked {basis === "elo" ? "tournament profiles" : "DE accounts"} on this list qualify. Ties and
          unranked entries keep their relative seed order.
        </p>
      )}
      {basis === "elo" && offline ? (
        <p className="st-error" role="alert">
          The tournament directory is offline. Try a different method.
        </p>
      ) : basis === "ladder" && error ? (
        <p className="st-error" role="alert">
          Couldn’t load the ladder.{" "}
          <button className="st-link" onClick={retry}>
            Try again
          </button>
        </p>
      ) : loading || !ready ? (
        <p role="status">Loading ratings…</p>
      ) : null}
      {preview.length > 0 && (
        <>
          {rated && (
            <p role="status" className="text-sm text-pewter">
              {scored} rated · {unrated} unranked · {held} protected
              {unrated > 0 && (
                <span className="mt-1 block text-amber">
                  {scored
                    ? "Unranked entries come last. Check the preview before applying."
                    : "No available ratings for the unprotected entries. Choose another method or link a profile."}
                </span>
              )}
            </p>
          )}
          <table className="st-seed-preview">
            <caption className="sr-only">Proposed seeding</caption>
            <thead>
              <tr>
                <th>New</th>
                <th>{teams ? "Team" : "Player"}</th>
                {rated && <th>Rating</th>}
                <th>Old</th>
              </tr>
            </thead>
            <tbody>
              {preview.slice(0, limit).map(({ entry, rating, previous, locked }, i) => (
                <tr key={entry.id + "-" + i}>
                  <td>{i + 1}</td>
                  <th scope="row">
                    {locked && (
                      <LockKeyhole size={13} className="mr-1 inline text-amber" aria-label="Protected" />
                    )}
                    {entry.name}
                  </th>
                  {rated && <td>{rating == null ? "—" : Math.round(rating)}</td>}
                  <td>{previous || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {preview.length > limit && (
            <button className="st-link" onClick={() => show((n) => n + 80)}>
              Show more seeds
            </button>
          )}
        </>
      )}
      {data.bracket.length > 0 && (
        <p className="text-sm text-amber">
          The current draw, schedule and scores stay in place until you rebuild the draw.
        </p>
      )}
      <div className="st-guide-actions">
        <span className="st-hint">
          {held > 0 && valid ? "Top " + held + " protected" : "Undo is available after applying."}
        </span>
        <button
          className="st-button st-primary"
          disabled={!preview.length || (rated && !scored)}
          onClick={() => apply(preview.map((row) => row.entry))}
        >
          Apply seeds
        </button>
      </div>
    </>
  );
}
