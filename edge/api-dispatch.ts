import { runRequest } from "./api-context";
import { internalErrorResponse } from "../src/lib/integrations/api-http";
import type { D1Database } from "@cloudflare/workers-types";

type Route = (
  request: Request,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response> | Response;
type Methods = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE" | "PUT" | "OPTIONS", Route>>;

export function dispatch(routes: Record<string, Methods>) {
  const fixed = new Map(Object.entries(routes).filter(([path]) => !path.includes("[")));
  const variable = Object.entries(routes)
    .filter(([path]) => path.includes("["))
    .map(([pattern, methods]) => {
      const params: string[] = [];
      const match = new RegExp(
        "^" +
          pattern
            .split("/")
            .map((part) => {
              if (part.startsWith("[")) {
                params.push(part.slice(1, -1));
                return "([a-zA-Z0-9._-]{1,128})";
              }
              return part.replaceAll(".", "\\.");
            })
            .join("/") +
          "$",
      );
      return { match, params, methods };
    });

  return async function serveApi(request: Request, db: D1Database, ctx: Parameters<typeof runRequest>[1]) {
    const { pathname } = new URL(request.url);
    let methods = fixed.get(pathname);
    const values: Record<string, string> = {};
    if (!methods) {
      for (const route of variable) {
        const match = route.match.exec(pathname);
        if (!match) continue;
        route.params.forEach((name, i) => {
          values[name] = match[i + 1];
        });
        methods = route.methods;
        break;
      }
    }
    if (!methods) return;
    const method = request.method === "HEAD" ? "GET" : request.method;
    const handler = Object.hasOwn(methods, method) ? methods[method as keyof Methods] : undefined;
    if (!handler) return;
    try {
      const response = await runRequest(db, ctx, async () =>
        handler(request, { params: Promise.resolve(values) }),
      );
      const headers = new Headers(response.headers);
      headers.set("X-OpenBracket-Render", "api");
      return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status,
        headers,
      });
    } catch (error) {
      return internalErrorResponse(error);
    }
  };
}
