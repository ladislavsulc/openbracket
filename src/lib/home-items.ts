import type { TournamentRecord } from "./types";
import { calculateTier } from "./rules/tier-calculator";
import { evaluateHomepageVisibility } from "./rules/homepage-visibility";
import { calendarReference } from "./aoe2/calendar";
import { registrationDeadline } from "./registration";
import { spotlightPairing } from "./spotlight";

// Both the Next response and the Worker send the same list. A tournament can
// have thousands of games. Search needs names, the spotlight needs one score.
export function homeItems(tournaments: TournamentRecord[], today: string) {
  const date = new Date(today);
  return tournaments.map((t) => {
    const { tier, totalScore } = calculateTier(t);
    const visibility = evaluateHomepageVisibility(
      {
        game: t.game,
        tier,
        startDate: t.startDate,
        endDate: t.endDate,
        status: t.status,
      },
      date,
    );
    const preview = visibility.visibleOnHomepage ? spotlightPairing(t, today) : undefined;
    const match = preview?.match;
    return {
      tier: { tier, totalScore },
      visibility,
      calendar: t.game === "aoe2" ? calendarReference(t) : undefined,
      pairing:
        preview && match
          ? {
              kind: preview.kind,
              id: match.id,
              left: match.entrantA.label,
              right: match.entrantB.label,
              a: match.entrantA.score,
              b: match.entrantB.score,
            }
          : undefined,
      tournament: {
        id: t.id,
        slug: t.slug,
        game: t.game,
        name: t.name,
        shortName: t.shortName,
        summary: t.summary,
        organizers: t.organizers,
        verifiedOrganizer: t.verifiedOrganizer,
        participantCount: t.participantCount,
        location: t.location,
        isLan: t.isLan,
        prizePoolUsd: t.prizePoolUsd,
        crowdfundingEnabled: t.crowdfundingEnabled,
        startDate: t.startDate,
        endDate: t.endDate,
        status: t.status,
        accentColor: t.accentColor,
        logoUrl: t.logoUrl,
        logoSvg: t.logoSvg,
        matcherinoUrl: t.links.matcherinoUrl,
        registrationDeadline: registrationDeadline(t),
        hasBracket: t.bracket.length > 0,
        names: t.participants.flatMap((p) => [p.name, ...(p.members ?? []).map((m) => m.name)]),
      },
    };
  });
}
export type ExplorerItem = ReturnType<typeof homeItems>[number];
export type ListedTournament = ExplorerItem["tournament"];
