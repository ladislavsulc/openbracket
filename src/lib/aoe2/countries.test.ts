import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { SUPPLEMENTAL_FLAGS, getCountryName, resolveCountryCode } from "@/lib/countries";
import { FLAG_CODES, hasFlagArt } from "@/components/ui/country-flag";
import { players, events, civs, asOf } from "./catalog";
import { searchCatalog } from "./client";
import { countryPath, countryRows, playersByCountry } from "./countries";
import { boardsFor, competitors, countries, countryBySlug, countryDate } from "./countries.server";
import { countryKey, followedPlayers, changeFollow, initialPreferences } from "./follow";
import { countryOf } from "./identity";
import { boards, ladderDate, type LadderRow } from "./ladder";

describe("competitive countries", () => {
  it("counts competitors separately from distinct ladder IDs and keeps each board's leaders in world order", () => {
    expect(countryDate).toBe(ladderDate);
    const ids = new Map<string, Set<number>>();
    for (const board of boards) {
      const rows = JSON.parse(gunzipSync(readFileSync("public/aoe2/ladder/" + board.mode + ".bin")).toString())
        .rows as LadderRow[];
      const local = new Map<string, LadderRow[]>();
      for (const row of rows) {
        const code = row[3];
        if (!code) continue;
        if (!ids.has(code)) ids.set(code, new Set());
        ids.get(code)!.add(row[1]);
        if (!local.has(code)) local.set(code, []);
        local.get(code)!.push(row);
      }
      for (const [code, list] of local) {
        expect(boardsFor(code).find((b) => b.mode === board.mode)).toEqual({
          mode: board.mode,
          count: list.length,
          first: list.slice(0, 5),
        });
        expect(countryBySlug.has(code.toLowerCase())).toBe(true);
      }
    }
    for (const row of countries) {
      expect(row.profiles).toBe(ids.get(row.code)?.size ?? 0);
      expect(row.entrants).toBe(players.filter((p) => countryOf(p) === row.code).length);
      expect(row.ranked).toBe(competitors.get(row.code)?.filter((p) => p.rank).length ?? 0);
      expect(row.region).not.toBe("International");
      expect(hasFlagArt(row.code), row.code).toBe(true);
    }
    expect(
      playersByCountry(players)
        .get("CA")
        ?.some((p) => p.id === 28),
    ).toBe(true);
  });

  it("has local flag art and reversible names for the entire ISO set", () => {
    const codes = [
      ...FLAG_CODES.filter((code) => code !== "INT" && code !== "EU"),
      ...Object.keys(SUPPLEMENTAL_FLAGS),
    ];
    expect(new Set(codes).size).toBe(249);
    for (const code of codes) {
      expect(resolveCountryCode(getCountryName(code)), code).toBe(code);
      if (code in SUPPLEMENTAL_FLAGS) {
        const file = readFileSync("public/images/flags/" + code.toLowerCase() + ".svg", "utf8");
        expect(file).toMatch(/^<svg /);
        expect(file).not.toMatch(/<(?:script|image|foreignObject)|href=["'](?!#)/i);
      }
    }
  });

  it("resolves codes, names and aliases and sorts without changing the catalog", () => {
    const filters = { q: "Czech Republic", sort: "", region: "", coverage: "" };
    expect(countryRows(countries, filters)[0].code).toBe("CZ");
    expect(countryRows(countries, { ...filters, q: "uk" })[0].code).toBe("GB");
    expect(countryRows(countries, { ...filters, region: "Americas" })).toHaveLength(0);
    const result = countryRows(countries, { ...filters, q: "", sort: "profiles", coverage: "ranked" });
    expect(result.every((r, i) => r.ranked > 0 && (!i || result[i - 1].profiles >= r.profiles))).toBe(true);
    expect(
      searchCatalog({ asOf, players, events, civs, countries: countries.map((c) => c.code) }, "Argentina")[0]
        .href,
    ).toBe(countryPath("AR"));
  });

  it("includes only current tournament players when following a country", () => {
    const prefs = changeFollow(initialPreferences, [countryKey("ca")], true);
    expect(prefs.follows).toEqual(["country:CA"]);
    expect(followedPlayers(players, new Set(prefs.follows))).toEqual(
      new Set(competitors.get("CA")!.map((p) => p.id)),
    );
    expect(() => changeFollow(prefs, ["country:CA/.."], true)).toThrow();
  });
});
