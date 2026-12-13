import { scoreHeader } from "@/lib/studio/scoring";

export type ScoreAuth = { kind: "score" | "owner" | "reviewer"; key: string };
export class ScoreFailure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function connect<T>(
  url: string,
  auth: ScoreAuth,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const credential =
    auth.kind === "score" ? scoreHeader : auth.kind === "owner" ? "X-OpenBracket-Edit-Key" : "Authorization";
  const request = await fetch(url, {
    method,
    cache: "no-store",
    redirect: "error",
    signal,
    headers: {
      [credential]: auth.kind === "reviewer" ? "Bearer " + auth.key : auth.key,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await request.json();
  if (!request.ok)
    throw new ScoreFailure(
      request.status,
      result.details?.[0]?.message ?? result.message ?? "Couldn’t open this tournament.",
    );
  return result;
}

export const scoreMessage = (error: unknown) =>
  error instanceof ScoreFailure
    ? error.message
    : "Can’t reach OpenBracket. Check the connection and reload before trying again.";
