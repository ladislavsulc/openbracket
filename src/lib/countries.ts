import extraNames from "@/content/flag-names.json";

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

export const SUPPLEMENTAL_FLAGS:Readonly<Record<string,string>> = extraNames;
export const NAMED_COUNTRY_CODES: readonly string[] = Object.keys(COUNTRY_NAMES);

const CODE_PATTERN = /^[A-Z]{2,3}$/;
// Region labels for these codes differ between Node and browser ICU releases.
// Keep the server-rendered country filters stable during hydration.
const STABLE_REGION_NAMES: Readonly<Record<string, string>> = {
  HK: "Hong Kong", MO: "Macao", PS: "Palestinian Territories",
};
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

const EXTRA_COUNTRY_NAME_TO_CODE: Readonly<Record<string, string>> = {
  "united states of america": "US",
  "u s a": "US",
  "u s": "US",
  "united kingdom of great britain and northern ireland": "GB",
  "great britain": "GB",
  "britain": "GB",
  "england": "GB",
  "scotland": "GB",
  "wales": "GB",
  "northern ireland": "GB",
  "uk": "GB",
  "korea": "KR",
  "republic of korea": "KR",
  "south korea": "KR",
  "korea republic": "KR",
  "russian federation": "RU",
  "czech republic": "CZ",
  "turkey": "TR",
  "turkiye": "TR",
  "chinese taipei": "TW",
  "taiwan": "TW",
  "republic of china": "TW",
  "peoples republic of china": "CN",
  "holland": "NL",
  "the netherlands": "NL",
  "viet nam": "VN",
  "hong kong": "HK",
  "bosnia and herzegovina": "BA",
  "bosnia": "BA",
  "north macedonia": "MK",
  "macedonia": "MK",
  "slovak republic": "SK",
  "dominican republic": "DO",
  "bolivia": "BO",
  "venezuela": "VE",
  "ecuador": "EC",
  "costa rica": "CR",
  "paraguay": "PY",
  "uruguay": "UY",
  "panama": "PA",
  "guatemala": "GT",
  "honduras": "HN",
  "el salvador": "SV",
  "nicaragua": "NI",
  "puerto rico": "PR",
  "cuba": "CU",
  "georgia": "GE",
  "armenia": "AM",
  "azerbaijan": "AZ",
  "moldova": "MD",
  "montenegro": "ME",
  "albania": "AL",
  "kosovo": "XK",
  "luxembourg": "LU",
  "cyprus": "CY",
  "malta": "MT",
  "morocco": "MA",
  "tunisia": "TN",
  "algeria": "DZ",
  "iran": "IR",
  "iraq": "IQ",
  "jordan": "JO",
  "lebanon": "LB",
  "united arab emirates": "AE",
  "uae": "AE",
  "qatar": "QA",
  "kuwait": "KW",
  "bahrain": "BH",
  "oman": "OM",
  "pakistan": "PK",
  "bangladesh": "BD",
  "sri lanka": "LK",
  "nepal": "NP",
  "cambodia": "KH",
  "laos": "LA",
  "myanmar": "MM",
  "uzbekistan": "UZ",
  "kyrgyzstan": "KG",
  "world": "INT",
  "european union": "EU",
};

function normalizeCountryNameKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const COUNTRY_NAME_TO_CODE: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [code, name] of Object.entries({...SUPPLEMENTAL_FLAGS,...COUNTRY_NAMES})) {
    map.set(normalizeCountryNameKey(name), code);
  }
  for (const [code,name] of Object.entries(STABLE_REGION_NAMES)) {
    map.set(normalizeCountryNameKey(name),code);
  }
  for (const [name, code] of Object.entries(EXTRA_COUNTRY_NAME_TO_CODE)) {
    map.set(normalizeCountryNameKey(name), code);
  }
  return map;
})();

const EXTRA_CODE_ALIASES: Readonly<Record<string, string>> = {
  ENG: "GB",
  SCO: "GB",
  WAL: "GB",
  NIR: "GB",
  KOR: "KR",
  CHN: "CN",
  DEU: "DE",
  GER: "DE",
  FRA: "FR",
  ESP: "ES",
  ITA: "IT",
  POL: "PL",
  RUS: "RU",
  UKR: "UA",
  SWE: "SE",
  NOR: "NO",
  FIN: "FI",
  DNK: "DK",
  DEN: "DK",
  NLD: "NL",
  NED: "NL",
  BEL: "BE",
  CHE: "CH",
  SUI: "CH",
  AUT: "AT",
  CZE: "CZ",
  ROU: "RO",
  HUN: "HU",
  BGR: "BG",
  HRV: "HR",
  SRB: "RS",
  TUR: "TR",
  CAN: "CA",
  MEX: "MX",
  BRA: "BR",
  ARG: "AR",
  CHL: "CL",
  PER: "PE",
  URY: "UY",
  VNM: "VN",
  JPN: "JP",
  AUS: "AU",
  NZL: "NZ",
  SGP: "SG",
  EST: "EE",
  LVA: "LV",
  LTU: "LT",
  BLR: "BY",
  KAZ: "KZ",
};

/**
 * Resolves either a country code/alias (`"CA"`, `"UK"`, `"USA"`) or a full country
 * name (`"Poland"`, `"Czech Republic"`, `"Türkiye"`) into a normalized ISO code.
 */
export function resolveCountryCode(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (EXTRA_CODE_ALIASES[upper]) return EXTRA_CODE_ALIASES[upper];
  const direct = normalizeCountryCode(trimmed);
  if (direct && (direct.length === 2 || direct === "INT")) return direct;
  const key = normalizeCountryNameKey(trimmed);
  if (!key) return null;
  return COUNTRY_NAME_TO_CODE.get(key) ?? null;
}

/** Resolves a display name for a country code, or null when the code is unknown. */
export function getCountryName(code: string | null | undefined): string | null {
  const normalized = normalizeCountryCode(code);
  if (!normalized) return null;
  const explicit = COUNTRY_NAMES[normalized] ?? STABLE_REGION_NAMES[normalized] ?? SUPPLEMENTAL_FLAGS[normalized];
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

const EUROPE_CODES = new Set([
  "AL", "AT", "BA", "BE", "BG", "BY", "CH", "CY", "CZ", "DE", "DK", "EE", "ES",
  "EU", "FI", "FR", "GB", "GR", "HR", "HU", "IE", "IS", "IT", "LT", "LU", "LV",
  "MD", "ME", "MK", "MT", "NL", "NO", "PL", "PT", "RO", "RS", "RU", "SE", "SI",
  "SK", "TR", "UA", "XK", "AD", "FO", "GG", "GI", "IM", "JE", "LI", "MC", "SM", "VA",
]);

const AMERICAS_CODES = new Set([
  "AR", "BO", "BR", "CA", "CL", "CO", "CR", "CU", "DO", "EC", "GT", "HN", "MX",
  "NI", "PA", "PE", "PR", "PY", "SV", "US", "UY", "VE",
  "AG", "AI", "AW", "BB", "BL", "BM", "BQ", "BS", "BZ", "CW", "DM", "FK", "GD", "GF",
  "GL", "GP", "GY", "HT", "JM", "KN", "KY", "LC", "MF", "MQ", "MS", "PM", "SR", "SX",
  "TC", "TT", "VC", "VG", "VI",
]);

const ASIA_CODES = new Set([
  "BD", "CN", "HK", "ID", "IN", "JP", "KG", "KH", "KR", "KZ", "LA", "LK", "MM",
  "MN", "MY", "NP", "PH", "PK", "SG", "TH", "TW", "UZ", "VN", "AF", "AM", "AZ", "BN",
  "BT", "GE", "KP", "MO", "MV", "TJ", "TL", "TM",
]);

const OCEANIA_CODES = new Set([
  "AU", "NZ", "AS", "CK", "FJ", "FM", "GU", "KI", "MH", "MP", "NC", "NF", "NR", "NU",
  "PF", "PG", "PN", "PW", "SB", "TK", "TO", "TV", "VU", "WF", "WS",
]);

const MENA_AFRICA_CODES = new Set([
  "AE", "BH", "DZ", "EG", "IL", "IQ", "IR", "JO", "KW", "LB", "MA", "OM", "QA",
  "SA", "TN", "ZA", "PS", "SY", "YE", "AO", "BF", "BI", "BJ", "BW", "CD", "CF", "CG",
  "CI", "CM", "CV", "DJ", "EH", "ER", "ET", "GA", "GH", "GM", "GN", "GQ", "GW", "KE",
  "KM", "LR", "LS", "LY", "MG", "ML", "MR", "MU", "MW", "MZ", "NA", "NE", "NG", "RE",
  "RW", "SC", "SD", "SL", "SN", "SO", "SS", "ST", "SZ", "TD", "TG", "TZ", "UG", "YT",
  "ZM", "ZW",
]);

/** Infers a broad competitive region from a country code or name. */
export function regionFromCountryCode(code: string | null | undefined): string {
  const normalized = resolveCountryCode(code);
  if (!normalized) return "International";
  if (EUROPE_CODES.has(normalized)) return "Europe";
  if (AMERICAS_CODES.has(normalized)) return "Americas";
  if (ASIA_CODES.has(normalized)) return "Asia";
  if (OCEANIA_CODES.has(normalized)) return "Oceania";
  if (MENA_AFRICA_CODES.has(normalized)) return "MENA / Africa";
  return "International";
}
