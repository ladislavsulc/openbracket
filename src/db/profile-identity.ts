import { sql } from "drizzle-orm";
import type { PlayerLinks } from "@/lib/types";

// This predicate runs inside each conditional write. Two reviews of different
// players can never claim the same event row or DE profile, even between
// the reviewer's comparison and the final D1 batch.
export function unclaimedProfileLinks(slug: string, links: PlayerLinks) {
  const de = links.rankedId
    ? sql`NOT EXISTS (SELECT 1 FROM players WHERE game='aoe2' AND slug <> ${slug}
       AND json_extract(links_json,'$.rankedId')=${links.rankedId})`
    : sql`1=1`;
  if (!links.lineupIds?.length) return de;
  const ids = JSON.stringify(links.lineupIds);
  return sql`(${de} AND NOT EXISTS (
    SELECT 1 FROM players p, json_each(p.links_json,'$.lineupIds') refs
    WHERE p.game='aoe2' AND p.slug <> ${slug}
      AND refs.value IN (SELECT value FROM json_each(${ids}))
  ))`;
}

export class ProfileClaimConflict extends Error {}
