import { z } from "zod";
import { getTournamentBySlug, listRevisions } from "@/db/repository";
import {
  exportTournamentIcal,
  exportTournamentJson,
  exportTournamentYaml,
} from "@/lib/exporters/tournament-export";
import {
  PUBLIC_CACHE_CONTROL,
  apiError,
  apiText,
  internalErrorResponse,
  readQuery,
  renderTournamentMarkdown,
  requestOrigin,
  toPublicRevision,
  toPublicTournament,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";

type RouteContext = { params: Promise<{ slug: string }> };

const EXPORT_FORMATS = ["json", "yaml", "markdown", "ical"] as const;
type ExportFormat = (typeof EXPORT_FORMATS)[number];

const EXPORT_CONTENT_TYPES: Record<ExportFormat, string> = {
  json: "application/json; charset=utf-8",
  yaml: "application/yaml; charset=utf-8",
  markdown: "text/markdown; charset=utf-8",
  ical: "text/calendar; charset=utf-8",
};

const EXPORT_EXTENSIONS: Record<ExportFormat, string> = {
  json: "json",
  yaml: "yaml",
  markdown: "md",
  ical: "ics",
};

const querySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default("json"),
});

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  const query = querySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);
  const format = query.data.format;

  try {
    const tournament = await getTournamentBySlug(slug);
    if (!tournament) {
      return apiError(404, "not_found", `No tournament with slug "${slug}".`);
    }

    let body: string;
    switch (format) {
      case "json":
        body = exportTournamentJson(tournament);
        break;
      case "yaml":
        body = exportTournamentYaml(tournament);
        break;
      case "markdown":
        body = renderTournamentMarkdown(
          toPublicTournament(tournament),
          (await listRevisions(slug)).map(toPublicRevision),
          requestOrigin(request)
        );
        break;
      case "ical":
        body = exportTournamentIcal(tournament, requestOrigin(request));
        break;
    }

    return apiText(body, {
      contentType: EXPORT_CONTENT_TYPES[format],
      cache: PUBLIC_CACHE_CONTROL,
      headers: {
        "Content-Disposition": `attachment; filename="${slug}.${EXPORT_EXTENSIONS[format]}"`,
      },
    });
  } catch (error) {
    return internalErrorResponse(error);
  }
}
