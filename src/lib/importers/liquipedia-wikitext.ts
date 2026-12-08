import type { GameSlug, TournamentInput } from "@/lib/types";

export interface LiquipediaImportResult {
  draft: TournamentInput;
  warnings: string[];
  detectedTemplates: string[];
  rawFieldsCount: number;
}

export function parseLiquipediaWikitext(
  wikitext: string,
  options?: { gameFallback?: GameSlug }
): LiquipediaImportResult {
  const game = options?.gameFallback ?? "aoe2";
  const nameMatch = wikitext.match(/\|name\s*=\s*([^\n|]+)/i);
  const name = nameMatch?.[1]?.trim() || "Imported Tournament";
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "imported-tournament";

  return {
    draft: {
      slug,
      name,
      game,
      summary: `Imported from Liquipedia wikitext for ${name}.`,
      location: "Online",
      isLan: false,
      organizerSlug: "community",
      organizers: ["Community"],
      casters: [],
      admins: [],
      startDate: "2027-01-08",
      endDate: "2027-01-10",
      status: "upcoming",
      format: "single-elimination",
      qualificationModel: "invitational",
      participantCount: 16,
      topRankedCount: 8,
      prizePoolUsd: 0,
      crowdfundingEnabled: false,
      participants: [],
      bracket: [],
      schedule: [],
      mapPool: [],
      prizeDistribution: [],
      specialRules: [],
      links: {},
      verifiedOrganizer: false,
    },
    warnings: [],
    detectedTemplates: [],
    rawFieldsCount: 0,
  };
}
