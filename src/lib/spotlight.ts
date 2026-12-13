import type { BracketMatch, TournamentRecord } from "@/lib/types";
import { scheduledInstant } from "@/lib/utc";
import { byes, pending } from "@/lib/studio/bracket";

type Pairing = { kind: "Live" | "Next" | "Draw" | "Result"; match: BracketMatch };

// A tournament can be in progress for weeks between broadcasts. A fresh
// match signal is required before showing a live score on the homepage.
export function spotlightPairing(
  t: Pick<TournamentRecord, "bracket" | "status" | "updatedAt" | "startDate" | "endDate">,
  today: string,
): Pairing | undefined {
  if (t.status === "cancelled") return;
  const current =
    t.status === "live" && t.startDate <= today && t.endDate >= today && t.updatedAt.slice(0, 10) === today;
  let next: BracketMatch | undefined, draw: BracketMatch | undefined, result: BracketMatch | undefined;
  let start = "",
    latest = "";
  for (const round of t.bracket)
    for (const m of round.matches) {
      if (byes(m) || pending(m.entrantA.label) || pending(m.entrantB.label)) continue;
      const time = scheduledInstant(m.scheduledAt);
      if (m.status === "live" && current && (!time || time.slice(0, 10) === today))
        return { kind: "Live", match: m };
      if (m.status === "pending" && t.status !== "completed") {
        if (!time) draw ??= m;
        else if (time.slice(0, 10) >= today && (!start || time < start)) {
          start = time;
          next = m;
        }
      }
      if (
        m.status === "completed" &&
        t.status !== "upcoming" &&
        (m.entrantA.score != null || m.entrantB.score != null)
      ) {
        const played = m.playedOn ?? time ?? "";
        if (played >= latest) {
          result = m;
          latest = played;
        }
      }
    }
  if (next) return { kind: "Next", match: next };
  if (result) return { kind: "Result", match: result };
  if (draw) return { kind: "Draw", match: draw };
}
