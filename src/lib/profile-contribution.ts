import { identifyAppearance, validLineupIds } from "./aoe2/lineup-names";
import { z } from "zod";
import { getCountryName, regionFromCountryCode, resolveCountryCode } from "./countries";
import { entrantSlug, identities } from "./aoe2/identity";
import { correctionSchema } from "./corrections";
import type { PlayerRecord, PlayerInput } from "./types";

export const profileBuilder = "/studio/players/new";
export const profileChanges = "/api/v1/contributions/players";

export const archiveSlug = (id: number) => identities[id]?.slug ?? "aoe2-elo-" + id;
export const proposalSlug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, digits and hyphens.")
  .max(64);

export function nameAddress(name: string) {
  return entrantSlug(name, "aoe2").slice(0, 64).replace(/-+$/, "");
}

export const proposalSchema = z
  .object({
    slug: proposalSlug,
    stamp: z.string().min(1).max(64).nullable(),
    eloId: z.number().int().positive().max(9999999999).optional(),
    name: z.string().trim().min(1, "Enter a public player handle.").max(80),
    bio: z.string().trim().min(10, "Describe the player in at least ten characters.").max(1000),
    country: z
      .string()
      .trim()
      .max(80)
      .refine(
        (v) => !v || !!getCountryName(resolveCountryCode(v)),
        "Use a country name or a valid country code.",
      ),
    team: z.string().trim().max(80),
    achievements: z.array(z.string().trim().min(1).max(300)).max(50),
    website: z.union([z.literal(""), correctionSchema.shape.evidence]),
    evidence: correctionSchema.shape.evidence,
    lineupIds: z
      .array(z.string().min(1).max(240))
      .max(32)
      .refine(validLineupIds, "Choose distinct names and events from the published lineups.")
      .optional(),
    rankedId: z.number().int().positive().max(9999999999).optional(),
  })
  .strict()
  .superRefine((entry, context) => {
    if (entry.eloId && archiveSlug(entry.eloId) !== entry.slug)
      context.addIssue({
        code: "custom",
        path: ["slug"],
        message: "Use the archive identity for this profile.",
      });
    if (!entry.eloId && (entry.slug.startsWith("aoe2-elo-") || entry.slug === "yo" || entry.slug === "compare"))
      context.addIssue({
        code: "custom",
        path: ["slug"],
        message: "This address is reserved. Select the matching archive record.",
      });
  });

export type ProfileProposal = z.infer<typeof proposalSchema>;
export type ProfileReview = { previous: PlayerRecord | null; next: PlayerInput };
export type PublicProfile = {
  slug: string;
  name: string;
  country: string;
  team?: string;
  archiveId?: number;
  rankedId?: number;
  reviewed?: boolean;
  lineupIds?: string[];
};
export type ProfileReceipt = {
  id: string;
  status: string;
  profile?: string;
  tournament?: string;
  page?: string;
};

export function proposedProfile(proposal: ProfileProposal, current: PlayerRecord | null): PlayerInput {
  const { slug, name, bio, achievements, team, website, rankedId, evidence } = proposal;
  const country = resolveCountryCode(proposal.country) ?? "INT";
  const lineupIds = proposal.lineupIds ?? current?.links.lineupIds;
  return {
    slug,
    name,
    game: "aoe2",
    bio,
    achievements,
    team: team || undefined,
    country,
    countryName: getCountryName(country) || "International",
    region: current && country === current.country ? current.region : regionFromCountryCode(country),
    fullName: current?.fullName,
    role: current?.role,
    avatarUrl: current?.avatarUrl,
    earningsUsd: current?.earningsUsd,
    links: {
      ...current?.links,
      website: website || undefined,
      sourceUrl: evidence,
      rankedId,
      lineupIds: lineupIds?.length ? lineupIds : undefined,
    },
  };
}

export function profileDiff({ previous, next }: ProfileReview) {
  const pairs: [string, string | undefined, string | undefined][] = [
    ["Handle", previous?.name, next.name],
    ["Country", previous?.countryName, next.countryName],
    ["Team", previous?.team, next.team],
    ["Biography", previous?.bio, next.bio],
    ["Highlights", previous?.achievements.join("\n"), next.achievements.join("\n")],
    ["Website", previous?.links.website, next.links.website],
    ["DE profile ID", previous?.links.rankedId?.toString(), next.links.rankedId?.toString()],
    [
      "Event lineups",
      previous?.links.lineupIds?.map(identifyAppearance).join("\n"),
      next.links.lineupIds?.map(identifyAppearance).join("\n"),
    ],
    ["Source", previous?.links.sourceUrl, next.links.sourceUrl],
  ];
  return pairs.filter(([, a, b]) => (a || "") !== (b || ""));
}
