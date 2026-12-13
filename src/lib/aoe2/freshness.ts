import { EO } from "./calendar";
import type { Competition, Competitor } from "./catalog";
import type { Catalog } from "./client";

type RecordFields = Record<string, unknown>;
type Feed = { checked: string; rows: RecordFields[] };
const date = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const natural = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const text = (value: unknown): value is string =>
  typeof value === "string" && !!value.trim() && value.length <= 250;

function path(url: unknown, type: string, id: number) {
  if (typeof url !== "string") throw Error("Missing source");
  const parsed = new URL(url, EO);
  if (parsed.origin !== EO || !parsed.pathname.startsWith("/" + type + "/" + id + "/"))
    throw Error("Unknown source");
  return parsed.pathname;
}

function overlay<T extends { id: number }>(
  previous: T[],
  feed: Feed,
  asOf: string,
  convert: (row: RecordFields, prior?: T) => T,
): T[] {
  if (
    !Array.isArray(feed.rows) ||
    feed.rows.length < previous.length ||
    feed.rows.length > 10000 ||
    !date(feed.checked?.slice(0, 10)) ||
    !Number.isFinite(Date.parse(feed.checked)) ||
    Date.parse(feed.checked) < Date.parse(asOf) ||
    Date.parse(feed.checked) > Date.now() + 300000
  )
    throw Error("Outdated or incomplete index");
  const unmatched = new Map(previous.map((p) => [p.id, p]));
  const seen = new Set<number>();
  const result = feed.rows.map((row) => {
    if (!natural(row.id) || !text(row.name) || seen.has(row.id)) throw Error("Invalid identity");
    seen.add(row.id);
    const prior = unmatched.get(row.id);
    unmatched.delete(row.id);
    return convert(row, prior);
  });
  if (unmatched.size) throw Error("Missing records");
  return result;
}

export function updatePlayers(catalog: Pick<Catalog, "players" | "asOf">, feed: Feed): Competitor[] {
  const teams = new Set(catalog.players.map((p) => p.team));
  return overlay(catalog.players, feed, catalog.asOf, (row, old) => {
    const { rank, elo, peak, team, lastPlayed } = row;
    if (
      (rank !== null && !natural(rank)) ||
      (elo !== null && !natural(elo)) ||
      (peak !== null && !natural(peak) && peak !== 0) ||
      (team !== null && !text(team)) ||
      (lastPlayed !== null && !date(lastPlayed))
    )
      throw Error("Invalid player statistics");
    const id = Number(row.id);
    return {
      ...old,
      id,
      name: String(row.name),
      rank,
      elo,
      peak,
      team,
      lastPlayed,
      path: path(row.url, "player", id),
      sourceOnly: !old,
      newTeam: !!team && !teams.has(team),
    };
  });
}

export function updateEvents(catalog: Pick<Catalog, "events" | "asOf">, feed: Feed): Competition[] {
  return overlay(catalog.events, feed, catalog.asOf, (row, old) => {
    const { start, end, state } = row;
    if (!date(start) || !date(end) || end < start || !text(state)) throw Error("Invalid event dates");
    const id = Number(row.id);
    const reviewedEnd = old?.evidence?.end ?? end;
    if (start > reviewedEnd) throw Error("Inconsistent tournament dates");
    return {
      ...old,
      id,
      name: String(row.name),
      path: path(row.url, "tournament", id),
      emptyRecord:
        old?.name === row.name && old?.start === start && old?.end === end ? old?.emptyRecord : undefined,
      start,
      end: reviewedEnd,
      state,
      listedEnd: reviewedEnd === end ? undefined : end,
      roster: old?.roster ?? [],
      series: old?.series ?? null,
      checked: old?.checked ?? null,
      sourceOnly: !old,
    };
  });
}

const pending = new Map<string, Promise<Feed | null>>();
function read(name: "players" | "tournaments") {
  let response = pending.get(name);
  if (!response) {
    response = fetch("/api/v1/aoe2/feed/" + name, { signal: AbortSignal.timeout(12000) })
      .then(async (r) => (r.status === 200 ? ((await r.json()) as Feed) : null))
      .catch(() => null);
    pending.set(name, response);
  }
  return response;
}

// An individual profile already embeds its own release record. Validate the
// matching live row without downloading the archive or allocating every entry.
export async function latestPlayer(initial: Competitor, asOf: string) {
  const feed = await read("players");
  if (!feed) return null;
  const rows = feed.rows.filter((row) => row.id === initial.id);
  const [player] = updatePlayers({ asOf, players: [initial] }, { ...feed, rows });
  return { player, checked: feed.checked.slice(0, 10) };
}

export async function latestEvent(id: number, asOf: string) {
  const feed = await read("tournaments");
  if (!feed) return null;
  const rows = feed.rows.filter((row) => row.id === id);
  const [event] = updateEvents({ asOf, events: [] }, { ...feed, rows });
  return event ? { event, checked: feed.checked.slice(0, 10) } : null;
}

export type FeedSelection = "players" | "tournaments" | "both";
export async function freshCatalog(base: Catalog, selection: FeedSelection = "both"): Promise<Catalog> {
  const [people, tournaments] = await Promise.all([
    selection !== "tournaments" ? read("players") : null,
    selection !== "players" ? read("tournaments") : null,
  ]);
  const result = { ...base };
  // Treat sources independently. A broken event update cannot suppress a valid ranking.
  if (people) {
    try {
      result.players = updatePlayers(base, people);
      result.playersChecked = people.checked;
    } catch {
      /* use the release */
    }
  }
  if (tournaments) {
    try {
      result.events = updateEvents(base, tournaments);
      result.eventsChecked = tournaments.checked;
    } catch {
      /* use the release */
    }
  }
  return result;
}
