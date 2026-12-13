import type { ZodError } from "zod";

// ---------------------------------------------------------------------------
// Public API response helpers shared by /api/v1 routes
// ---------------------------------------------------------------------------

export const PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300";
export const FEED_CACHE_CONTROL = "public, max-age=300, stale-while-revalidate=900";

export function apiJson(
  data: unknown,
  options: { status?: number; cache?: string; headers?: Record<string, string> } = {},
): Response {
  return Response.json(data, {
    status: options.status ?? 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": options.cache ?? "no-store",
      "Access-Control-Expose-Headers": "ETag, Location",
      ...options.headers,
    },
  });
}

export function apiError(status: number, code: string, message: string, details?: unknown[]): Response {
  return apiJson(details ? { error: code, message, details } : { error: code, message }, { status });
}

export function apiText(
  body: string,
  options: {
    contentType: string;
    cache?: string;
    headers?: Record<string, string>;
  },
): Response {
  return new Response(body, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": options.cache ?? "no-store",
      "Content-Type": options.contentType,
      ...options.headers,
    },
  });
}

export function readQuery(request: Request): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams) {
    if (value !== "" && !(key in query)) query[key] = value;
  }
  return query;
}

export function requestOrigin(request: Request): string {
  if (process.env.OPENBRACKET_RENDER_DB === "1" && process.env.OPENBRACKET_RENDER_ORIGIN)
    return new URL(process.env.OPENBRACKET_RENDER_ORIGIN).origin;
  return new URL(request.url).origin;
}

export function acceptsMarkdown(request: Request): boolean {
  return Boolean(request.headers.get("accept")?.includes("text/markdown"));
}

export function optionsResponse(methods: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": methods,
      "Access-Control-Allow-Headers":
        "Content-Type, Accept, If-Match, Authorization, X-OpenBracket-Edit-Key, X-OpenBracket-New-Edit-Key, X-OpenBracket-Entry-Key, X-OpenBracket-Score-Key",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export const MAX_JSON_BODY_BYTES = 1_048_576;

const utf8Encoder = new TextEncoder();

export async function parseJsonBody(
  request: Request,
  limit = MAX_JSON_BODY_BYTES,
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > limit) {
    return { ok: false, response: payloadTooLargeResponse(limit) };
  }
  try {
    const text = await request.text();
    if (utf8Encoder.encode(text).length > limit) {
      return { ok: false, response: payloadTooLargeResponse(limit) };
    }
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: apiError(400, "invalid_json", "Request body must be valid JSON."),
    };
  }
}

function payloadTooLargeResponse(limit: number): Response {
  return apiError(
    413,
    "payload_too_large",
    limit === MAX_JSON_BODY_BYTES
      ? "Request body must be 1 MB or smaller."
      : "Request body exceeds " + limit + " bytes.",
  );
}

export function validationErrorResponse(error: ZodError): Response {
  return apiError(
    400,
    "validation_error",
    "Request validation failed.",
    error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  );
}

export function internalErrorResponse(error: unknown): Response {
  console.error("[api] unexpected error", error);
  return apiError(500, "internal_error", "Unexpected server error.");
}
