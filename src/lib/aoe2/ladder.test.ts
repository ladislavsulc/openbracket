import {
  linkedBoard,
  accountsByElo,
  accountsByProfile,
  activeAccounts,
  accountConflict,
  accountDate,
} from "./accounts";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { boardFor, boardLink, boards, filterBoard, ladderDate, ladderProfiles, type LadderRow } from "./ladder";
import { profilePath, rankedId } from "./identity";
import { localIndex } from "./local";
import { enrichTournamentEntrants } from "../tournament-enrichment";
import { blank } from "../studio/draft";
import type { TournamentRecord } from "../types";

describe("ranked ladder integrity", () => {
  it("uses only reviewed IDs, with separate values for every linked mode", () => {
    expect(accountDate).toBe(ladderDate);
    expect(accountsByElo.size).toEqual(activeAccounts.length);
    expect(accountsByProfile.size).toEqual(activeAccounts.length);
    expect(accountsByProfile.get(199325)?.id).toBe(28);
    expect(accountConflict(28, 199325)).toBe(false);
    expect(accountConflict(28, 197964)).toBe(true);
    expect(accountConflict(undefined, 199325)).toBe(true);
    expect(accountConflict(28, undefined)).toBe(false);
    for (const board of boards) {
      const bytes = readFileSync("public/aoe2/ladder/" + board.mode + ".bin");
      const rows = JSON.parse(gunzipSync(bytes).toString()).rows as LadderRow[];
      const linked = linkedBoard(board.mode);
      expect(linked).toEqual(rows.filter((row) => accountsByProfile.has(row[1])));
      for (const row of activeAccounts) {
        const mode = row.boards!.find((m) => m.mode === board.mode);
        if (!mode) continue;
        const { rank, rating, peak, wins, losses, streak, last } = mode;
        const [position, id, handle, , ...stats] = rows[rank - 1];
        expect([position, id, handle, ...stats]).toEqual([
          rank,
          row.profile,
          row.name,
          rating,
          peak,
          wins,
          losses,
          streak,
          last,
        ]);
      }
    }
  });

  it("verifies every CDN board, unique ranks, projected fields and distinct account total", () => {
    const ids = new Set<number>();
    for (const board of boards) {
      expect(board.mode).toMatch(/^(rm|dm|ew)_(team|1v1)(_console)?$/);
      const bytes = readFileSync("public/aoe2/ladder/" + board.mode + ".bin");
      expect(createHash("sha256").update(bytes).digest("hex").slice(0, 16)).toBe(board.digest);
      const data = JSON.parse(gunzipSync(bytes).toString());
      const rows = data.rows as LadderRow[];
      expect(data.mode).toBe(board.mode);
      expect(data.date).toBe(ladderDate);
      expect(rows.slice(0, 25)).toEqual(board.first);
      expect(rows.length).toBe(board.count);
      expect(new Set(rows.map((r) => r[1])).size).toBe(board.count);
      expect(
        rows.every(
          (row, i) =>
            row.length === 10 &&
            row[0] === i + 1 &&
            row[1] > 0 &&
            !/\S+@\S+\.\S+|https?:\/\/|(?:\d[ -]?){10}/i.test(row[2]) &&
            (!row[3] || board.countries.includes(row[3])) &&
            row[4] <= row[5] &&
            row[6] >= 0 &&
            row[7] >= 0 &&
            row[9] <= data.date,
        ),
      ).toBe(true);
      for (const row of rows) ids.add(row[1]);
    }
    expect(ids.size).toBe(ladderProfiles);
    expect(boardFor("../../arbitrary").mode).toBe("rm_1v1");
  });

  it("prioritizes exact handles and IDs, preserves duplicate names and never mutates source order", () => {
    const samples: LadderRow[] = [
      [1, 10, "Herald", "CZ", 1300, 1300, 100, 25, -2, "2024-01-01"],
      [2, 11, "VIT | Hera", "CA", 1200, 1210, 13, 49, 1, ladderDate],
      [3, 12, "VIT | Hera", "CZ", 1100, 1450, 80, 60, 3, ladderDate],
    ];
    expect(filterBoard(samples, { q: "hera" }).map((r) => r[1])).toEqual([11, 12, 10]);
    expect(filterBoard(samples, { q: "#12" })).toEqual([samples[2]]);
    expect(filterBoard(samples, { sort: "peak", country: "cz" })).toEqual([samples[2], samples[0]]);
    expect(filterBoard(samples, { recent: "7", sort: "win" })).toEqual([samples[2], samples[1]]);
    expect(samples.map((r) => r[0])).toEqual([1, 2, 3]);
  });

  it("never attributes a linked account to a tournament player with the same handle", () => {
    const profileUrl = boardLink("rm_team", 124);
    expect(rankedId(profileUrl)).toBe(124);
    expect(rankedId(profileUrl + "&another=1")).toBeUndefined();
    expect(profilePath("Hera", "aoe2", profileUrl)).toBe(profileUrl);
    const tournament = {
      ...blank(),
      slug: "test-open",
      game: "aoe2",
      participants: [
        { id: "de-124", name: "Hera", profileUrl, confirmed: true },
        { id: "elo-19", name: "Yo", profileUrl: "/games/aoe2/players/19", confirmed: true },
      ],
      bracket: [
        {
          id: "F",
          title: "Final",
          matches: [
            {
              id: "1",
              status: "completed",
              entrantA: { label: "Hera", score: 2, winner: true },
              entrantB: { label: "Yo", score: 1 },
            },
          ],
        },
      ],
    } as TournamentRecord;
    const index = localIndex([tournament]);
    expect(index.events[0].entrants).toEqual([19]);
    expect(index.matches).toEqual([]);
    const enriched = enrichTournamentEntrants(tournament, [
      { slug: "hera", name: "Hera", country: "CA", game: "aoe2", team: "Team", avatarUrl: "/p.jpg" },
    ]);
    expect(enriched.participants[0]).toEqual(tournament.participants[0]);
    expect(enriched.bracket[0].matches[0].entrantA.country).toBeUndefined();
  });
});
