import { createHash, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { siteMeta } from "@/db/schema";
import { isEditor } from "@/lib/editor-access";
import type { TournamentRecord } from "@/lib/types";

import { ownerKey, publicAccess } from "./policy";
export { ownerKey } from "./policy";
export const editHash = (key: string) => createHash("sha256").update(key).digest("hex");
export const validKey = (key: string) => /^[0-9a-f]{64}$/.test(key);

export async function editAccess(record: TournamentRecord) {
  const db = await getDb();
  const [owner] = await db
    .select({ hash: siteMeta.value })
    .from(siteMeta)
    .where(eq(siteMeta.key, ownerKey(record.id)))
    .limit(1);
  if (owner) return { type: "private" as const, hash: owner.hash };
  return { type: publicAccess(record.verifiedOrganizer) };
}

export async function canEdit(request: Request, record: TournamentRecord) {
  if (isEditor(request)) return true;
  const access = await editAccess(record);
  if (access.type === "open") return true;
  return (
    access.type === "private" && matchesEditKey(request.headers.get("X-OpenBracket-Edit-Key"), access.hash)
  );
}

// Even an open page needs a trusted reviewer to access private submissions
// and earlier versions.
export async function canReview(request: Request, record: TournamentRecord) {
  if (isEditor(request)) return true;
  const access = await editAccess(record);
  return (
    access.type === "private" && matchesEditKey(request.headers.get("X-OpenBracket-Edit-Key"), access.hash)
  );
}

export function matchesEditKey(key: string | null, hash: string) {
  return (
    key !== null &&
    validKey(key) &&
    validKey(hash) &&
    timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(editHash(key), "hex"))
  );
}

export function matchesVersion(request: Request, record: TournamentRecord) {
  const condition = request.headers.get("if-match");
  return condition === null || condition === "*" || condition === JSON.stringify(record.updatedAt);
}
