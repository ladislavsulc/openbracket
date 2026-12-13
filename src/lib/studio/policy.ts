export const ownerKey = (id: string) => "studio:owner:" + id;

export const newEditKeyHeader = "X-OpenBracket-New-Edit-Key";
export const practiceLink = "/studio/events/practice";
export const quickSetupLink = "/studio?new=1&tool=quick";
export const editAccessApi = (slug: string) => "/api/v1/tournaments/" + encodeURIComponent(slug) + "/access";

// A missing editor key must never open an existing verified event to
// anonymous writes. Ownership keys continue to work independently.
export function publicAccess(verified: boolean) {
  return verified ? ("reviewer" as const) : ("open" as const);
}

// /studio/review is the editorial inbox. Existing events keep their public slugs.
export const editPath = (slug: string) => (slug === "review" ? "/studio?edit=review" : "/studio/" + slug);
