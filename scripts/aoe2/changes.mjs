import { join } from "node:path";

// Compare sporting facts, not fetch timestamps, display order or file hashes.
// Mirroring the seats of a rematch must not look like a corrected result.
function scoreKeys(rows) {
  const keys = new Map();
  for (const [, , , a, b, x, y, winner, , , , , decision] of rows) {
    if (!x && !y && !winner && !decision) continue;
    const key = JSON.stringify([...(a < b ? [a, b, x, y] : [b, a, y, x]), winner, decision]);
    keys.set(key, (keys.get(key) ?? 0) + 1);
  }
  return keys;
}
export function scoreChanges(before, after) {
  const old = scoreKeys(before),
    updated = scoreKeys(after);
  let revised = 0;
  for (const [key, count] of old) revised += Math.max(0, count - (updated.get(key) ?? 0));
  return revised;
}

const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
const delta = (n) => (n > 0 ? "+" + n : String(n));
const rosterDiff = (a, b) => a.filter((id) => !b.includes(id)).length;

function eventChanges(old, event, prior, latest) {
  if (!old)
    return ["new event", event.start, event.roster.length + " entrants", (event.outcomes ?? 0) + " results"];
  const fields = [];
  if (prior && latest) {
    const changes = scoreChanges(prior.rows, latest.rows);
    if (changes)
      fields.push("REVIEW " + changes + " changed or removed " + (changes === 1 ? "score" : "scores"));
    else if (
      prior.checked !== latest.checked &&
      changed(prior.rows, latest.rows) &&
      old.recorded === event.recorded &&
      old.outcomes === event.outcomes
    )
      fields.push("updated match details");
  } else if (latest) fields.push("first score table");
  if (old.name !== event.name) fields.push("formerly " + old.name);
  if (old.start !== event.start || old.end !== event.end)
    fields.push(old.start + "…" + old.end + " → " + event.start + "…" + event.end);
  if (old.state !== event.state) fields.push(old.state + " → " + event.state);
  if (changed(old.roster, event.roster)) {
    const added = rosterDiff(event.roster, old.roster),
      gone = rosterDiff(old.roster, event.roster);
    if (added || gone) fields.push("roster +" + added + " / −" + gone);
  }
  if ((event.prize ?? null) !== (old.prize ?? null))
    fields.push("prize " + (old.prize ?? "unknown") + " → " + (event.prize ?? "unknown"));
  const count = (event.outcomes ?? 0) - (old.outcomes ?? 0);
  if (count) fields.push(delta(count) + " results");
  if (prior && latest && (old.placement !== event.placement || changed(old.podium, event.podium)))
    fields.push(event.placement === "conflict" ? "REVIEW conflicting standings" : "updated placements");
  return fields;
}
function release(snapshot) {
  const read = (name) => JSON.parse(snapshot.get(join("src", "content", "aoe2", name + ".json")).toString());
  return {
    competition: read("competition"),
    scores: read("results").events,
    official: read("official"),
    patches: read("patches").rows,
    ladder: read("ladder"),
  };
}
export function releaseChanges(before, after) {
  const prev = release(before),
    next = release(after);
  const old = byId(prev.competition.events),
    recent = byId(next.scores),
    prior = byId(prev.scores);
  const players = byId(prev.competition.players),
    official = byId(prev.official);
  const out = [];
  let fresh = 0,
    ratings = 0,
    newcomers = 0;
  for (const e of next.competition.events) {
    const fields = eventChanges(old.get(e.id), e, prior.get(e.id), recent.get(e.id));
    if (!old.has(e.id)) fresh++;
    if (fields.length)
      out.push({ type: "event", id: e.id, title: e.name, fields, url: "https://aoe-elo.com" + e.path });
  }
  for (const p of next.competition.players) {
    const old = players.get(p.id);
    if (old && (p.elo !== old.elo || p.rank !== old.rank)) ratings++;
    if (!old) newcomers++;
    const fields = old
      ? ["name", "country", "team", "aliases"]
          .filter((key) => changed(old[key], p[key]))
          .map((key) => key + " " + (old[key] ?? "—") + " → " + (p[key] ?? "—"))
      : ["new player"];
    if (fields.length)
      out.push({ type: "player", id: p.id, title: p.name, fields, url: "https://aoe-elo.com" + p.path });
  }
  for (const event of next.official) {
    const old = official.get(event.id);
    const fields = old
      ? ["name", "start", "end", "source"]
          .filter((key) => event[key] !== old[key])
          .map((key) => key + " " + old[key] + " → " + event[key])
      : ["new listing", event.start];
    if (fields.length)
      out.push({ type: "calendar", id: event.id, title: event.name, fields, url: event.source });
  }
  const builds = new Set(prev.patches.map((row) => row.version));
  for (const patch of next.patches)
    if (!builds.has(patch.version))
      out.push({
        type: "patch",
        id: patch.version,
        title: patch.kind,
        fields: ["new build", patch.date],
        url: patch.url,
      });
  const accounts = next.ladder.profiles - prev.ladder.profiles;
  return { events: fresh, players: newcomers, ratings, accounts, out };
}

// External names are displayed as text, including in interactive terminals.
const printable = (value) => String(value).replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, " ");
export function reportChanges(before, after, all = false, log = console.log) {
  const { events, players, ratings, accounts, out } = releaseChanges(before, after);
  log(
    "Changes · " +
      events +
      " new events · " +
      players +
      " new players · " +
      ratings +
      " rating or rank updates · " +
      delta(accounts) +
      " net ranked accounts",
  );
  const flagged = out.filter((entry) => entry.fields.some((x) => x.startsWith("REVIEW ")));
  const other = out.filter((entry) => !flagged.includes(entry));
  const shown = all ? out : [...flagged, ...other.slice(0, 8)];
  for (const item of shown) {
    log(printable("  " + item.type + " #" + item.id + " " + item.title + " · " + item.fields.join(" · ")));
    if (all) log("    " + printable(item.url));
  }
  if (shown.length < out.length)
    log(
      "  " +
        (out.length - shown.length) +
        " more records. Use --changes with --dry-run to inspect the full list.",
    );
}
