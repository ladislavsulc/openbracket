import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";

export const cupsUrl = "https://goodgame.ru/cups";
type Node = DefaultTreeAdapterMap["node"];
function attr(node: Node, key: string) {
  return "attrs" in node ? node.attrs.find((a) => a.name === key)?.value : undefined;
}
function has(node: Node, value: string) {
  return attr(node, "class")?.split(/\s+/).includes(value);
}
function visit(node: Node, fn: (node: Node) => void) {
  fn(node);
  if ("childNodes" in node) for (const child of node.childNodes) visit(child, fn);
}
function content(node: Node): string {
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(content).join("") : "";
}

const months = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(" ");
const iso = z.iso.date();
// A short day and month confirm only that part of a reviewed date. Never
// assign a year, time zone or UTC time to a localized label.
function dayLabel(raw: string) {
  const [day, month, year] = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s|$)/)?.slice(1) ?? [];
  if (day) {
    const value = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
    return iso.safeParse(value).success ? value : null;
  }
  const short = raw.toLowerCase().match(/^(\d{1,2}) ([а-я]+)(?:$| в )/u);
  if (!short) return null;
  const md = String(1 + months.indexOf(short[2])).padStart(2, "0") + "-" + short[1].padStart(2, "0");
  return iso.safeParse("2000-" + md).success ? md : null;
}

export type CupCheck = {
  source: string;
  expected?: string;
  dates: string[];
  reason: "new registration" | "different date" | "date unclear" | "not shown" | "check title" | null;
};

export function checkCups(
  html: string,
  reviewed: readonly { source: string; start: string }[],
  today: string,
): CupCheck[] {
  iso.parse(today);
  const known = new Map(
    reviewed
      .filter((row) => row.source.startsWith(cupsUrl + "/rusaoc-cup-"))
      .map((row) => [row.source, row.start]),
  );
  const found = new Map<string, { dates: Set<string>; mismatch: boolean }>();
  let rows = 0;
  visit(parse(html), (node) => {
    if (has(node, "cup-title")) rows++;
    if (node.nodeName !== "a") return;
    const path = attr(node, "href");
    const id = path?.match(/^\/cups\/rusaoc-cup-(\d{1,6})-\d{1,10}$/)?.[1];
    if (!path || !id) return;
    const source = new URL(path, cupsUrl).href;
    const item = found.get(source) ?? { dates: new Set<string>(), mismatch: false };
    visit(node, (itemNode) => {
      const text = () => content(itemNode).trim().replace(/\s+/g, " ");
      if (has(itemNode, "date")) {
        const label = dayLabel(text());
        if (label) item.dates.add(label);
      }
      if (has(itemNode, "cup-title") || has(itemNode, "tourney-name")) {
        if (text().match(/^RUSAOC\s+CUP\s+(\d+)\b/i)?.[1] !== id) item.mismatch = true;
      }
    });
    found.set(source, item);
  });
  if (!rows) throw Error("The registration list is unavailable or has changed.");
  const output: CupCheck[] = [];
  for (const [source, item] of found) {
    const expected = known.get(source);
    const dates = [...item.dates].sort();
    const reason = item.mismatch
      ? "check title"
      : !expected
        ? "new registration"
        : !dates.length
          ? "date unclear"
          : dates.some((day) => (day.length === 10 ? day !== expected : day !== expected.slice(5)))
            ? "different date"
            : null;
    output.push({ source, expected, dates, reason });
  }
  for (const [source, expected] of known)
    if (expected >= today && !found.has(source))
      output.push({ source, expected, dates: [], reason: "not shown" });
  return output.sort((a, b) => a.source.localeCompare(b.source, "en", { numeric: true }));
}
