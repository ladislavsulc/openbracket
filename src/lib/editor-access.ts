import { createHash, timingSafeEqual } from "node:crypto";

// Only server-side requests can compare a reviewer key. Never send it to the
// client, expose it in query strings or use the user-supplied actor as proof.
export function isEditor(request: Request) {
  const secret = process.env.OPENBRACKET_EDITOR_KEY;
  const supplied = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!secret || !supplied) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(secret), hash(supplied));
}
