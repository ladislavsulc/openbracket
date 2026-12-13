"use client";

import { ChevronRight } from "lucide-react";
import { countryBoard, type LocalBoard } from "@/lib/aoe2/countries";
import { boardFor, boardLink, publicName, ladderDate, rankedSource } from "@/lib/aoe2/ladder";
import { number } from "@/lib/aoe2/calendar";
import { Choice, useFilters } from "./directory";
import { SectionHead, Source } from "./elements";

export function CountryLadders({ boards, code }: { boards: LocalBoard[]; code: string }) {
  const { values, change } = useFilters({ mode: "" });
  const board = boards.find((b) => b.mode === values.mode) ?? boards[0];
  if (!board) return null;
  const href = countryBoard(code, board.mode);
  return (
    <section id="country-ladders" className="scroll-mt-24" aria-label="Ranked matchmaking">
      <SectionHead title="Ranked ladders" />
      <div className="my-3 flex flex-wrap items-center gap-2">
        <Choice
          label="Matchmaking ladder"
          options={boards.map((b) => [b.mode, boardFor(b.mode).label])}
          value={board.mode}
          onChange={(mode) => change({ mode })}
        />
        <a className="more-link text-sm" href={href}>
          {number(board.count)} {board.count === 1 ? "account" : "accounts"} →
        </a>
      </div>
      <div
        className="grid grid-cols-[4.25rem_1fr_4.25rem_1rem] items-center gap-1 border-b border-line pb-2"
        aria-hidden
      >
        <span className="table-label">World</span>
        <span className="table-label">Account</span>
        <span className="table-label text-right">Rating</span>
      </div>
      {board.first.map((row) => (
        <a
          href={boardLink(board.mode, row[1])}
          key={row[1]}
          className="row-link grid grid-cols-[4.25rem_1fr_4.25rem_1rem] items-center gap-1 py-2 text-sm tabular-nums"
        >
          <span className="text-pewter">
            <span className="sr-only">World rank </span>#{number(row[0])}
          </span>
          <div className="min-w-0">
            <bdi className="row-title [overflow-wrap:anywhere]">{publicName(row)}</bdi>
            <p className="mt-0.5 text-xs text-pewter">DE #{row[1]}</p>
          </div>
          <span className="text-right font-mono text-amber">
            <span className="sr-only">Rating </span>
            {row[4]}
          </span>
          <ChevronRight className="text-pewter" size={15} aria-hidden />
        </a>
      ))}
      <p className="mt-3 mb-2 text-[13px] leading-5 text-pewter">
        Active accounts on this ladder. Players can use several accounts or share a handle.
      </p>
      <Source date={ladderDate} href={rankedSource}>
        AoE II Companion
      </Source>
    </section>
  );
}
