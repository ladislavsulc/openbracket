import { currentKey, readCurrent, storeCurrent } from "./current-cache.mjs";
import { serveScores } from "./active-scores.mjs";
import { serveFeed } from "./aoe2-feed.mjs";
import snapshot from "../.open-next/pages.json";
import { snapshotKey, currentVersion } from "../scripts/snapshot.mjs";

const roots = snapshot.roots && new Set(snapshot.roots);
async function missingPage(request, url, env) {
  const missing = await env.ASSETS.fetch(new URL("/_rendered/missing.bin", url).href);
  if (!missing.ok) return;
  return new Response(request.method === "HEAD" ? null : missing.body, {
    status: 404,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-OpenBracket-Render": "missing",
    },
  });
}

// Keep public pages usable while an edited event awaits its next full
// prerender. The Worker streams the existing app assets, without React SSR.
async function currentPage(request, url, env, today) {
  const { pageData, pageScript, subjectScript, templatePath, viewFor } = await import("./render-data.ts");
  if (
    url.searchParams.get("render") === "server" ||
    !viewFor(url.pathname) ||
    ["rsc", "next-action", "next-router-state-tree", "range", "authorization"].some((name) =>
      request.headers.has(name),
    ) ||
    request.headers.get("accept")?.includes("text/markdown")
  )
    return;
  const id = snapshot.templates?.[templatePath(url)];
  if (typeof id !== "number") return;
  const data = await pageData(url, env.DB, today, snapshot.scores);
  if (!data) return missingPage(request, url, env);
  const asset = await env.ASSETS.fetch(new URL("/_rendered/view-" + id + ".bin", url).href);
  if (!asset.ok) return;
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    Vary: "RSC, Next-Router-State-Tree, Next-Router-Prefetch",
    "X-OpenBracket-Render": "current",
  };
  if (request.method === "HEAD") return new Response(null, { headers });
  const html = new HTMLRewriter().on("head", {
    element(el) {
      el.append(pageScript(data) + subjectScript(data), { html: true });
    },
  });
  if (data.title) {
    const title = data.title + " · OpenBracket";
    html.on("title", {
      element: (el) => {
        el.setInnerContent(title);
      },
    });
    html.on('meta[name="twitter:title"]', {
      element: (el) => {
        el.setAttribute("content", title);
      },
    });
    html.on('meta[property="og:title"]', {
      element: (el) => {
        el.setAttribute("content", title);
      },
    });
  }
  if (data.description) {
    html.on('meta[name="description"]', {
      element: (el) => {
        el.setAttribute("content", data.description);
      },
    });
    html.on('meta[name="twitter:description"]', {
      element: (el) => {
        el.setAttribute("content", data.description);
      },
    });
    html.on('meta[property="og:description"]', {
      element: (el) => {
        el.setAttribute("content", data.description);
      },
    });
  }
  if (data.image) {
    for (const [key, val] of [
      ["image", data.image.url],
      ["image:alt", data.image.alt],
    ]) {
      html.on('meta[name="twitter:' + key + '"]', {
        element: (el) => {
          el.setAttribute("content", val);
        },
      });
      html.on('meta[property="og:' + key + '"]', {
        element: (el) => {
          el.setAttribute("content", val);
        },
      });
    }
  }
  if (data.canonical) {
    const canonical = "https://openbrackets.org" + data.canonical;
    html.on('link[rel="canonical"]', {
      element: (el) => {
        el.setAttribute("href", canonical);
      },
    });
    html.on('meta[property="og:url"]', {
      element: (el) => {
        el.setAttribute("content", canonical);
      },
    });
  }
  return html.transform(new Response(asset.body, { headers }));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/_rendered/")) return new Response(null, { status: 404 });

    if (url.pathname === "/api/v1/aoe2/feed/scores")
      return serveScores(request, env, ctx, snapshot.activeScores ?? [], snapshot.activePlayers);
    if (url.pathname.startsWith("/api/v1/aoe2/feed/"))
      return serveFeed(request, env, ctx, url.pathname.slice("/api/v1/aoe2/feed/".length));

    if (
      ["/api/v1/aoe2/catalog", "/api/v1/aoe2/series"].includes(url.pathname) &&
      ["HEAD", "GET"].includes(request.method)
    ) {
      const path = url.pathname.endsWith("/series") ? "aoe2-series" : "aoe2";
      const asset = await env.ASSETS.fetch(new URL("/_rendered/" + path + ".json", url).href);
      if (asset.status === 200)
        return new Response(request.method === "HEAD" ? null : asset.body, {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=900, stale-while-revalidate=3600",
            "Access-Control-Allow-Origin": "*",
          },
        });
    }
    const get = request.method === "HEAD" || request.method === "GET";
    if (
      get &&
      /^\/studio\/[a-z0-9-]{2,96}$/.test(url.pathname) &&
      url.pathname !== "/studio/review" &&
      !request.headers.has("rsc") &&
      !request.headers.has("range")
    ) {
      // The public editor shell loads the current version and permissions
      // from D1 after hydration, using the slug from the address bar.
      const studio = await env.ASSETS.fetch(new URL("/studio", url).href);
      if (studio.ok)
        return new Response(request.method === "HEAD" ? null : studio.body, {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex",
            "X-OpenBracket-Render": "editor",
          },
        });
    }
    // Cloudflare has already served matching public assets. Keep encoded
    // routes, redirects and framework-specific requests in the framework.
    if (
      get &&
      roots &&
      !url.pathname.endsWith("/") &&
      !url.pathname.includes("%") &&
      !url.pathname.startsWith("/_") &&
      !roots.has(url.pathname.split("/")[1]) &&
      !request.headers.has("rsc") &&
      !request.headers.has("next-router-state-tree")
    ) {
      const missing = await missingPage(request, url, env);
      if (missing) return missing;
    }
    const today = new Date().toISOString().slice(0, 10);
    const key = snapshotKey(request, today);
    const id = key && snapshot.pages[key];
    // The static asset and any post-publication entry share one indexed
    // version read. Never apply the HTML cache to API calls.
    const html = key && !url.pathname.startsWith("/api/") && url.pathname !== "/sitemap.xml";
    const version = typeof id === "number" || html ? await currentVersion(env.DB) : null;
    if (typeof id === "number" && version === snapshot.version) {
      const asset = await env.ASSETS.fetch(new URL("/_rendered/" + id + ".bin", url).href);
      if (asset.status === 200) {
        const api = url.pathname.startsWith("/api/");
        const download = url.pathname.endsWith("/ical")
          ? url.pathname.split("/").at(-2) + ".ics"
          : url.pathname === "/api/v1/calendar.ics"
            ? "openbracket-all-calendar.ics"
            : url.pathname === "/api/v1/aoe2/calendar.ics"
              ? "openbracket-aoe2.ics"
              : undefined;
        const headers = new Headers({
          "Content-Type": download
            ? "text/calendar; charset=utf-8"
            : api
              ? "application/json"
              : key === "/sitemap.xml"
                ? "application/xml"
                : "text/html; charset=utf-8",
          "Cache-Control": api ? "public, max-age=60, stale-while-revalidate=300" : "private, no-store",
          Vary: api ? "Accept" : "RSC, Next-Router-State-Tree, Next-Router-Prefetch",
          "X-OpenBracket-Render": "snapshot",
        });
        if (api) {
          headers.set("Access-Control-Allow-Origin", "*");
          const slug = url.pathname.match(/^\/api\/v1\/tournaments\/([a-z0-9-]+)$/)?.[1];
          if (slug && typeof snapshot.etags?.[slug] === "string") {
            headers.set("ETag", JSON.stringify(snapshot.etags[slug]));
            headers.set("Access-Control-Expose-Headers", "ETag, Location");
          }
        }
        if (download) headers.set("Content-Disposition", `inline; filename="${download}"`);
        return new Response(request.method === "HEAD" ? null : asset.body, { headers });
      }
    }
    if (get && !url.pathname.startsWith("/api/")) {
      try {
        const cacheKey = html && currentKey(url, key, snapshot.build, version, today);
        if (cacheKey) {
          const saved = await readCurrent(caches.default, cacheKey, request.method === "HEAD");
          if (saved) return saved;
        }
        const canonical = cacheKey && key.startsWith("/embed/") ? new URL(key, url) : url;
        const response = await currentPage(request, canonical, env, today);
        if (response) {
          if (cacheKey) storeCurrent(caches.default, cacheKey, response, ctx);
          return response;
        }
      } catch (error) {
        if (!String(error).includes("no such table"))
          console.error("Couldn’t load the current public page", url.pathname);
      }
    }
    if (get && url.pathname.startsWith("/api/v1/")) {
      try {
        const { readPublicData } = await import("./public-data.ts");
        const response = await readPublicData(request, env.DB);
        if (response) {
          response.headers.set("X-OpenBracket-Render", "database");
          return request.method === "HEAD" ? new Response(null, response) : response;
        }
      } catch (error) {
        // A completely new D1 database is initialized by the application.
        if (!String(error).includes("no such table")) throw error;
      }
    }
    if (url.pathname === "/llms.txt" || url.pathname.startsWith("/api/v1/")) {
      const { serveApi } = await import("../.open-next/openbracket-api.mjs");
      const handled = await serveApi(request, env.DB, ctx);
      if (handled) return handled;
    }
    const { default: openNext } = await import("../.open-next/worker.js");
    return openNext.fetch(request, env, ctx);
  },
};
