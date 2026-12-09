/**
 * Country metadata shared by the inline flag system, player profiles, brackets,
 * and the directory. Codes are ISO 3166-1 alpha-2 plus the esports conventions
 * `EU` (Europe) and `INT` (International).
 */

const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  UK: "GB",
  EL: "GR",
  USA: "US",
  TPE: "TW",
};

export const COUNTRY_NAMES: Readonly<Record<string, string>> = {
  AR: "Argentina",
  AT: "Austria",
  AU: "Australia",
  BE: "Belgium",
  BG: "Bulgaria",
  BR: "Brazil",
  BY: "Belarus",
  CA: "Canada",
  CH: "Switzerland",
  CL: "Chile",
  CN: "China",
  CO: "Colombia",
  CZ: "Czechia",
  DE: "Germany",
  DK: "Denmark",
  EE: "Estonia",
  EG: "Egypt",
  ES: "Spain",
  EU: "Europe",
  FI: "Finland",
  FR: "France",
  GB: "United Kingdom",
  GR: "Greece",
  HR: "Croatia",
  HU: "Hungary",
  ID: "Indonesia",
  IE: "Ireland",
  IL: "Israel",
  IN: "India",
  INT: "International",
  IS: "Iceland",
  IT: "Italy",
  JP: "Japan",
  KZ: "Kazakhstan",
  KR: "South Korea",
  LT: "Lithuania",
  LV: "Latvia",
  MN: "Mongolia",
  MX: "Mexico",
  MY: "Malaysia",
  NL: "Netherlands",
  NO: "Norway",
  NZ: "New Zealand",
  PE: "Peru",
  PH: "Philippines",
  PL: "Poland",
  PT: "Portugal",
  RO: "Romania",
  RS: "Serbia",
  RU: "Russia",
  SA: "Saudi Arabia",
  SE: "Sweden",
  SG: "Singapore",
  SI: "Slovenia",
  SK: "Slovakia",
  TH: "Thailand",
  TR: "Türkiye",
  TW: "Taiwan",
  UA: "Ukraine",
  US: "United States",
  UY: "Uruguay",
  VN: "Vietnam",
  ZA: "South Africa",
};

export const NAMED_COUNTRY_CODES: readonly string[] = Object.keys(COUNTRY_NAMES);

const CODE_PATTERN = /^[A-Z]{2,3}$/;
const NON_STANDARD_CODES = new Set(["EU", "INT"]);

let regionNames: Intl.DisplayNames | null | undefined;

function getRegionNames(): Intl.DisplayNames | null {
  if (regionNames !== undefined) return regionNames;
  try {
    regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    regionNames = null;
  }
  return regionNames;
}

/** Trims, uppercases, and maps common aliases (`UK` → `GB`). Returns null for anything that is not a 2–3 letter code. */
export function normalizeCountryCode(code: string | null | undefined): string | null {
  if (typeof code !== "string") return null;
  const upper = code.trim().toUpperCase();
  if (!upper) return null;
  const alias = COUNTRY_ALIASES[upper];
  if (alias) return alias;
  return CODE_PATTERN.test(upper) ? upper : null;
}

/** Resolves a display name for a country code, or null when the code is unknown. */
export function getCountryName(code: string | null | undefined): string | null {
  const normalized = normalizeCountryCode(code);
  if (!normalized) return null;
  const explicit = COUNTRY_NAMES[normalized];
  if (explicit) return explicit;
  if (NON_STANDARD_CODES.has(normalized)) return null;
  const names = getRegionNames();
  if (!names) return null;
  try {
    const name = names.of(normalized);
    if (!name || name === normalized || /\bunknown\b/i.test(name)) return null;
    return name;
  } catch {
    return null;
  }
}
