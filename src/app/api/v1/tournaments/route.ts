import { after } from "next/server";
import { z } from "zod";
import {
  createTournament,
  getTournamentBySlug,
  listTournaments,
} from "@/db/repository";
import {
  PUBLIC_CACHE_CONTROL,
  apiError,
  apiJson,
  internalErrorResponse,
  optionsResponse,
  parseJsonBody,
  readQuery,
  toPublicTournament,
  validationErrorResponse,
} from "@/lib/integrations/external-sync";
import { dispatchWebhooks } from "@/lib/integrations/external-sync";
import {
  GAME_SLUGS,
  TIERS,
  TOURNAMENT_STATUSES,
  tournamentInputSchema,
} from "@/lib/types";

const listQuerySchema = z.object({
  game: z.enum(GAME_SLUGS).optional(),
  tier: z.enum(TIERS).optional(),
  status: z.enum(TOURNAMENT_STATUSES).optional(),
  q: z.string().trim().min(1).optional(),
});

const createBodySchema = tournamentInputSchema
  .extend({
    actor: z.string().trim().min(1).max(80).default("Organizer"),
    action: z.enum(["create", "import"]).default("create"),
  })
  .strict();

function isUniqueSlugConflict(error: unknown): boolean {
  const messages = [error, (error as { cause?: unknown })?.cause]
    .filter((value): value is Error => value instanceof Error)
    .map((value) => value.message);
  return messages.some((message) => /unique constraint/i.test(message));
}

export async function GET(request: Request) {
  const query = listQuerySchema.safeParse(readQuery(request));
  if (!query.success) return validationErrorResponse(query.error);

  try {
    const tournaments = await listTournaments({
      game: query.data.game,
      tier: query.data.tier,
      status: query.data.status,
      search: query.data.q,
    });
    return apiJson(
      {
        count: tournaments.length,
        tournaments: tournaments.map(toPublicTournament),
      },
      { cache: PUBLIC_CACHE_CONTROL }
    );
  } catch (error) {
    return internalErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = createBodySchema.safeParse(body.data);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const { actor, action, ...input } = parsed.data;

  try {
    if (await getTournamentBySlug(input.slug)) {
      return apiError(
        409,
        "conflict",
        `A tournament with slug "${input.slug}" already exists.`
      );
    }

    const record = await createTournament(input, actor, action);
    const tournament = toPublicTournament(record);
    after(() =>
      dispatchWebhooks("tournament.created", { tournament }, record.game)
    );

    return apiJson(tournament, {
      status: 201,
      headers: { Location: `/api/v1/tournaments/${record.slug}` },
    });
  } catch (error) {
    if (isUniqueSlugConflict(error)) {
      return apiError(
        409,
        "conflict",
        `A tournament with slug "${input.slug}" already exists.`
      );
    }
    return internalErrorResponse(error);
  }
}

export async function OPTIONS() {
  return optionsResponse("GET, POST, OPTIONS");
}
