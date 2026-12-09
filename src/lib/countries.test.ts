import { describe, expect, it } from "vitest";
import {
  COUNTRY_NAMES,
  NAMED_COUNTRY_CODES,
  getCountryName,
  normalizeCountryCode,
  resolveCountryCode,
} from "@/lib/countries";
import { COUNTRY_FLAG_ART, FLAG_CODES, hasFlagArt } from "@/components/ui/country-flag";
import { SEED_PLAYERS } from "@/db/players-data";

const SEEDED_COUNTRY_CODES = [
  "AR", "AT", "BR", "CA", "CN", "DE", "ES", "EU", "FI", "FR", "GB", "IT", "KR",
  "MN", "NO", "PE", "RS", "RU", "SE", "SG", "TR", "TW", "UA", "US", "UY", "VN",
];

const ESPORTS_CODES = [
  "AU", "BE", "BG", "BY", "CH", "CL", "CO", "CZ", "DK", "EE", "EG", "GR", "HR", "HU",
  "ID", "IE", "IL", "IN", "IS", "JP", "KZ", "LT", "LV", "MX", "MY", "NL", "NZ", "PH",
  "PL", "PT", "RO", "SA", "SK", "TH", "ZA",
];

describe("normalizeCountryCode", () => {
  it("trims and uppercases codes", () => {
    expect(normalizeCountryCode(" ca ")).toBe("CA");
    expect(normalizeCountryCode("de")).toBe("DE");
    expect(normalizeCountryCode("Gb")).toBe("GB");
  });

  it("maps common aliases", () => {
    expect(normalizeCountryCode("UK")).toBe("GB");
    expect(normalizeCountryCode("uk")).toBe("GB");
    expect(normalizeCountryCode("EL")).toBe("GR");
    expect(normalizeCountryCode("USA")).toBe("US");
    expect(normalizeCountryCode("TPE")).toBe("TW");
  });

  it("keeps esports conventions", () => {
    expect(normalizeCountryCode("eu")).toBe("EU");
    expect(normalizeCountryCode("int")).toBe("INT");
  });

  it("returns null for anything that is not a code", () => {
    expect(normalizeCountryCode(undefined)).toBeNull();
    expect(normalizeCountryCode(null)).toBeNull();
    expect(normalizeCountryCode("")).toBeNull();
    expect(normalizeCountryCode("   ")).toBeNull();
    expect(normalizeCountryCode("Canada")).toBeNull();
    expect(normalizeCountryCode("C")).toBeNull();
    expect(normalizeCountryCode("CAN")).toBe("CAN");
    expect(normalizeCountryCode("C1")).toBeNull();
    expect(normalizeCountryCode("{{flag/de}}")).toBeNull();
  });
});

describe("getCountryName", () => {
  it("handles the non-ISO esports codes", () => {
    expect(getCountryName("EU")).toBe("Europe");
    expect(getCountryName("INT")).toBe("International");
  });

  it("resolves every seeded country code", () => {
    const seeded = new Set(SEED_PLAYERS.map((player) => player.country));
    expect([...seeded].sort()).toEqual(SEEDED_COUNTRY_CODES);
    for (const code of SEEDED_COUNTRY_CODES) {
      expect(getCountryName(code), code).toBe(COUNTRY_NAMES[code]);
      expect(COUNTRY_NAMES[code], code).toBeTruthy();
    }
    expect(getCountryName("CA")).toBe("Canada");
    expect(getCountryName("TR")).toBe("Türkiye");
    expect(getCountryName("KR")).toBe("South Korea");
    expect(getCountryName("GB")).toBe("United Kingdom");
  });

  it("matches every seeded countryName in the directory", () => {
    for (const player of SEED_PLAYERS) {
      expect(getCountryName(player.country), player.slug).toBe(player.countryName);
    }
  });

  it("falls back to Intl.DisplayNames for standard ISO codes without explicit names", () => {
    expect(getCountryName("QA")).toBe("Qatar");
    expect(getCountryName("ma")).toBe("Morocco");
  });

  it("returns null for unknown or non-standard codes", () => {
    expect(getCountryName("XX")).toBeNull();
    expect(getCountryName("QQ")).toBeNull();
    expect(getCountryName("ZZ")).toBeNull();
    expect(getCountryName("ENG")).toBeNull();
    expect(getCountryName("Canada")).toBeNull();
    expect(getCountryName(undefined)).toBeNull();
  });
});

describe("inline SVG flag artwork", () => {
  it("ships dedicated artwork for all 26 seeded codes and the common esports nations", () => {
    for (const code of [...SEEDED_COUNTRY_CODES, ...ESPORTS_CODES]) {
      expect(FLAG_CODES, code).toContain(code);
      expect(COUNTRY_FLAG_ART[code]?.length ?? 0, code).toBeGreaterThan(40);
      expect(COUNTRY_FLAG_ART[code], code).toContain("<");
    }
  });

  it("names every code that has artwork and draws artwork for every named code", () => {
    expect([...FLAG_CODES].sort()).toEqual([...NAMED_COUNTRY_CODES].sort());
    for (const code of FLAG_CODES) {
      expect(COUNTRY_NAMES[code], code).toBeTruthy();
    }
  });

  it("renders every flag inside the shared 24×18 viewBox without external references", () => {
    for (const code of FLAG_CODES) {
      const art = COUNTRY_FLAG_ART[code] ?? "";
      expect(art, code).not.toMatch(/<image|<script|<foreignObject|href=|url\(/i);
      expect(art, code).not.toMatch(/id="/);
      expect(art, code).not.toMatch(/<text/);
    }
    expect(COUNTRY_FLAG_ART.GB).toContain("#012169");
    expect(COUNTRY_FLAG_ART.US).toContain("#3C3B6E");
    expect(COUNTRY_FLAG_ART.EU).toContain("#003399");
  });

  it("reports whether a code resolves to dedicated artwork", () => {
    expect(hasFlagArt("at")).toBe(true);
    expect(hasFlagArt("UK")).toBe(true);
    expect(hasFlagArt("EU")).toBe(true);
    expect(hasFlagArt("XX")).toBe(false);
    expect(hasFlagArt("Canada")).toBe(false);
    expect(hasFlagArt(undefined)).toBe(false);
  });
});

describe("resolveCountryCode", () => {
  it("resolves codes, 3-letter aliases, and full Liquipedia country names", () => {
    expect(resolveCountryCode("ca")).toBe("CA");
    expect(resolveCountryCode("UK")).toBe("GB");
    expect(resolveCountryCode("Poland")).toBe("PL");
    expect(resolveCountryCode("Romania")).toBe("RO");
    expect(resolveCountryCode("Czech Republic")).toBe("CZ");
    expect(resolveCountryCode("Türkiye")).toBe("TR");
    expect(resolveCountryCode("Turkey")).toBe("TR");
    expect(resolveCountryCode("United States")).toBe("US");
    expect(resolveCountryCode("England")).toBe("GB");
    expect(resolveCountryCode("Chinese Taipei")).toBe("TW");
    expect(resolveCountryCode("Not a country")).toBeNull();
  });
});
