import { existsSync, readFileSync, writeFileSync, renameSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import { parse, parseFragment } from "parse5";
import { z } from "zod";

export const calendarUrl = "https://www.ageofempires.com/eventscalendar/";
const target = "src/content/aoe2/official.json";
const headers = { "User-Agent": "https://openbrackets.org", Referer: calendarUrl };
const field = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const row = z.object({
  id: z.number().int().positive(),
  title: z.string().trim().min(2).max(140),
  permalink: field,
  start: z.string(),
  end: z.string(),
  external_event_link: z.literal(false),
});
const iso = z.iso.date();

function content(n) {
  return n.nodeName === "#text" ? n.value : (n.childNodes ?? []).map(content).join("");
}
function calendarElement(node) {
  if (
    node.attrs
      ?.find((attr) => attr.name === "class")
      ?.value.split(/\s+/)
      .includes("events__timeline")
  )
    return node;
  for (const child of node.childNodes ?? []) {
    const found = calendarElement(child);
    if (found) return found;
  }
}
async function request() {
  // Same public calendar request used by the event page. No cookies or login.
  const page = await fetch(calendarUrl, { headers, signal: AbortSignal.timeout(20000), redirect: "error" });
  if (!page.ok) throw Error("Calendar page returned " + page.status);
  const nonce = calendarElement(parse(await page.text()))?.attrs.find((a) => a.name === "data-nonce")?.value;
  if (!nonce) throw Error("World’s Edge changed the calendar. Review the public event page.");
  const list = await fetch(new URL("/wp-admin/admin-ajax.php", calendarUrl), {
    method: "POST",
    headers,
    body: new URLSearchParams({ action: "getEvents", nonce }),
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!list.ok || !list.headers.get("content-type")?.includes("application/json"))
    throw Error("World’s Edge calendar is unavailable. Retaining the last reviewed file.");
  return list.json();
}

export function mergeOfficial(list, previous = [], checked = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(list)) throw Error("Invalid event feed");
  iso.parse(checked);
  const result = new Map(),
    paths = new Set();
  for (const raw of list) {
    if (raw?.game !== "age2" || raw.eventType !== "esports") continue;
    const event = row.parse(raw);
    const start = iso.parse(event.start.slice(0, 10)),
      end = iso.parse(event.end.slice(0, 10));
    const name = content(parseFragment(event.title)).trim().replace(/\s+/g, " ");
    if (end < start || name.length < 2 || result.has(event.id) || paths.has(event.permalink))
      throw Error("Duplicate, empty or reversed calendar entry");
    paths.add(event.permalink);
    const old = previous.find((item) => item.id === event.id);
    // Keep canonical OpenBracket URLs stable when the public title changes.
    result.set(event.id, {
      id: event.id,
      slug: old?.slug ?? event.permalink,
      name,
      start,
      end,
      source: "https://www.ageofempires.com/events/" + event.permalink + "/",
      checked,
    });
  }
  if (!result.size) throw Error("No AoE2 events. Review the public calendar before accepting an empty result.");
  for (const old of previous) {
    if (result.has(old.id)) continue;
    if (old.end >= checked)
      throw Error("Upcoming event disappeared. Verify cancellation before changing " + old.name);
    result.set(old.id, old);
  }
  const records = [...result.values()].sort((a, b) => a.id - b.id);
  if (new Set(records.map((e) => e.slug)).size !== records.length)
    throw Error("Duplicate stable calendar address");
  return records;
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { file: { type: "string" } } });
  const old = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : [];
  const data = values.file ? JSON.parse(readFileSync(values.file, "utf8")) : await request();
  const date = (values.file ? statSync(values.file).mtime : new Date()).toISOString().slice(0, 10);
  if (old.some((item) => item.checked > date)) throw Error("Input predates published calendar");
  const events = mergeOfficial(data, old, date);
  for (const event of events) {
    const prior = old.find((item) => event.id === item.id);
    if (!prior || ["name", "source", "start", "end"].some((key) => prior[key] !== event[key]))
      console.log(prior ? "Changed" : "New", event.name, event.start, event.end, event.source);
  }
  const body = JSON.stringify(events, null, 2) + "\n";
  if (!existsSync(target) || readFileSync(target, "utf8") !== body) {
    writeFileSync(target + ".tmp", body);
    renameSync(target + ".tmp", target);
  }
  console.log(events.length, "AoE2 events from the official calendar, including retained historical entries.");
}
