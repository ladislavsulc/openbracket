import { resolveCountryCode } from "@/lib/countries";
import { GAMES } from "@/lib/games";
import { enrichTournamentEntrants } from "@/lib/tournament-enrichment";
import { GAME_SLUGS, tournamentInputSchema } from "@/lib/types";
import type {
  BracketMatch,
  BracketRound,
  ExternalLinks,
  GameSlug,
  MapPoolItem,
  Participant,
  PrizeDistributionRow,
  QualificationModel,
  ScheduleSlot,
  TournamentFormat,
  TournamentInput,
  TournamentStatus,
} from "@/lib/types";

export interface LiquipediaImportResult {
  draft: TournamentInput;
  warnings: string[];
  detectedTemplates: string[];
  rawFieldsCount: number;
}

export interface LiquipediaParseOptions {
  gameFallback?: GameSlug;
  now?: Date;
}

/**
 * Condensed copy of the real King of Europe Liquipedia page so organizers can
 * try a one-click migration with realistic wikitext before pasting their own.
 */
export const SAMPLE_KING_OF_EUROPE_WIKITEXT = `{{Infobox league
|name=King of Europe
|shortname=King of Europe
|tickername=King of Europe
|image=King of Europe logo lightmode.png
|icon=King of Europe logo icon.png
|series=
|organizer=Ladislav Šulc
|organizer2=Kvetys
|sponsor=
|type=Online
|country=World
|game=aoe2
|version=The Viking Sagas
|format=1v1, Single Elimination
|liquipediatier=2
|sdate=2027-01-08
|edate=2027-01-10
|prizepoolusd=5800
|matcherino=227509
|website=https://kingofeurope.site/
|twitch=twestaoe
|youtube=TWestYT
|player_number=16
|map1=Vítkov Ridge|map1mode=rm|map1custom=yes|map1image=Vitkov Ridge AoE2 Map.png
|map2=Arabian Desert|map2mode=rm
|map3=Basmo|map3mode=rm|map3custom=yes
|map4=Double Meadow|map4mode=rm|map4custom=yes
|map5=Drumlin|map5mode=rm|map5custom=yes
|map6=Le Grand Fosse|map6mode=rm|map6custom=yes
|map7=Mauerfall|map7mode=rm|map7custom=yes
|map8=Shorelines|map8mode=rm|map8custom=yes
|map9=Thames|map9mode=rm
}}

'''King of Europe''' is an [[Age of Empires II]] 1v1 invitational tournament organized and personally funded by Ladislav Šulc and Kvetys. Eight European players face eight challengers from the rest of the World in a 16-player single-elimination bracket over one weekend, 8–10 January 2027.<ref name="site">{{cite web|url=https://kingofeurope.site/|title=King of Europe — Winter 2027|date=2026-12-05}}</ref>

==About==
===Format===
* 1 versus 1, playing a ''Single-Elimination Bracket''.
* Regional civilization pools: Europe representatives draft from the Europe civilization pool, World representatives from the World pool.
* Each drafter vetoes one map, drafts home maps, and bans opposing civilizations via [https://draft.kingofeurope.site/ King of Europe Draft].

===Prize Pool===
{{SoloPrizePool|import=true
|{{Slot|usdprize=1500}}
|{{Slot|usdprize=1000}}
|{{Slot|usdprize=600|count=2}}
|{{Slot|usdprize=325|count=4}}
|{{Slot|usdprize=100|count=8}}
}}
*Net Matcherino crowdfunding is shared across all 16 players on top of the guaranteed payouts.

==Participants==
{{ParticipantTable
|{{ParticipantSection|title=Europe ''(8)''
|p1=Liereyy
|p2=TheViper
|p3=TaToH
|p4=MbL
|p5=Lewis
|p6=FreakinAndy
|p7=Sitaux
|p8=DauT
}}
|{{ParticipantSection|title=World ''(8)''
|p1=Hera
|p2=Sebastian
|p3=Vinchester
|p4=ACCM
|p5=Hearttt
|p6=Sora Kuma
|p7=Lucho
|p8=Nicov
}}
}}

==Results==
{{Bracket|Bracket/16|id=UrYnw3yiDA
|R1M1header=Round of 16 ({{abbr/Bo3}})
|R2M1header=Quarterfinals ({{abbr/Bo3}})
|R3M1header=Semifinals ({{abbr/Bo5}})
|R4M1header=Grand Final ({{abbr/Bo7}})
|R1M1={{Match
    |date=January 8, 2027 - 15:30 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|Liereyy}}
    |opponent2={{SoloOpponent|Nicov}}
}}
|R1M2={{Match
    |date=January 8, 2027 - 12:00 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|Lewis}}
    |opponent2={{SoloOpponent|ACCM}}
}}
|R1M3={{Match
    |date=January 8, 2027 - 13:45 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|TheViper}}
    |opponent2={{SoloOpponent|Lucho}}
}}
|R1M4={{Match
    |date=January 8, 2027 - 13:45 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|FreakinAndy}}
    |opponent2={{SoloOpponent|Vinchester}}
}}
|R1M5={{Match
    |date=January 8, 2027 - 12:00 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|TaToH}}
    |opponent2={{SoloOpponent|Sora Kuma}}
}}
|R1M6={{Match
    |date=January 8, 2027 - 15:30 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|Sitaux}}
    |opponent2={{SoloOpponent|Sebastian}}
}}
|R1M7={{Match
    |date=January 8, 2027 - 17:15 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|MbL}}
    |opponent2={{SoloOpponent|Hearttt}}
}}
|R1M8={{Match
    |date=January 8, 2027 - 17:15 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|DauT}}
    |opponent2={{SoloOpponent|Hera}}
}}
|R2M1={{Match
    |date=January 9, 2027 - 12:00 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R2M2={{Match
    |date=January 9, 2027 - 15:30 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R2M3={{Match
    |date=January 9, 2027 - 17:15 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R2M4={{Match
    |date=January 9, 2027 - 13:45 {{Abbr/GMT}}
    |bestof=3
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R3M1={{Match
    |date=January 10, 2027 - 12:00 {{Abbr/GMT}}
    |bestof=5
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R3M2={{Match
    |date=January 10, 2027 - 14:30 {{Abbr/GMT}}
    |bestof=5
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
}}
|R4M1={{Match
    |date=January 10, 2027 - 17:30 {{Abbr/GMT}}
    |bestof=7
    |opponent1={{SoloOpponent|}}
    |opponent2={{SoloOpponent|}}
    |note=Starts 0–0 · First to 4 wins
}}
}}

==Broadcast==
{{Broadcasts
|breakAfter=10
|{{Broadcasts/List|Main|lang=English
|position=Host, Commentator
|b1=T-West|b1stream=twitch
}}
|{{Broadcasts/List|Staff|lang=
|position=Admin
|b1=JBR
}}
}}

==References==
{{Reflist}}
`;

// ---------------------------------------------------------------------------
// Low-level MediaWiki template parsing
// ---------------------------------------------------------------------------

interface WikitextTemplate {
  name: string;
  key: string;
  fields: Map<string, string>;
  positional: string[];
  fieldCount: number;
  raw: string;
  start: number;
  end: number;
}

interface TemplatePart {
  text: string;
  eq: number;
}

function splitTemplateParts(inner: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let text = "";
  let eq = -1;
  let braces = 0;
  let brackets = 0;
  const push = () => {
    parts.push({ text, eq });
    text = "";
    eq = -1;
  };
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    const next = inner[i + 1];
    if (ch === "{" && next === "{") {
      braces += 1;
      text += "{{";
      i += 1;
      continue;
    }
    if (ch === "}" && next === "}") {
      braces = Math.max(0, braces - 1);
      text += "}}";
      i += 1;
      continue;
    }
    if (ch === "[" && next === "[") {
      brackets += 1;
      text += "[[";
      i += 1;
      continue;
    }
    if (ch === "]" && next === "]") {
      brackets = Math.max(0, brackets - 1);
      text += "]]";
      i += 1;
      continue;
    }
    if (braces === 0 && brackets === 0) {
      if (ch === "|") {
        push();
        continue;
      }
      if (ch === "=" && eq === -1) {
        eq = text.length;
      }
    }
    text += ch;
  }
  push();
  return parts;
}

function normalizeTemplateName(raw: string): string {
  return raw
    .replace(/^template:/i, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTemplate(raw: string, start: number): WikitextTemplate {
  const parts = splitTemplateParts(raw.slice(2, -2));
  const [namePart, ...fieldParts] = parts;
  const name = normalizeTemplateName(namePart?.text ?? "");
  const fields = new Map<string, string>();
  const positional: string[] = [];
  for (const part of fieldParts) {
    if (part.eq >= 0) {
      const key = part.text.slice(0, part.eq).trim().toLowerCase();
      if (!key) continue;
      fields.set(key, part.text.slice(part.eq + 1).trim());
    } else {
      const value = part.text.trim();
      if (value) positional.push(value);
    }
  }
  positional.forEach((value, index) => {
    const key = String(index + 1);
    if (!fields.has(key)) fields.set(key, value);
  });
  return {
    name,
    key: name.toLowerCase(),
    fields,
    positional,
    fieldCount: fieldParts.length,
    raw,
    start,
    end: start + raw.length,
  };
}

/** Extracts every `{{Template|...}}` invocation (nested ones included). */
export function extractTemplates(source: string): WikitextTemplate[] {
  const templates: WikitextTemplate[] = [];
  const openings: number[] = [];
  for (let i = 0; i < source.length - 1; i++) {
    if (source.startsWith("{{", i)) {
      openings.push(i);
      i += 1;
      continue;
    }
    if (source.startsWith("}}", i) && openings.length > 0) {
      const start = openings.pop() as number;
      templates.push(parseTemplate(source.slice(start, i + 2), start));
      i += 1;
    }
  }
  return templates.sort((a, b) => a.start - b.start);
}

function field(tpl: WikitextTemplate, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = tpl.fields.get(key);
    if (value !== undefined && value.trim() !== "") return value;
  }
  return undefined;
}

function contained(inner: WikitextTemplate, outer: WikitextTemplate): boolean {
  return inner.start > outer.start && inner.end <= outer.end;
}

// ---------------------------------------------------------------------------
// Wikitext → plain text
// ---------------------------------------------------------------------------

function isNoiseTemplate(key: string): boolean {
  return (
    key === "flag" ||
    key.startsWith("flag/") ||
    key.startsWith("flagicon") ||
    key === "team" ||
    key === "teamicon" ||
    key.startsWith("teamicon/") ||
    key === "team2" ||
    key === "organization" ||
    key === "nbsp" ||
    key === "zero-width space" ||
    key === "clear" ||
    key === "clr" ||
    key === "toc" ||
    key === "tocright" ||
    key === "toc left" ||
    key === "ref" ||
    key === "reflist" ||
    key === "references" ||
    key === "-" ||
    key.startsWith("cite") ||
    key.startsWith("abbr/")
  );
}

function templateInnerText(inner: string): string {
  const parts = splitTemplateParts(inner);
  const name = normalizeTemplateName(parts[0]?.text ?? "");
  const key = name.toLowerCase();
  if (key === "!") return "|";
  if (key.startsWith("abbr/")) {
    const suffix = name.slice("abbr/".length);
    return /^bo-?\d+$/i.test(suffix) ? suffix : "";
  }
  if (isNoiseTemplate(key)) return "";
  let last = "";
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    const value =
      part.eq >= 0 && /^\d+$/.test(part.text.slice(0, part.eq).trim())
        ? part.text.slice(part.eq + 1)
        : part.eq === -1
          ? part.text
          : "";
    if (value.trim()) last = value.trim();
  }
  return last;
}

/** Strips refs, templates, links, markup and entities from a wikitext fragment. */
export function cleanWikitext(value: string | null | undefined): string {
  if (!value) return "";
  let text = value;
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(/<ref\b[^>]*\/>/gi, " ");
  text = text.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, " ");
  text = text.replace(/<br\s*\/?>/gi, " ");
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, " ");
  for (let pass = 0; pass < 20 && text.includes("{{"); pass++) {
    text = text.replace(/\{\{([^{}]*)\}\}/g, (_match, inner: string) =>
      templateInnerText(inner)
    );
  }
  text = text.replace(/\{\{|\}\}/g, " ");
  text = text.replace(/\[\[(?:file|image):[^\]]*\]\]/gi, " ");
  text = text.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1");
  text = text.replace(/\[\[([^\]]*)\]\]/g, "$1");
  text = text.replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, "$1");
  text = text.replace(/\[(https?:\/\/[^\s\]]+)\]/g, "$1");
  text = text.replace(/''+/g, " ");
  text = text
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'");
  text = text.replace(/&#(\d+);/g, (_match, code: string) =>
    String.fromCodePoint(Number(code))
  );
  return text.replace(/\s+/g, " ").trim();
}

/** Lowercase kebab-case slug with accent folding (schema-compatible). */
export function slugify(input: string): string {
  const ascii = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ø/g, "o")
    .replace(/Ø/g, "O")
    .replace(/ß/g, "ss")
    .replace(/æ/g, "ae")
    .replace(/Æ/g, "AE")
    .replace(/đ/g, "d")
    .replace(/ł/g, "l");
  let slug = ascii
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length > 96) {
    slug = slug.slice(0, 96).replace(/-[^-]*$/, "").replace(/-+$/, "");
  }
  return slug.length >= 2 ? slug : "imported-tournament";
}

function parseAmount(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = cleanWikitext(value);
  if (!text) return null;
  const match = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  return Math.round(Number(match[0]));
}

function parseInteger(value: string | null | undefined): number | null {
  const amount = parseAmount(value);
  return amount === null ? null : amount;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIsoDate(
  year: string,
  month: string,
  day: string
): string | null {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || y < 1900 || y > 2200) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Parses Liquipedia date fields (`2027-01-08`, `January 8, 2027`, `8 January 2027`). */
export function parseDateValue(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const iso = raw.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return toIsoDate(iso[1], iso[2], iso[3]);
  const text = cleanWikitext(raw);
  if (!text) return null;
  const monthDays = [
    ...text.matchAll(
      /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/g
    ),
  ];
  const monthDay = monthDays[0];
  if (monthDay) {
    const month = MONTHS[monthDay[1].slice(0, 3).toLowerCase()];
    const year = monthDay[3] ?? monthDays.find((entry) => entry[3])?.[3];
    if (month && year) return toIsoDate(year, String(month), monthDay[2]);
  }
  const dmy = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/
  );
  if (dmy) {
    const month = MONTHS[dmy[2].slice(0, 3).toLowerCase()];
    if (month) return toIsoDate(dmy[3], String(month), dmy[1]);
  }
  return null;
}

function toIsoDateTime(
  date: string | null,
  hour: string,
  minute: string,
  second: string
): string | null {
  if (!date) return null;
  const h = Number(hour);
  const m = Number(minute);
  const s = Number(second);
  if (h > 23 || m > 59 || s > 59) return null;
  return `${date}T${pad(h)}:${pad(m)}:${pad(s)}Z`;
}

/** Parses Liquipedia match timestamps such as `January 8, 2027 - 15:30 {{Abbr/GMT}}` (treated as UTC). */
export function parseDateTimeValue(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const text = cleanWikitext(raw);
  if (!text) return null;
  const iso = text.match(
    /\b(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (iso) {
    const date = toIsoDate(iso[1], iso[2], iso[3]);
    return toIsoDateTime(date, iso[4] ?? "0", iso[5] ?? "0", iso[6] ?? "0");
  }
  const mdy = text.match(
    /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?:\s*[-–—]\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (mdy) {
    const month = MONTHS[mdy[1].slice(0, 3).toLowerCase()];
    if (month) {
      const date = toIsoDate(mdy[3], String(month), mdy[2]);
      return toIsoDateTime(date, mdy[4] ?? "0", mdy[5] ?? "0", mdy[6] ?? "0");
    }
  }
  const dmy = text.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})(?:\s*[-–—]?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmy) {
    const month = MONTHS[dmy[2].slice(0, 3).toLowerCase()];
    if (month) {
      const date = toIsoDate(dmy[3], String(month), dmy[1]);
      return toIsoDateTime(date, dmy[4] ?? "0", dmy[5] ?? "0", dmy[6] ?? "0");
    }
  }
  return null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function datePartsFromIso(iso: string): { y: number; m: number; d: number; weekday: number } | null {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, weekday };
}

function longDateLabel(iso: string): string {
  const parts = datePartsFromIso(iso);
  if (!parts) return iso;
  return `${WEEKDAYS[parts.weekday]} ${parts.d} ${MONTHS_LONG[parts.m - 1]}`;
}

function shortDateLabel(iso: string): string {
  const parts = datePartsFromIso(iso);
  if (!parts) return iso;
  return `${WEEKDAYS_SHORT[parts.weekday]} ${parts.d} ${MONTHS_SHORT[parts.m - 1]}`;
}

function ordinal(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1:
      return `${value}st`;
    case 2:
      return `${value}nd`;
    case 3:
      return `${value}rd`;
    default:
      return `${value}th`;
  }
}

function normalizeCountry(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const flagTemplate = value.match(/\{\{\s*flag\/(?:[^|}]*\|)?\s*([^|}]+?)\s*\}\}/i);
  if (flagTemplate?.[1]) {
    const resolved = resolveCountryCode(flagTemplate[1]);
    if (resolved) return resolved;
  }
  const text = cleanWikitext(value);
  if (!text) return undefined;
  return resolveCountryCode(text) ?? (/^[a-z]{2,3}$/i.test(text) ? text.toUpperCase() : text.slice(0, 8));
}

function normalizeChannel(value: string | undefined, pattern: RegExp, prefix: string): string | undefined {
  if (!value) return undefined;
  const text = cleanWikitext(value).replace(/^@/, "");
  if (!text) return undefined;
  if (/^https?:\/\//i.test(text)) return text;
  if (pattern.test(text)) return `https://${text}`;
  return `${prefix}${text}`;
}

function twitchChannelFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const match = url.match(/^https?:\/\/(?:www\.)?twitch\.tv\/([A-Za-z0-9_]+)/i);
  return match?.[1];
}

function normalizeMatcherino(value: string | undefined): { id: string; url: string } | null {
  if (!value) return null;
  const digits = value.match(/\d+/g)?.join("");
  if (!digits) return null;
  return {
    id: digits,
    url: `https://matcherino.com/tournaments/${digits}/overview`,
  };
}

// ---------------------------------------------------------------------------
// Field mapping helpers
// ---------------------------------------------------------------------------

const GAME_ALIASES: Record<string, GameSlug> = {
  aoe2: "aoe2",
  aoe2de: "aoe2",
  aoe: "aoe2",
  aoc: "aoe2",
  aoef: "aoe2",
  ageofempires: "aoe2",
  ageofempires2: "aoe2",
  ageofempiresii: "aoe2",
  ageofempires2de: "aoe2",
  sc2: "sc2",
  starcraft2: "sc2",
  starcraft: "sc2",
  starcraftii: "sc2",
  cs2: "cs2",
  counterstrike: "cs2",
  counterstrike2: "cs2",
  csgo: "cs2",
  counterstrikeglobaloffensive: "cs2",
  cs: "cs2",
  dota2: "dota2",
  dota: "dota2",
  valorant: "valorant",
  val: "valorant",
};

const LIQUIPEDIA_GAME_PATHS: Record<GameSlug, string> = {
  aoe2: "ageofempires",
  sc2: "starcraft2",
  cs2: "counterstrike",
  dota2: "dota2",
  valorant: "valorant",
};

function detectGame(
  raw: string | undefined,
  fallback: GameSlug,
  warnings: string[]
): GameSlug {
  if (!raw || !raw.trim()) {
    warnings.push(`No game detected in the infobox; defaulted to ${fallback}.`);
    return fallback;
  }
  const cleaned = cleanWikitext(raw);
  const templateName = extractTemplates(raw)[0]?.name ?? "";
  const key = (cleaned || templateName)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const game = GAME_ALIASES[key];
  if (game) return game;
  const rawLabel = cleanWikitext(raw);
  warnings.push(
    `Game "${rawLabel}" is not supported by OpenBracket yet; defaulted to ${fallback}.`
  );
  return fallback;
}

function detectFormat(
  raw: string | undefined,
  warnings: string[]
): TournamentFormat {
  if (!raw || !raw.trim()) {
    warnings.push("No format found in the infobox; defaulted to single-elimination.");
    return "single-elimination";
  }
  const text = cleanWikitext(raw).toLowerCase();
  const hasPlayoffs = /playoff|knockout|elim|bracket/.test(text);
  if (/double/.test(text) && /elim/.test(text)) return "double-elimination";
  if (/swiss/.test(text)) return "swiss-playoffs";
  if (/round[ -]?robin/.test(text) && !hasPlayoffs) return "round-robin";
  if (/group/.test(text)) return hasPlayoffs ? "groups-playoffs" : "round-robin";
  if (/round[ -]?robin/.test(text)) return "round-robin";
  if (/elim|bracket|knockout/.test(text)) return "single-elimination";
  warnings.push(
    `Format "${cleanWikitext(raw)}" was not recognised; defaulted to single-elimination.`
  );
  return "single-elimination";
}

function detectQualificationModel(
  formatText: string | undefined,
  qualifierField: string | undefined
): QualificationModel {
  const text = `${cleanWikitext(formatText)} ${cleanWikitext(qualifierField)}`.toLowerCase();
  if (/\bopen\b/.test(text) && /qualif/.test(text)) return "open-qualifier";
  if (/qualif/.test(text)) return "mixed";
  return "invitational";
}

function detectLan(raw: string | undefined): boolean {
  const text = cleanWikitext(raw).toLowerCase();
  return /offline|\blan\b|in-person|in person|on-?site|physical/.test(text);
}

function deriveStatus(
  startDate: string,
  endDate: string,
  now: Date
): TournamentStatus {
  const today = now.toISOString().slice(0, 10);
  if (today < startDate) return "upcoming";
  if (today <= endDate) return "live";
  return "completed";
}

// ---------------------------------------------------------------------------
// Section parsers
// ---------------------------------------------------------------------------

type TemplateLookup = WikitextTemplate[];

function parseSummary(source: string, infobox: WikitextTemplate | undefined): string | null {
  const start = infobox ? infobox.end : 0;
  const rest = source.slice(start);
  const headingIndex = rest.search(/\n\s*(==+)[^\n=]+\1\s*\n/);
  const intro = headingIndex >= 0 ? rest.slice(0, headingIndex) : rest;
  for (const paragraph of intro.split(/\n\s*\n/)) {
    const text = cleanWikitext(paragraph);
    if (text.length >= 10) {
      return text.length > 1000 ? `${text.slice(0, 997).replace(/\s+\S*$/, "")}…` : text;
    }
  }
  return null;
}

const MAP_MODE_LABELS: Record<string, string> = {
  rm: "Random Map",
  reg: "Regicide",
  ew: "Empire Wars",
  dm: "Death Match",
  "1v1": "1v1",
  "2v2": "2v2",
  "3v3": "3v3",
  "4v4": "4v4",
};

function normalizeMapMode(value: string | undefined): string | undefined {
  const text = cleanWikitext(value);
  if (!text) return undefined;
  return MAP_MODE_LABELS[text.toLowerCase()] ?? text;
}

function parseMapPool(infobox: WikitextTemplate | undefined, templates: TemplateLookup): MapPoolItem[] {
  const maps: MapPoolItem[] = [];
  const seen = new Set<string>();
  const push = (name: string, mode: string | undefined, note: string | undefined, custom: string | undefined) => {
    const cleanName = cleanWikitext(name);
    if (!cleanName || /^(-+|tbd|tba|n\/a)$/i.test(cleanName) || seen.has(cleanName.toLowerCase())) return;
    seen.add(cleanName.toLowerCase());
    const cleanMode = normalizeMapMode(mode);
    const isCustom = /^(yes|true|1|y)$/i.test(cleanWikitext(custom)) || /custom/i.test(cleanMode ?? "");
    maps.push({
      name: cleanName,
      mode: cleanMode,
      note: cleanWikitext(note) || undefined,
      ...(isCustom ? { custom: true } : {}),
    });
  };

  for (let i = 1; i <= 20; i++) {
    if (!infobox) break;
    push(
      field(infobox, `map${i}`) ?? "",
      field(infobox, `map${i}mode`),
      field(infobox, `map${i}note`),
      field(infobox, `map${i}custom`)
    );
  }
  if (maps.length > 0 || !infobox) return maps;

  for (const group of templates) {
    if (!/^(json|mappool|mappooltable|map pool|mappool start)$/.test(group.key)) continue;
    const mode = field(group, "title", "name", "category");
    for (let i = 1; i <= 20; i++) {
      push(field(group, `map${i}`) ?? "", mode, undefined, undefined);
    }
  }
  return maps;
}

function cleanSectionTitle(raw: string | undefined): string {
  const text = cleanWikitext(raw);
  return text.replace(/\s*\(\d+\)\s*$/, "").trim();
}

function parseParticipants(templates: TemplateLookup, game: GameSlug): Participant[] {
  const sections = templates.filter((tpl) =>
    /^(participant ?section|participant ?group)$/.test(tpl.key)
  );
  const regionFor = (tpl: WikitextTemplate): string | undefined => {
    let innermost: WikitextTemplate | undefined;
    for (const section of sections) {
      if (contained(tpl, section) && (!innermost || section.start > innermost.start)) {
        innermost = section;
      }
    }
    if (!innermost) return undefined;
    return cleanSectionTitle(field(innermost, "title", "name") ?? innermost.positional[0]) || undefined;
  };

  const participants: Participant[] = [];
  const seen = new Set<string>();
  const add = (name: string, extras: { seed?: string; country?: string; team?: string; region?: string; profileUrl?: string }) => {
    const cleanName = cleanWikitext(name);
    if (!cleanName || /^(-+|tbd|tba|n\/a)$/i.test(cleanName) || seen.has(cleanName.toLowerCase())) return;
    seen.add(cleanName.toLowerCase());
    participants.push({
      id: `p${participants.length + 1}`,
      name: cleanName,
      ...(extras.seed ? { seed: extras.seed } : {}),
      ...(extras.country ? { country: extras.country } : {}),
      ...(extras.team ? { team: extras.team } : {}),
      ...(extras.region ? { region: extras.region } : {}),
      ...(extras.profileUrl ? { profileUrl: extras.profileUrl } : {}),
      confirmed: true,
    });
  };

  for (const tpl of templates) {
    if (/^(participant ?table ?slot|participant ?slot)$/.test(tpl.key)) {
      const link = cleanWikitext(field(tpl, "link", "page"));
      const name = tpl.positional[0] ?? field(tpl, "name") ?? link;
      add(name ?? "", {
        seed: cleanWikitext(field(tpl, "seed")),
        country: normalizeCountry(field(tpl, "flag", "country")),
        team: cleanWikitext(field(tpl, "team")),
        region: cleanWikitext(field(tpl, "region")) ?? regionFor(tpl),
        profileUrl: link ? `https://liquipedia.net/${LIQUIPEDIA_GAME_PATHS[game]}/${link.replaceAll(" ", "_")}` : undefined,
      });
      continue;
    }
    if (/^(participant ?table|participant ?section|participant ?group|participants)$/.test(tpl.key)) {
      for (let i = 1; i <= 128; i++) {
        const name = field(tpl, `p${i}`, `participant${i}`, `team${i}`);
        if (name === undefined) {
          if (i > 8) break;
          continue;
        }
        const link = cleanWikitext(field(tpl, `p${i}link`, `p${i}page`));
        add(name, {
          seed: cleanWikitext(field(tpl, `p${i}seed`)),
          country: normalizeCountry(field(tpl, `p${i}flag`, `p${i}country`)),
          team: cleanWikitext(field(tpl, `p${i}team`)),
          region: cleanSectionTitle(field(tpl, "title", "name") ?? tpl.positional[0]) || undefined,
          profileUrl: link ? `https://liquipedia.net/${LIQUIPEDIA_GAME_PATHS[game]}/${link.replaceAll(" ", "_")}` : undefined,
        });
      }
    }
  }
  return participants;
}

function parsePrizeDistribution(
  templates: TemplateLookup,
  prizePoolUsd: number,
  warnings: string[]
): PrizeDistributionRow[] {
  const rows: PrizeDistributionRow[] = [];
  const containers = templates.filter((tpl) =>
    /^(prize ?pool|solo ?prize ?pool|team ?prize ?pool|prize ?distribution|prize ?pool ?table)$/.test(tpl.key)
  );
  const parsePlace = (raw: string | undefined): { start: number; players: number; label: string } | null => {
    const text = cleanWikitext(raw).toLowerCase().replaceAll("–", "-").replace(/\s+/g, "");
    const range = text.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (end >= start && start >= 1) {
        return { start, players: end - start + 1, label: `${ordinal(start)}–${ordinal(end)}` };
      }
    }
    const single = text.match(/^(\d+)(?:st|nd|rd|th)?$/);
    if (single) return { start: Number(single[1]), players: 1, label: ordinal(Number(single[1])) };
    return null;
  };

  for (const container of containers) {
    const slots = templates.filter((tpl) => tpl.key === "slot" && contained(tpl, container));
    let nextPlace = 1;
    const share = (amount: number) =>
      prizePoolUsd > 0 ? Math.round((amount / prizePoolUsd) * 1000) / 10 : undefined;
    const push = (slot: WikitextTemplate) => {
      const amount = parseAmount(field(slot, "usdprize", "usd prize"));
      const placeText = cleanWikitext(field(slot, "place", "position"));
      const explicit = parsePlace(placeText);
      const count = parseInteger(field(slot, "count", "players"));
      const start = explicit?.start ?? nextPlace;
      const players = Math.max(1, count ?? explicit?.players ?? 1);
      const label = explicit
        ? explicit.label
        : placeText && !/^\d/.test(placeText)
          ? placeText
          : players > 1
            ? `${ordinal(start)}–${ordinal(start + players - 1)}`
            : ordinal(start);
      if (explicit) nextPlace = start + players;
      else if (!placeText) nextPlace += players;
      if (amount === null) return;
      const sharePercent = share(amount);
      rows.push({
        placement: label,
        players,
        amountUsd: amount,
        ...(sharePercent !== undefined ? { sharePercent } : {}),
      });
    };
    for (const slot of slots) push(slot);
    if (slots.length === 0) {
      const amount = parseAmount(field(container, "usdprize"));
      if (amount !== null) {
        const explicit = parsePlace(field(container, "place"));
        const sharePercent = share(amount);
        rows.push({
          placement: explicit?.label ?? "Winner",
          players: explicit?.players ?? 1,
          amountUsd: amount,
          ...(sharePercent !== undefined ? { sharePercent } : {}),
        });
      }
    }
  }

  rows.sort((a, b) => (parseInt(a.placement, 10) || 0) - (parseInt(b.placement, 10) || 0));
  if (rows.length > 0 && prizePoolUsd > 0) {
    const total = rows.reduce((sum, row) => sum + row.amountUsd * row.players, 0);
    if (Math.abs(total - prizePoolUsd) > Math.max(1, prizePoolUsd * 0.01)) {
      warnings.push(
        `Prize distribution totals US$${total.toLocaleString("en-US")} but the infobox prize pool is US$${prizePoolUsd.toLocaleString("en-US")}.`
      );
    }
  }
  return rows;
}

function parseCrew(templates: TemplateLookup): { casters: string[]; admins: string[] } {
  const casters: string[] = [];
  const admins: string[] = [];
  const add = (name: string, role: string | undefined) => {
    const cleanName = cleanWikitext(name);
    if (!cleanName || /^(-+|tbd|n\/a)$/i.test(cleanName)) return;
    const list = /admin|referee|marshal/.test((role ?? "").toLowerCase()) ? admins : casters;
    if (!list.includes(cleanName)) list.push(cleanName);
  };

  for (const tpl of templates) {
    for (const [key, value] of tpl.fields) {
      const commentator = key.match(/^(?:commentator|caster|host|analyst)(\d+)$/);
      if (commentator) add(value, key.replace(/\d+$/, ""));
    }
    if (!/^(broadcasts? ?\/list|broadcast ?list|broadcaster ?card|caster ?card|broadcaster|caster)$/.test(tpl.key)) continue;
    const role = cleanWikitext(field(tpl, "position", "role"));
    const names: string[] = [];
    for (const [key, value] of tpl.fields) {
      if (/^[bc]\d+$/.test(key)) names.push(value);
    }
    if (!/list/.test(tpl.key)) names.push(...tpl.positional);
    for (const name of names) add(name, role);
  }
  return { casters, admins };
}

interface Opponent {
  name: string;
  seed?: string;
  country?: string;
}

function parseOpponent(raw: string | undefined): Opponent {
  if (!raw || !raw.trim()) return { name: "" };
  const nested = extractTemplates(raw)[0];
  if (nested) {
    const name = cleanWikitext(nested.positional[0] ?? nested.fields.get("1") ?? field(nested, "name", "link"));
    const seed = cleanWikitext(field(nested, "seed"));
    const country = normalizeCountry(field(nested, "flag", "country"));
    return { name, ...(seed ? { seed } : {}), ...(country ? { country } : {}) };
  }
  return { name: cleanWikitext(raw) };
}

function parseMatchTemplate(tpl: WikitextTemplate, roundBestOf: number): BracketMatch {
  const scheduledAt = parseDateTimeValue(field(tpl, "date"));
  const bestOfRaw = parseInteger(field(tpl, "bestof", "best of"));
  const bestOf = bestOfRaw && bestOfRaw >= 1 && bestOfRaw <= 15 ? bestOfRaw : roundBestOf;
  const opponentA = parseOpponent(field(tpl, "opponent1", "team1", "p1"));
  const opponentB = parseOpponent(field(tpl, "opponent2", "team2", "p2"));
  const scoreA = parseInteger(field(tpl, "score1"));
  const scoreB = parseInteger(field(tpl, "score2"));
  const winner = cleanWikitext(field(tpl, "winner"));
  const hasResult = (scoreA !== null && scoreB !== null) || winner === "1" || winner === "2";
  const isLive = /^(yes|true|1|y|on)$/i.test(cleanWikitext(field(tpl, "live")));
  const twitch = normalizeChannel(field(tpl, "twitch", "stream"), /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i, "https://twitch.tv/");
  return {
    id: "",
    roundId: "",
    order: 0,
    bestOf,
    ...(scheduledAt ? { scheduledAt } : {}),
    status: isLive ? "live" : hasResult ? "completed" : "pending",
    entrantA: {
      label: opponentA.name || "TBD",
      ...(opponentA.seed ? { seed: opponentA.seed } : {}),
      ...(opponentA.country ? { country: opponentA.country } : {}),
      score: scoreA ?? null,
      ...(winner === "1" ? { winner: true } : winner === "2" ? { winner: false } : {}),
    },
    entrantB: {
      label: opponentB.name || "TBD",
      ...(opponentB.seed ? { seed: opponentB.seed } : {}),
      ...(opponentB.country ? { country: opponentB.country } : {}),
      score: scoreB ?? null,
      ...(winner === "2" ? { winner: true } : winner === "1" ? { winner: false } : {}),
    },
    ...(twitch ? { streamUrl: twitch } : {}),
    ...(field(tpl, "note", "comment") ? { note: cleanWikitext(field(tpl, "note", "comment")) } : {}),
  };
}

const ROUND_TITLES: Record<number, string> = {
  32: "Round of 64",
  16: "Round of 32",
  8: "Round of 16",
  4: "Quarterfinals",
  2: "Semifinals",
  1: "Grand Final",
};

function parseBracket(templates: TemplateLookup, warnings: string[]): {
  rounds: BracketRound[];
  schedule: ScheduleSlot[];
} {
  const containers = templates.filter((tpl) =>
    /^(bracket|matchlist|matches|[0-9]+(?:de|se|double|single)?bracket)$/.test(tpl.key)
  );
  const parsed: { round: number; order: number; match: BracketMatch }[] = [];

  for (const container of containers) {
    const isDoubleElim = /double|\bde\b/i.test(container.positional[0] ?? "");
    const slotKeys = new Map<string, { round: number; order: number }>();
    for (const key of container.fields.keys()) {
      const full = key.match(/^r(\d+)m(\d+)$/);
      if (full) slotKeys.set(key, { round: Number(full[1]), order: Number(full[2]) - 1 });
      const simple = key.match(/^m(\d+)$/);
      if (simple) slotKeys.set(key, { round: 1, order: Number(simple[1]) - 1 });
    }
    const nestedMatches = templates.filter((tpl) => tpl.key === "match" && contained(tpl, container));
    const used = new Set<WikitextTemplate>();
    for (const [key, position] of slotKeys) {
      const value = container.fields.get(key)?.trim();
      if (!value) continue;
      const match = nestedMatches.find((tpl) => !used.has(tpl) && tpl.raw.trim() === value);
      if (!match) continue;
      used.add(match);
      const parsedMatch = parseMatchTemplate(match, 3);
      parsed.push({ ...position, match: parsedMatch });
      if (isDoubleElim) continue;
    }
    if (slotKeys.size > 0 && nestedMatches.length === 0) {
      warnings.push("A bracket template was found but none of its matches use the {{Match}} syntax.");
    }
  }

  parsed.sort((a, b) => a.round - b.round || a.order - b.order);
  const roundNumbers = [...new Set(parsed.map((item) => item.round))].sort((a, b) => a - b);
  const rounds: BracketRound[] = [];
  for (const roundNumber of roundNumbers) {
    const items = parsed.filter((item) => item.round === roundNumber);
    const firstContainer = containers[0];
    const header = cleanWikitext(
      firstContainer ? field(firstContainer, `r${roundNumber}m1header`, `r${roundNumber}header`) : undefined
    ).replace(/\s*\([^)]*\)\s*$/, "").trim();
    const bestOf = items[0]?.match.bestOf ?? 3;
    const firstDated = items.find((item) => item.match.scheduledAt);
    const roundId = `round-${roundNumber}`;
    rounds.push({
      id: roundId,
      title: header || ROUND_TITLES[items.length] || `Round ${roundNumber}`,
      ...(firstDated?.match.scheduledAt
        ? { dateLabel: `${shortDateLabel(firstDated.match.scheduledAt)} · BO${bestOf}` }
        : {}),
      bestOf,
      matches: items.map((item) => ({
        ...item.match,
        id: `R${roundNumber}M${item.order + 1}`,
        roundId,
        order: item.order,
      })),
    });
  }

  for (let r = 0; r < rounds.length - 1; r++) {
    const current = rounds[r];
    const next = rounds[r + 1];
    if (!current || !next || current.matches.length % 2 !== 0) continue;
    if (next.matches.length !== current.matches.length / 2) continue;
    for (const match of current.matches) {
      match.nextMatchId = next.matches[Math.floor(match.order / 2)]?.id;
    }
  }

  const schedule: ScheduleSlot[] = rounds
    .flatMap((round) =>
      round.matches
        .filter((match) => match.scheduledAt)
        .map((match) => ({ round, match }))
    )
    .sort((a, b) => (a.match.scheduledAt ?? "").localeCompare(b.match.scheduledAt ?? ""))
    .map(({ round, match }, index) => {
      const entrantA = match.entrantA.label;
      const entrantB = match.entrantB.label;
      const title =
        entrantA !== "TBD" || entrantB !== "TBD"
          ? `${entrantA} vs ${entrantB}`
          : `${round.title} · Match ${match.order + 1}`;
      const channel = twitchChannelFromUrl(match.streamUrl);
      return {
        id: `s${index + 1}`,
        dayLabel: longDateLabel(match.scheduledAt as string),
        startsAt: match.scheduledAt as string,
        title,
        stage: round.title,
        bestOf: `BO${match.bestOf}`,
        ...(channel ? { streamChannel: channel } : {}),
      };
    });

  return { rounds, schedule };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const INFOBOX_KEYS = /^(infobox league|infobox tournament|leagueinfobox|infobox event)$/;

const KNOWN_INFOBOX_KEYS = new Set([
  "name",
  "shortname",
  "short_name",
  "tickername",
  "game",
  "gameversion",
  "version",
  "patch",
  "type",
  "eventtype",
  "country",
  "city",
  "venue",
  "location",
  "format",
  "sdate",
  "edate",
  "startdate",
  "enddate",
  "date",
  "prizepoolusd",
  "prizepool",
  "matcherino",
  "website",
  "web",
  "homepage",
  "twitch",
  "twitch2",
  "twitch3",
  "youtube",
  "discord",
  "player_number",
  "team_number",
  "participant_number",
  "crowdfunding",
  "crowdfund",
  "crowdfundinggoal",
  "crowdfunding_goal",
  "qualifier",
  "qualifiers",
  "liquipediatier",
  ...Array.from({ length: 5 }, (_, i) => (i === 0 ? "organizer" : `organizer${i + 1}`)),
  ...Array.from({ length: 8 }, (_, i) => `commentator${i + 1}`),
  ...Array.from({ length: 8 }, (_, i) => `caster${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `map${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `map${i + 1}mode`),
  ...Array.from({ length: 20 }, (_, i) => `map${i + 1}note`),
  ...Array.from({ length: 20 }, (_, i) => `map${i + 1}custom`),
]);

const ORGANIZER_KEYS = ["organizer", "organizer2", "organizer3", "organizer4", "organizer5"];

export function parseLiquipediaWikitext(
  wikitext: string,
  options: LiquipediaParseOptions = {}
): LiquipediaImportResult {
  const warnings: string[] = [];
  const now = options.now ?? new Date();
  const source = typeof wikitext === "string" ? wikitext : "";
  const templates = extractTemplates(source);
  const detectedTemplates: string[] = [];
  for (const tpl of templates) {
    if (!detectedTemplates.includes(tpl.name)) detectedTemplates.push(tpl.name);
  }
  const rawFieldsCount = templates.reduce((sum, tpl) => sum + tpl.fieldCount, 0);

  const infobox = templates.find((tpl) => INFOBOX_KEYS.test(tpl.key));
  if (!infobox) {
    warnings.push("No {{Infobox league}} template found; only participant, prize pool and bracket sections can be parsed.");
  }

  const fallbackGame: GameSlug = GAME_SLUGS.includes(options.gameFallback as GameSlug)
    ? (options.gameFallback as GameSlug)
    : "aoe2";
  const game = detectGame(infobox ? field(infobox, "game") : undefined, fallbackGame, warnings);

  const name = cleanWikitext(infobox ? field(infobox, "name") : undefined) || "Imported Tournament";
  if (name === "Imported Tournament") warnings.push("No tournament name found; defaulted to \"Imported Tournament\".");
  const shortName = cleanWikitext(infobox ? field(infobox, "shortname", "short_name", "tickername") : undefined).slice(0, 64);
  const slug = slugify(name);

  const dateField = infobox ? field(infobox, "sdate", "startdate", "start date") : undefined;
  let startDate = parseDateValue(dateField) ?? parseDateValue(infobox ? field(infobox, "date") : undefined);
  let endDate = parseDateValue(infobox ? field(infobox, "edate", "enddate", "end date") : undefined);
  if (!startDate && infobox) {
    const dates = (infobox ? field(infobox, "date") ?? "" : "").match(/\b\d{4}-\d{1,2}-\d{1,2}\b/g) ?? [];
    if (dates.length >= 2) {
      startDate = parseDateValue(dates[0]);
      endDate = parseDateValue(dates[1]);
    }
  }
  if (!startDate) {
    startDate = now.toISOString().slice(0, 10);
    warnings.push("No start date found; defaulted to today.");
  }
  if (!endDate) {
    endDate = startDate;
    warnings.push("No end date found; using the start date.");
  }
  if (endDate < startDate) {
    warnings.push("End date was before the start date; the two were swapped.");
    [startDate, endDate] = [endDate, startDate];
  }

  const formatText = infobox ? field(infobox, "format") : undefined;
  const format = detectFormat(formatText, warnings);
  const qualificationModel = detectQualificationModel(formatText, infobox ? field(infobox, "qualifier", "qualifiers") : undefined);
  const isLan = detectLan(infobox ? field(infobox, "type", "eventtype") : undefined);

  const locationParts = infobox
    ? [field(infobox, "venue"), field(infobox, "city"), field(infobox, "country", "location")]
        .map((part) => cleanWikitext(part))
        .filter((part, index, all) => part && all.indexOf(part) === index)
    : [];
  const location = isLan
    ? locationParts.length > 0
      ? `${locationParts.join(", ")} (LAN)`
      : "LAN"
    : locationParts.length > 0
      ? `Online · ${locationParts.join(", ")}`
      : "Online";

  const organizers = ORGANIZER_KEYS.map((key) => cleanWikitext(infobox ? field(infobox, key) : undefined)).filter(Boolean);
  if (organizers.length === 0) {
    organizers.push("Community");
    warnings.push("No organizer found; defaulted to \"Community\".");
  }
  const organizerSlug = slugify(organizers[0] ?? "community");

  const prizePoolField = infobox ? field(infobox, "prizepool") : undefined;
  const nonUsdPool = /€|£|\bEUR\b|\bGBP\b|\bCZK\b|\bPLN\b/i.test(prizePoolField ?? "");
  const prizePoolUsd = Math.max(
    0,
    parseAmount(infobox ? field(infobox, "prizepoolusd") : undefined) ??
      (nonUsdPool ? 0 : (parseAmount(prizePoolField) ?? 0))
  );
  if (prizePoolUsd === 0 && nonUsdPool) {
    warnings.push("Prize pool is not in USD; set prizePoolUsd manually in the Studio.");
  }

  const summary = parseSummary(source, infobox);
  if (!summary) {
    warnings.push("No intro summary found after the infobox; a placeholder summary was generated.");
  }

  const participants = parseParticipants(templates, game);
  if (participants.length === 0) warnings.push("No participants found in the wikitext.");
  const participantCount = Math.min(
    512,
    Math.max(
      2,
      parseInteger(infobox ? field(infobox, "player_number", "team_number", "participant_number") : undefined) ??
        (participants.length >= 2 ? participants.length : 16)
    )
  );

  const mapPool = parseMapPool(infobox, templates);
  const prizeDistribution = parsePrizeDistribution(templates, prizePoolUsd, warnings);
  const { casters, admins } = parseCrew(templates);
  const { rounds: bracket, schedule } = parseBracket(templates, warnings);

  const DOMAIN_PATTERN = /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i;
  const website = normalizeChannel(infobox ? field(infobox, "website", "web", "homepage") : undefined, DOMAIN_PATTERN, "https://");
  const twitch = normalizeChannel(infobox ? field(infobox, "twitch", "twitch2", "twitch3") : undefined, DOMAIN_PATTERN, "https://twitch.tv/");
  const youtube = normalizeChannel(infobox ? field(infobox, "youtube") : undefined, DOMAIN_PATTERN, "https://youtube.com/@");
  const discord = normalizeChannel(infobox ? field(infobox, "discord") : undefined, DOMAIN_PATTERN, "https://discord.gg/");
  const links: ExternalLinks = {
    ...(website ? { website } : {}),
    ...(twitch ? { twitch } : {}),
    ...(youtube ? { youtube } : {}),
    ...(discord ? { discord } : {}),
  };
  const matcherino = normalizeMatcherino(infobox ? field(infobox, "matcherino") : undefined);
  if (matcherino) {
    links.matcherinoId = matcherino.id;
    links.matcherinoUrl = matcherino.url;
  }
  const crowdfundingEnabled = /^(yes|true|1|y|on)$/i.test(cleanWikitext(infobox ? field(infobox, "crowdfunding", "crowdfund") : undefined));
  const crowdfundingGoalUsd = parseAmount(infobox ? field(infobox, "crowdfundinggoal", "crowdfunding_goal") : undefined);

  if (infobox) {
    const ignored = [...infobox.fields.entries()]
      .filter(([key, value]) => value.trim() !== "" && !KNOWN_INFOBOX_KEYS.has(key))
      .map(([key]) => key);
    if (ignored.length > 0) {
      warnings.push(`Ignored infobox fields with no OpenBracket mapping: ${ignored.join(", ")}.`);
    }
    const liquipediaTier = cleanWikitext(field(infobox, "liquipediatier"));
    if (liquipediaTier) {
      warnings.push(`Liquipedia tier "${liquipediaTier}" ignored; OpenBracket computes tiers deterministically (/rules).`);
    }
  }

  const gameVersion = cleanWikitext(infobox ? field(infobox, "version", "gameversion", "patch") : undefined).slice(0, 80);

  const candidate: TournamentInput = {
    slug,
    name,
    ...(shortName ? { shortName } : {}),
    game,
    ...(gameVersion ? { gameVersion } : {}),
    summary: summary ?? `${name} is a ${GAMES[game].name} tournament imported from Liquipedia and organized by ${organizers.join(" & ")}.`,
    location,
    isLan,
    organizerSlug,
    organizers,
    casters,
    admins,
    startDate,
    endDate,
    status: deriveStatus(startDate, endDate, now),
    format,
    qualificationModel,
    participantCount,
    topRankedCount: 0,
    prizePoolUsd,
    crowdfundingEnabled,
    ...(crowdfundingGoalUsd !== null ? { crowdfundingGoalUsd } : {}),
    participants,
    bracket,
    schedule,
    mapPool,
    prizeDistribution,
    specialRules: [],
    links,
    verifiedOrganizer: false,
  };

  const validated = tournamentInputSchema.safeParse(candidate);
  if (validated.success) {
    return {
      draft: enrichTournamentEntrants(validated.data),
      warnings,
      detectedTemplates,
      rawFieldsCount,
    };
  }

  const issues = validated.error.issues.map((issue) => `${issue.path.join(".") || "draft"}: ${issue.message}`).join("; ");
  warnings.push(`Import produced data that failed OpenBracket validation (${issues}); a safe fallback draft was returned.`);
  const fallback: TournamentInput = tournamentInputSchema.parse({
    ...candidate,
    slug: "imported-tournament",
    name: "Imported Tournament",
    summary: `${name} imported from Liquipedia wikitext.`,
    participants: [],
    bracket: [],
    schedule: [],
    mapPool: [],
    prizeDistribution: [],
    links: {},
  });
  return { draft: fallback, warnings, detectedTemplates, rawFieldsCount };
}
