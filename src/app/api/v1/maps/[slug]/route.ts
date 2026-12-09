import { getMapBySlug, type MapRecord } from "@/db/maps-repository";
import { GAMES } from "@/lib/games";
import {
  PUBLIC_CACHE_CONTROL,
  acceptsMarkdown,
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  requestOrigin,
} from "@/lib/integrations/external-sync";
import type { TournamentStatus } from "@/lib/types";

type RouteContext = { params: Promise<{ slug: string }> };

const SITE_URL = "https://openbrackets.org";

const STATUS_LABEL: Record<TournamentStatus, string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  cancelled: "Cancelled",
};

function mdCell(value: unknown): string {
  return String(value ?? "")
    .replaceAll("|", "\\|")
    .replace(/\r?\n/g, " ");
}

function formatUsd(amount: number): string {
  return `US$${amount.toLocaleString("en-US")}`;
}

export function renderMapMarkdown(map: MapRecord, baseUrl: string = SITE_URL): string {
  const game = GAMES[map.game];
  const lines: string[] = [
    `# ${map.name} (${game.shortName})`,
    "",
    `${game.name} · ${map.category}${map.custom ? " · Custom map" : ""}`,
    "",
    map.description,
    "",
    "## Summary",
    "",
    `- Game: ${game.name}`,
    `- Modes: ${map.modes.length > 0 ? map.modes.map(mdCell).join(", ") : "—"}`,
    `- Category: ${mdCell(map.category)}`,
    `- Custom map: ${map.custom ? "Yes" : "No"}`,
    `- Featured tournaments: ${map.tournamentCount} (${map.sTierCount} S-Tier)`,
    `- Map page: ${baseUrl}/maps/${map.slug}`,
    `- JSON: ${baseUrl}/api/v1/maps/${map.slug}`,
    "",
  ];

  if (map.notes.length > 0) {
    lines.push("## Tournament Notes", "");
    for (const note of map.notes) {
      lines.push(`- ${mdCell(note)}`);
    }
    lines.push("");
  }

  lines.push("## Tournaments Featuring This Map", "");
  if (map.tournaments.length === 0) {
    lines.push("_No OpenBracket tournaments currently feature this map._", "");
  } else {
    lines.push(
      "| Tournament | Tier | Dates | Status | Mode | Prize pool |",
      "| --- | --- | --- | --- | --- | --- |"
    );
    for (const t of map.tournaments) {
      lines.push(
        `| [${mdCell(t.name)}](${baseUrl}/tournaments/${t.slug}#maps-rules) | ${t.tier} | ${mdCell(t.startDate)} – ${mdCell(t.endDate)} | ${STATUS_LABEL[t.status]} | ${mdCell(t.mode) || "—"} | ${
          t.prizePoolUsd > 0 ? formatUsd(t.prizePoolUsd) : "None"
        } |`
      );
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const map = await getMapBySlug(slug);
    if (!map) {
      return apiError(404, "not_found", `No map with slug "${slug}".`);
    }

    if (
      acceptsMarkdown(request) ||
      new URL(request.url).searchParams.get("format") === "markdown"
    ) {
      return new Response(renderMapMarkdown(map, requestOrigin(request)), {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": PUBLIC_CACHE_CONTROL,
          "Content-Disposition": `inline; filename="${slug}.md"`,
          "Content-Type": "text/markdown; charset=utf-8",
          Vary: "Accept",
        },
      });
    }

    return apiJson(
      { map },
      { cache: PUBLIC_CACHE_CONTROL, headers: { Vary: "Accept" } }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, OPTIONS");
}
