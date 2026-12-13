import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";

export const paths = [
  "/",
  "/games/aoe2/players",
  "/studio",
  "/tournaments/king-of-europe-2027",
  "/embed/king-of-europe-2027?theme=koe&hideHeader=1",
];

export async function verifyPage(url, build, request = fetch) {
  const response = await request(url, {
    redirect: "error",
    headers: { Accept: "text/html", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("text/html"))
    throw Error(`Unexpected response (HTTP ${response.status})`);
  const html = await response.text();
  if (!html.includes(build)) throw Error(`Expected Next.js build ${build}`);
  if (html.includes("NEXT_HTTP_ERROR_FALLBACK")) throw Error("Next.js returned an error page");
  if (new URL(url).pathname.startsWith("/embed/") && !html.includes('aria-label="Match details"'))
    throw Error("Missing interactive bracket");
}

if (import.meta.main) {
  const { build } = JSON.parse(readFileSync(".open-next/pages.json", "utf8"));
  if (!build || build !== readFileSync(".next/BUILD_ID", "utf8").trim())
    throw Error("Run cf:render for the current build before verifying production.");
  const { routes } = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  const pending = new Set(routes.flatMap(({ pattern }) => paths.map((path) => "https://" + pattern + path)));
  if (!pending.size) throw Error("No production routes configured");
  console.log("Checking production for build", build);
  // Edge propagation can be gradual. Retry only the URLs that are still behind.
  for (let attempt = 0; attempt < 8 && pending.size; attempt++) {
    if (attempt) await delay(10_000);
    await Promise.all([...pending].map(async (url) => {
      try {
        await verifyPage(url, build);
        pending.delete(url);
        console.log("Verified", url);
      } catch (error) {
        console.warn(url, error.message);
      }
    }));
  }
  if (pending.size) throw Error("Release verification failed for " + [...pending].join(", "));
}
