import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { SEED_TOURNAMENTS } from "../../src/db/seed-data";
import { reviewedEventId } from "../../src/lib/aoe2/calendar";
import type { ScoreSheet, TournamentResults } from "../../src/lib/aoe2/series";
import { editAccessApi } from "../../src/lib/studio/policy";
import { compareSheet, importSheet } from "../../src/lib/studio/score-import";
import type { BracketRound, TournamentRecord } from "../../src/lib/types";

export interface HostedSyncPlan {
  slug: string;
  updatedAt: string;
  eloId?: number;
  importedCount: number;
  statusFrom?: TournamentRecord["status"];
  statusTo?: TournamentRecord["status"];
  summary: string;
  patch: {
    bracket?: BracketRound[];
    status?: TournamentRecord["status"];
    mapPool?: TournamentRecord["mapPool"];
    specialRules?: TournamentRecord["specialRules"];
  };
}

export function expectedStatus(
  status: TournamentRecord["status"],
  startDate: string,
  endDate: string,
  today: string,
): TournamentRecord["status"] {
  if (status === "completed" || status === "cancelled") return status;
  if (endDate && endDate < today) return "completed";
  if (status === "upcoming" && startDate && startDate <= today) return "live";
  return status;
}

export function planHostedSync(
  tournaments: TournamentRecord[],
  sheets: ReadonlyMap<number, ScoreSheet>,
  today: string,
): HostedSyncPlan[] {
  const plans: HostedSyncPlan[] = [];
  for (const tournament of tournaments) {
    const nextStatus = expectedStatus(tournament.status, tournament.startDate, tournament.endDate, today);
    const statusChanged = nextStatus !== tournament.status;
    let nextBracket: BracketRound[] | undefined;
    let importedCount = 0;
    let eloId: number | undefined;

    if (tournament.game === "aoe2") {
      eloId = reviewedEventId(tournament);
      const sheet = eloId ? sheets.get(eloId) : undefined;
      if (sheet) {
        const comparison = compareSheet(tournament, sheet);
        if (comparison.candidates.length > 0) {
          const selected = new Set(comparison.candidates.map((candidate) => candidate.key));
          nextBracket = importSheet(tournament, sheet, selected);
          importedCount = comparison.candidates.length;
        }
      }
    }

    if (!nextBracket && !statusChanged) continue;

    const parts: string[] = [];
    if (importedCount > 0 && eloId) {
      parts.push(`synced ${importedCount} ${importedCount === 1 ? "match" : "matches"} from AoE Tournament Elo #${eloId}`);
    }
    if (statusChanged) {
      parts.push(`status ${tournament.status} → ${nextStatus}`);
    }

    plans.push({
      slug: tournament.slug,
      updatedAt: tournament.updatedAt,
      eloId,
      importedCount,
      statusFrom: statusChanged ? tournament.status : undefined,
      statusTo: statusChanged ? nextStatus : undefined,
      summary: `Automated sync: ${parts.join("; ")}.`,
      patch: {
        ...(nextBracket ? { bracket: nextBracket } : {}),
        ...(statusChanged ? { status: nextStatus } : {}),
      },
    });
  }
  return plans;
}

export async function syncHosted(
  origin: string,
  sheets: ReadonlyMap<number, ScoreSheet>,
  { today, dryRun, editorKey }: { today: string; dryRun: boolean; editorKey?: string },
) {
  const site = new URL(origin);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
  if (site.origin !== origin || !(site.protocol === "https:" || (local && site.protocol === "http:")))
    throw new Error("Use an HTTPS origin or a local development server.");
  const key = dryRun ? undefined : editorKey?.trim();
  if (!dryRun && !key) throw new Error("Set OPENBRACKET_EDITOR_KEY for hosted sync or use --dry-run.");

  const reviewer: Record<string, string> = key ? { Authorization: `Bearer ${key}` } : {};
  async function request(path: string, init: RequestInit = {}) {
    const response = await fetch(origin + path, {
      ...init,
      redirect: "error",
      headers: {
        Accept: "application/json",
        "User-Agent": "OpenBracket-Sync/0.1 (+https://openbrackets.org)",
        ...init.headers,
      },
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401 || response.status === 403)
      throw new Error(`Hosted sync denied (HTTP ${response.status}). Check OPENBRACKET_EDITOR_KEY on both sides.`);
    if (!response.ok && !(init.method === "PATCH" && response.status === 412))
      throw new Error(`${init.method ?? "GET"} ${path} failed with HTTP ${response.status}`);
    return response;
  }

  const list = await request("/api/v1/tournaments");
  const listed = await list.json();
  const summaries: TournamentRecord[] = Array.isArray(listed) ? listed : listed.tournaments;
  // Verify reviewer access even on quiet days, before any public or protected writes.
  if (key && summaries.length) {
    const access = await request(editAccessApi(summaries[0].slug), { headers: reviewer });
    if (typeof (await access.json()).stamp !== "string") throw new Error("Cannot verify reviewer access.");
  }
  const records: TournamentRecord[] = [];
  for (const item of summaries) {
    const detail = await request(`/api/v1/tournaments/${encodeURIComponent(item.slug)}?editing=1`);
    records.push((await detail.json()).tournament);
  }

  const plans = planHostedSync(records, sheets, today);

  // One reviewed publication against the original hosted revision. A later
  // organizer edit (including a restoration) must always win. Retire after use.
  const event = records.find((t) => t.slug === "king-of-europe-2027");
  if (
    (dryRun || process.env.GITHUB_EVENT_NAME === "workflow_dispatch") &&
    origin === "https://openbrackets.org" &&
    event?.id === "a4cde37d-6313-475c-bdaa-8675bf22e3ee" &&
    event.updatedAt === "2026-12-08T04:39:53.593Z" &&
    event.game === "aoe2" && event.status === "upcoming" && event.verifiedOrganizer
  ) {
    if (plans.length) throw Error("Review other pending changes separately before publishing the maps.");
    const { mapPool, specialRules } = SEED_TOURNAMENTS.find((t) => t.slug === event.slug)!;
    plans.push({
      slug: event.slug,
      updatedAt: event.updatedAt,
      importedCount: 0,
      summary: "Updated all nine maps, Random Map lobby settings and regional civilization pools from https://kingofeurope.site/#maps.",
      patch: { mapPool, specialRules },
    });
  }
  if (!plans.length) {
    console.log(`Checked ${records.length} hosted tournaments (${today}) · no updates needed.`);
    return;
  }

  let applied = 0;
  let skipped = 0;
  for (const plan of plans) {
    if (dryRun) {
      console.log(`[dry-run] ${plan.slug}: ${plan.summary}`);
      continue;
    }
    const response = await request(`/api/v1/tournaments/${encodeURIComponent(plan.slug)}`, {
      method: "PATCH",
      headers: {
        ...reviewer,
        "Content-Type": "application/json",
        "If-Match": JSON.stringify(plan.updatedAt),
      },
      body: JSON.stringify({ actor: "OpenBracket AoE2 Sync", editSummary: plan.summary, ...plan.patch }),
    });
    if (response.status === 412) {
      skipped++;
      console.log(`Skipped ${plan.slug} (modified concurrently): ${plan.summary}`);
    } else {
      applied++;
      console.log(`Updated ${plan.slug}: ${plan.summary}`);
    }
  }

  if (!dryRun) {
    console.log(`Hosted sync complete · ${applied} updated · ${skipped} skipped.`);
  }
}

async function run() {
  const { values } = parseArgs({
    options: {
      origin: { type: "string", default: process.env.OPENBRACKET_ORIGIN || "https://openbrackets.org" },
      "dry-run": { type: "boolean", default: false },
      today: { type: "string", default: new Date().toISOString().slice(0, 10) },
      results: { type: "string", default: "src/content/aoe2/results.json" },
    },
  });
  const archive = JSON.parse(readFileSync(values.results, "utf8")) as TournamentResults;
  const sheets = new Map(archive.events.map((sheet) => [sheet.id, sheet]));
  await syncHosted(values.origin.replace(/\/+$/, ""), sheets, {
    today: values.today,
    dryRun: values["dry-run"],
    editorKey: process.env.OPENBRACKET_EDITOR_KEY,
  });
}

const isMain = Boolean(process.argv[1]) && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  run().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
