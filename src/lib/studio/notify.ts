import { after } from "next/server";
import { dispatchWebhooks } from "@/lib/integrations/external-sync";
import type { TournamentRecord } from "@/lib/types";
import type { Field } from "./changes";

export function notifyTournamentUpdate(record: TournamentRecord, changedKeys: Field[]) {
  if (!changedKeys.length) return;
  const payload: Record<string, unknown> = {
    tournament: {
      slug: record.slug,
      name: record.name,
      game: record.game,
      status: record.status,
      computedTier: record.computedTier,
    },
    changedKeys,
  };
  const isScoreUpdate = changedKeys.includes("bracket") && record.bracket.length > 0;
  const event = isScoreUpdate ? "match.score_updated" : "tournament.updated";
  if (isScoreUpdate) {
    payload.matches = record.bracket.flatMap((round) =>
      round.matches.map((match) => ({
        ...match,
        roundId: round.id,
        roundTitle: round.title,
      })),
    );
  }
  after(() => dispatchWebhooks(event, payload, record.game));
}
