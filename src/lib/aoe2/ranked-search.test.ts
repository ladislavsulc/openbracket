import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import index from "@/content/aoe2/ranked-search.json";
import { boards, ladderProfiles, ladderDate, type LadderRow, filterBoard } from "./ladder";
import { lookupQuery, lookupSlots, shardCount } from "./ranked-keys.mjs";
import { matchAccounts, type IndexRow } from "./ranked-search";

describe("cross-ladder search", () => {
  it("finds every active DE ID with all of its current modes, ranks and ratings", () => {
    expect(index.total).toBe(ladderProfiles);
    expect(index.date).toBe(ladderDate);
    expect(index.modes).toEqual(boards.map((b) => b.mode));
    expect(index.parts.length).toBe(shardCount);
    const members = new Map<number, IndexRow>();
    for (const [mode, board] of boards.entries()) {
      const { rows } = JSON.parse(
        gunzipSync(readFileSync("public/aoe2/ladder/" + board.mode + ".bin")).toString(),
      ) as { rows: LadderRow[] };
      for (const [rank, id, name, country, rating] of rows) {
        const row = members.get(id) ?? [id, name, country, []];
        row[3].push([mode, rank, rating]);
        members.set(id, row);
      }
    }
    const expected = new Map<number, Set<number>>();
    for (const [id, handle] of members.values()) expected.set(id, new Set(lookupSlots(id, handle)));
    for (const [i, digest] of index.parts.entries()) {
      const bytes = readFileSync("public/aoe2/search/" + i + ".bin");
      expect(createHash("sha256").update(bytes).digest("hex").slice(0, 16)).toBe(digest);
      expect(bytes.length).toBeLessThan(512 * 1024);
      const data = JSON.parse(gunzipSync(bytes).toString()) as {
        date: string;
        index: number;
        rows: IndexRow[];
      };
      expect(data.index).toBe(i);
      expect(data.date).toBe(ladderDate);
      for (const row of data.rows) {
        if (!expected.get(row[0])?.delete(i) || JSON.stringify(members.get(row[0])) !== JSON.stringify(row))
          throw Error("Unexpected or duplicate ranking for #" + row[0] + " in shard " + i);
      }
    }
    expect([...expected.values()].filter((parts) => parts.size)).toEqual([]);
    expect(members.size).toBe(ladderProfiles);
  }, 20000);
  it("keeps all handles distinct, ranks exact matches first and accepts localized names", () => {
    const rows: IndexRow[] = [
      [
        123,
        "Club | Héřa",
        "CA",
        [
          [0, 2, 2673],
          [1, 51, 1966],
        ],
      ],
      [456, "Hera", "FR", [[1, 8, 1862]]],
      [561, "Herald", "NZ", [[1, 1, 2076]]],
      [562, "四月 青山", "TW", [[1, 7, 1982]]],
      [563, "🦁", "", [[1, 8, 1980]]],
      [564, "一", "", [[1, 9, 1900]]],
    ];
    expect(matchAccounts("hera", [...rows, ...rows]).map((row) => row.id)).toEqual([456, 123, 561]);
    expect(matchAccounts("DE #123", rows)[0].ranks).toHaveLength(2);
    expect(matchAccounts("青山", rows)[0].href).toBe("/games/aoe2/ladder?mode=rm_team&profile=562");
    expect(matchAccounts("🦁", rows)[0].id).toBe(563);
    expect(matchAccounts("一", rows)[0].id).toBe(564);
    expect(lookupQuery("#456").slots).toEqual([456 % shardCount]);
    expect(lookupQuery("青山").slots.some((i) => lookupSlots(562, "四月 青山").includes(i))).toBe(true);
    expect(lookupQuery("Hera").slots.some((i) => lookupSlots(123, "Club | Héřa").includes(i))).toBe(true);
    const row = boards[0].first[0];
    expect(filterBoard(boards[0].first, { q: "DE #" + row[1] })[0]).toEqual(row);
  });
});
