import { archiveSlug, nameAddress, proposalSlug, type ProfileProposal } from "../profile-contribution";
import type { Competitor } from "../aoe2/catalog";
import { countryOf, reviewedEloId } from "../aoe2/identity";
import { lineupNames } from "../aoe2/lineup-names";
import type { PlayerRecord } from "../types";

export type ProfileFields = {
  slug: string;
  name: string;
  country: string;
  team: string;
  bio: string;
  highlights: string;
  lineups: string;
  website: string;
  evidence: string;
  rankedId: string;
};
export type ProfileBase = {
  original: ProfileFields;
  record: PlayerRecord | null;
  archived?: Competitor;
  locked: boolean;
  key: string;
};
const digits = /^[1-9]\d{0,9}$/;

export function profileTarget(search: string) {
  const params = new URLSearchParams(search);
  const name = (params.get("name") ?? "").trim().slice(0, 80);
  const rankedId = params.get("profile") ?? "";
  const requested = params.get("elo");
  const supplied = params.get("slug");
  if (
    (requested !== null && !digits.test(requested)) ||
    (supplied !== null && !proposalSlug.safeParse(supplied).success) ||
    (params.has("profile") && !digits.test(rankedId))
  )
    throw Error("That player link is invalid. Start from the player directory.");
  const elo = Number(requested) || (supplied ? reviewedEloId(supplied) : undefined);
  const slug = elo ? archiveSlug(elo) : (supplied ?? "");
  if (supplied && supplied !== slug) throw Error("The player address and archive ID do not match.");
  const ref = params.get("lineup");
  const lineup =
    ref && !slug && !rankedId && lineupNames.find((item) => item.ref === ref && item.handle === name);
  if (ref && !lineup)
    throw Error("That event lineup no longer matches. Choose the player again in the directory.");
  return { elo, slug, name, rankedId, lineup: lineup || undefined };
}

export function profileBase(
  target: ReturnType<typeof profileTarget>,
  record: PlayerRecord | null,
  archived?: Competitor,
): ProfileBase {
  if (target.elo && target.elo !== archived?.id)
    throw Error("That tournament account wasn’t found. Choose a player in the directory.");
  const name = record?.name ?? archived?.name ?? target.name;
  return {
    original: {
      slug: target.slug || nameAddress(name),
      name,
      team: record?.team ?? archived?.team ?? "",
      country: record?.country ?? (archived && countryOf(archived)) ?? "",
      bio: record?.bio ?? "",
      highlights: record?.achievements.join("\n") ?? "",
      website: record?.links.website ?? "",
      lineups: record?.links.lineupIds?.join("\n") ?? "",
      evidence: record?.links.sourceUrl ?? target.lineup?.source ?? "",
      rankedId: record?.links.rankedId?.toString() || target.rankedId,
    },
    record,
    archived,
    locked: !!target.slug,
    key:
      "openbracket:profile:1:" +
      (target.slug ||
        (target.lineup
          ? "lineup:" + target.lineup.ref + ":" + name
          : target.rankedId
            ? "ranked:" + target.rankedId
            : target.name
              ? "handle:" + target.name
              : "new")),
  };
}

export function contribution(base: ProfileBase, entry: ProfileFields): ProfileProposal {
  const { highlights, rankedId, lineups, ...rest } = entry;
  return {
    ...rest,
    stamp: base.record?.updatedAt ?? null,
    eloId: base.archived?.id,
    lineupIds: lineups ? lineups.split("\n") : base.record?.links.lineupIds?.length ? [] : undefined,
    achievements: highlights
      .split("\n")
      .map((v) => v.trim())
      .filter(Boolean),
    rankedId: rankedId ? (digits.test(rankedId) ? Number(rankedId) : NaN) : undefined,
  };
}

export function restoreFields(raw: string | null, base: ProfileBase) {
  if (!raw) return;
  const draft = JSON.parse(raw);
  if (!draft?.entry || !draft.original || typeof draft.entry !== "object") return;
  const entry = { ...base.original };
  const conflicts: (keyof ProfileFields)[] = [];
  for (const field of Object.keys(entry) as (keyof ProfileFields)[]) {
    if (field === "lineups" && draft.entry[field] === undefined && draft.original[field] === undefined)
      continue;
    const value = draft.entry[field];
    if (typeof value !== "string" || typeof draft.original[field] !== "string") return;
    if (field === "slug" && base.locked && value !== entry.slug) return;
    if (value === draft.original[field]) continue;
    if (entry[field] !== draft.original[field] && entry[field] !== value) conflicts.push(field);
    entry[field] = value;
  }
  return { entry, conflicts };
}
