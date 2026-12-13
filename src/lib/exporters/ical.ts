export const ICAL_PRODID = "-//OpenBracket//Esports Calendar//EN";

/** RFC 5545 §3.1: content lines longer than 75 octets must be folded. */
const ICAL_LINE_LIMIT = 75;

// RFC 5545 §3.3.11 forbids these controls inside TEXT values (tab is allowed).
const ICAL_FORBIDDEN_CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ICAL_TOKEN_CONTROLS = /[\u0000-\u001F\u007F]/g;
const LINE_BREAKS = /\r\n|\r|\n/g;

/** Escapes a TEXT value per RFC 5545 §3.3.11. */
export function escapeIcalText(value: string): string {
  return value
    .replace(ICAL_FORBIDDEN_CONTROLS, "")
    .replace(/\\/g, "\\\\")
    .replace(LINE_BREAKS, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Strips CR/LF and other controls from values interpolated into structured properties (UID). */
export function icalToken(value: string): string {
  return value.replace(ICAL_TOKEN_CONTROLS, "");
}

export function icalCategories(...values: string[]): string {
  return values.map(escapeIcalText).join(",");
}

function utf8CharLength(char: string): number {
  const codePoint = char.codePointAt(0) ?? 0;
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

/** Length of a string in UTF-8 octets (the unit RFC 5545 folds on). */
export function icalOctetLength(value: string): number {
  let total = 0;
  for (const char of value) total += utf8CharLength(char);
  return total;
}

/** Folds a content line at 75 octets with a CRLF + single space continuation. */
export function foldIcalLine(line: string, limit = ICAL_LINE_LIMIT): string {
  if (icalOctetLength(line) <= limit) return line;
  const segments: string[] = [];
  let current = "";
  let length = 0;
  for (const char of line) {
    const size = utf8CharLength(char);
    if (length + size > limit) {
      segments.push(current);
      current = " ";
      length = 1;
    }
    current += char;
    length += size;
  }
  segments.push(current);
  return segments.join("\r\n");
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** `YYYY-MM-DDTHH:mm:ssZ` → `YYYYMMDDTHHmmssZ`. */
export function toIcalUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

export function calendarDocument(title: string, events: string[], description?: string) {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${ICAL_PRODID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcalText(title)}`,
    "X-WR-TIMEZONE:UTC",
  ];
  if (description) lines.push("X-WR-CALDESC:" + escapeIcalText(description));
  lines.push(...events, "END:VCALENDAR");
  return lines.map((line) => foldIcalLine(line)).join("\r\n") + "\r\n";
}
