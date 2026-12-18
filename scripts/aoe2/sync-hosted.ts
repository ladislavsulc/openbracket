import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { reviewedEventId } from "../../src/lib/aoe2/calendar";
import type { ScoreSheet, TournamentResults } from "../../src/lib/aoe2/series";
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

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "OpenBracket-Sync/0.1 (+https://openbrackets.org)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`GET ${url} failed with HTTP ${response.status}`);
  return (await response.json()) as T;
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

  const origin = values.origin.replace(/\/+$/, "");
  const editorKey = process.env.OPENBRACKET_EDITOR_KEY?.trim() || "";
  const archive = JSON.parse(readFileSync(values.results, "utf8")) as TournamentResults;
  const sheets = new Map(archive.events.map((sheet) => [sheet.id, sheet]));

  const listed = await fetchJson<{ tournaments?: TournamentRecord[] } | TournamentRecord[]>(
    `${origin}/api/v1/tournaments`,
  );
  const summaries = Array.isArray(listed) ? listed : (listed.tournaments ?? []);
  const records: TournamentRecord[] = [];
  for (const item of summaries) {
    records.push(await fetchJson<TournamentRecord>(`${origin}/api/v1/tournaments/${item.slug}`));
  }

  const plans = planHostedSync(records, sheets, values.today);
  if (!plans.length) {
    console.log(`Checked ${records.length} hosted tournaments (${values.today}) · no updates needed.`);
    return;
  }

  let applied = 0;
  let skipped = 0;
  for (const plan of plans) {
    if (values["dry-run"]) {
      console.log(`[dry-run] ${plan.slug}: ${plan.summary}`);
      continue;
    }
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "If-Match": JSON.stringify(plan.updatedAt),
      "User-Agent": "OpenBracket-Sync/0.1 (+https://openbrackets.org)",
    };
    if (editorKey) headers["X-OpenBracket-Editor-Key"] = editorKey;

    const response = await fetch(`${origin}/api/v1/tournaments/${plan.slug}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        actor: "OpenBracket AoE2 Sync",
        editSummary: plan.summary,
        ...plan.patch,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (response.ok) {
      applied++;
      console.log(`Updated ${plan.slug}: ${plan.summary}`);
    } else if (response.status === 403) {
      skipped++;
      console.log(`Skipped ${plan.slug} (protected — set OPENBRACKET_EDITOR_KEY): ${plan.summary}`);
    } else if (response.status === 412) {
      skipped++;
      console.log(`Skipped ${plan.slug} (modified concurrently): ${plan.summary}`);
    } else {
      const text = await response.text().catch(() => "");
      throw new Error(`PATCH ${plan.slug} failed with HTTP ${response.status}: ${text.slice(0, 300)}`);
    }
  }

  if (!values["dry-run"]) {
    console.log(`Hosted sync complete · ${applied} updated · ${skipped} skipped.`);
  }
}

const isMain = Boolean(process.argv[1]) && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  run().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
