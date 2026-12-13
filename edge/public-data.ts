import { organizerDirectory, type HostedEvent } from "../src/db/organizer-record";
import type { D1Database } from "@cloudflare/workers-types";
import { filterTournaments, rowToTournament, teamSizeSql } from "../src/db/tournament-record";
import { playerHistory, playerList, toPublicAppearance } from "../src/db/player-record";
import { mapList, type MapFilters, type MapTournament } from "../src/db/map-record";
import { calculateTier, type TierInput } from "../src/lib/rules/tier-calculator";
import { parseJson } from "../src/db/tournament-record";
import { localIndex, type StoredProfile } from "../src/lib/aoe2/local";
import { publicAccess } from "../src/lib/studio/policy";
import { GAME_SLUGS, TIERS, TOURNAMENT_STATUSES } from "../src/lib/tournament-values";
import { apiError, apiJson, PUBLIC_CACHE_CONTROL, readQuery } from "../src/lib/integrations/api-http";
import { buildStreamLinks, toPublicRevision, toPublicTournament } from "../src/lib/integrations/public-data";
import type { RevisionRecord } from "../src/lib/types";

export type RecordRow = Parameters<typeof rowToTournament>[0];

// Use the same typed columns, defaults and tier rules as the Drizzle reader.
// SQLite stores booleans as integers and uses snake_case column names.
export const columns = `id, slug, name, short_name AS shortName,
  game, game_version AS gameVersion, summary, location,
  is_lan AS isLan, organizer_slug AS organizerSlug, organizers_json AS organizersJson, casters_json AS castersJson,
  admins_json AS adminsJson, logo_svg AS logoSvg, logo_url AS logoUrl, accent_color AS accentColor,
  start_date AS startDate, end_date AS endDate, status, format,
  ${teamSizeSql} AS teamSize, qualification_model AS qualificationModel, participant_count AS participantCount, top_ranked_count AS topRankedCount, prize_pool_usd AS prizePoolUsd,
  crowdfunding_enabled AS crowdfundingEnabled, crowdfunding_goal_usd AS crowdfundingGoalUsd, participants_json AS participantsJson, bracket_json AS bracketJson,
  schedule_json AS scheduleJson, map_pool_json AS mapPoolJson, prize_distribution_json AS prizeDistributionJson, special_rules_json AS specialRulesJson,
  links_json AS linksJson, verified_organizer AS verifiedOrganizer, computed_tier AS computedTier, tier_score AS tierScore,
  created_at AS createdAt, updated_at AS updatedAt`;
export function toRecord(row: RecordRow) {
  return rowToTournament({
    ...row,
    isLan: Boolean(row.isLan),
    verifiedOrganizer: Boolean(row.verifiedOrganizer),
    crowdfundingEnabled: Boolean(row.crowdfundingEnabled),
  });
}
const detailSql = `SELECT ${columns}, EXISTS (
  SELECT 1 FROM site_meta WHERE key = 'studio:owner:' || tournaments.id
) AS owned FROM tournaments WHERE slug = ?1 LIMIT 1`;
export const revisionsSql = `SELECT id, tournament_slug AS tournamentSlug, actor, action, summary, diff_json AS diffJson,
  created_at AS createdAt FROM revisions WHERE tournament_slug = ?1 ORDER BY created_at DESC LIMIT 50`;

function field<T extends string>(choices: readonly T[], value?: string): value is T | undefined {
  return value === undefined || choices.some((v) => v === value);
}

export const playersSql = `SELECT slug, name, full_name AS fullName, game, country, country_name AS countryName, region,
  team, role, bio, achievements_json AS achievementsJson, earnings_usd AS earningsUsd,
  avatar_url AS avatarUrl, links_json AS linksJson, created_at AS createdAt, updated_at AS updatedAt
  FROM players ORDER BY name ASC`;

// Map pages never need bracket trees, artwork, schedules or player lists.
type MapRow = Omit<MapTournament, "computedTier" | "mapPool"> & TierInput & { mapPoolJson: string };
export async function readMaps(db: D1Database, filters?: MapFilters) {
  const { results } = await db
    .prepare(
      `SELECT slug,name,game,start_date AS startDate,end_date AS endDate,
    status,prize_pool_usd AS prizePoolUsd,location,is_lan AS isLan,participant_count AS participantCount,
    top_ranked_count AS topRankedCount,format,qualification_model AS qualificationModel,
    verified_organizer AS verifiedOrganizer,map_pool_json AS mapPoolJson
    FROM tournaments WHERE map_pool_json <> '[]' ORDER BY start_date DESC, slug ASC`,
    )
    .all<MapRow>();
  const entries = results.map((row) => {
    const event = { ...row, isLan: Boolean(row.isLan), verifiedOrganizer: Boolean(row.verifiedOrganizer) };
    return {
      ...event,
      mapPool: parseJson<MapTournament["mapPool"]>(row.mapPoolJson, []),
      computedTier: calculateTier(event).tier,
    };
  });
  return mapList(entries, filters);
}

async function directory(request: Request, db: D1Database, kind: string, slug?: string) {
  const { game, q, region, format } = readQuery(request);
  if (slug && (format === "markdown" || request.headers.get("accept")?.includes("text/markdown"))) return;
  if (
    !field(GAME_SLUGS, game) ||
    (q !== undefined && !q.trim()) ||
    (kind === "players" && region !== undefined && !region.trim())
  )
    return;
  const options = { cache: PUBLIC_CACHE_CONTROL, headers: { Vary: "Accept" } };
  if (kind === "maps") {
    const maps = await readMaps(db, slug ? undefined : { game, search: q });
    if (!slug) return apiJson({ count: maps.length, maps }, { cache: PUBLIC_CACHE_CONTROL });
    const map = maps.find((m) => m.slug === slug);
    return map ? apiJson({ map }, options) : apiError(404, "not_found", `No map with slug "${slug}".`);
  }
  const tournaments = db.prepare(`SELECT ${columns} FROM tournaments ORDER BY start_date DESC, slug ASC`);
  const [competition, people] = await db.batch([tournaments, db.prepare(playersSql)]);
  const all = (competition.results as unknown as RecordRow[]).map(toRecord);
  const players = playerList(
    people.results as unknown as Parameters<typeof playerList>[0],
    all,
    slug ? undefined : { game, search: q, region },
  );
  if (!slug) return apiJson({ count: players.length, players }, { cache: PUBLIC_CACHE_CONTROL });
  const player = players.find((p) => p.slug === (slug === "yo" ? "mr-yo" : slug));
  if (!player) return apiError(404, "not_found", `No player with slug "${slug}".`);
  return apiJson({ player, tournaments: playerHistory(player, all).map(toPublicAppearance) }, options);
}

/** Small read-only handlers. Defer invalid filters, alternate formats and all
 * writes to the app so every mutation still goes through its full checks. */
export async function readPublicData(request: Request, db: D1Database) {
  const url = new URL(request.url);
  if (!["GET", "HEAD"].includes(request.method) || request.headers.has("range")) return;
  if (url.pathname === "/api/v1/organizers") {
    const [people, events] = await db.batch([
      db.prepare(`SELECT slug, name, handle, role, bio, verified, verified_reason AS verifiedReason,
        website, discord, twitch, x, games_json AS gamesJson, created_at AS createdAt
        FROM organizers ORDER BY name ASC, slug ASC`),
      db.prepare(`SELECT slug, name, game, organizer_slug AS organizerSlug, verified_organizer AS verifiedOrganizer,
        start_date AS startDate, end_date AS endDate, status, updated_at AS updatedAt, participant_count AS participantCount,
        json_array_length(participants_json) AS entrants, json_array_length(schedule_json) AS scheduleSlots,
        json_array_length(bracket_json) AS rounds FROM tournaments ORDER BY start_date DESC, slug ASC`),
    ]);
    return apiJson(
      organizerDirectory(
        people.results as unknown as Parameters<typeof organizerDirectory>[0],
        events.results as unknown as HostedEvent[],
      ),
      { cache: PUBLIC_CACHE_CONTROL },
    );
  }
  const directoryPath = url.pathname.match(/^\/api\/v1\/(maps|players)(?:\/([a-z0-9-]{1,128}))?$/);
  if (directoryPath) return directory(request, db, directoryPath[1], directoryPath[2]);
  const local = url.pathname === "/api/v1/aoe2/local";
  if (local || url.pathname === "/api/v1/tournaments") {
    const { game, status, tier, q } = local ? { game: "aoe2" } : readQuery(request);
    if (
      !field(GAME_SLUGS, game) ||
      !field(TIERS, tier) ||
      !field(TOURNAMENT_STATUSES, status) ||
      (q !== undefined && !q.trim())
    )
      return;
    const sql = `SELECT ${columns} FROM tournaments ${game ? "WHERE game = ?1 " : ""}ORDER BY start_date DESC, slug ASC`;
    const query = db.prepare(sql);
    const events = game ? query.bind(game) : query;
    if (local) {
      const [matches, profiles] = await db.batch([
        events,
        db.prepare(`SELECT slug, name, country, team, links_json AS linksJson
        FROM players WHERE game='aoe2' ORDER BY name ASC, slug ASC`),
      ]);
      return apiJson(
        localIndex(
          (matches.results as unknown as RecordRow[]).map(toRecord),
          profiles.results as unknown as StoredProfile[],
        ),
        { cache: PUBLIC_CACHE_CONTROL },
      );
    }
    const { results } = await events.all<RecordRow>();
    const list = filterTournaments(results.map(toRecord), { status, tier, search: q });
    const data = { count: list.length, tournaments: list.map(toPublicTournament) };
    return apiJson(data, { cache: PUBLIC_CACHE_CONTROL });
  }

  const slug = url.pathname.match(/^\/api\/v1\/tournaments\/([a-z0-9-]{2,96})$/)?.[1];
  if (!slug) return;
  const editing = url.searchParams.get("editing") === "1";
  if (
    !editing &&
    (url.searchParams.get("format") === "markdown" || request.headers.get("accept")?.includes("text/markdown"))
  )
    return;

  if (editing && request.method === "HEAD") {
    const stamp = await db
      .prepare("SELECT updated_at FROM tournaments WHERE slug = ?1")
      .bind(slug)
      .first<string>("updated_at");
    return stamp
      ? apiJson(null, { headers: { Vary: "Accept", ETag: JSON.stringify(stamp) } })
      : apiError(404, "not_found", `No tournament with slug "${slug}".`);
  }

  const detail = db.prepare(detailSql).bind(slug);
  const [detailResult, changes] = await db.batch(
    editing ? [detail] : [detail, db.prepare(revisionsSql).bind(slug)],
  );
  const row = detailResult.results[0] as unknown as (RecordRow & { owned: number }) | undefined;
  if (!row) return apiError(404, "not_found", `No tournament with slug "${slug}".`);
  const tournament = toRecord(row);
  const headers = { Vary: "Accept", ETag: JSON.stringify(tournament.updatedAt) };
  if (editing) {
    const access = row.owned ? "private" : publicAccess(tournament.verifiedOrganizer);
    return apiJson({ tournament, access }, { headers });
  }
  const revisions = (changes.results as unknown as RevisionRecord[]).map(toPublicRevision);
  return apiJson(
    { ...toPublicTournament(tournament), streams: buildStreamLinks(tournament.links), revisions },
    { cache: PUBLIC_CACHE_CONTROL, headers },
  );
}
