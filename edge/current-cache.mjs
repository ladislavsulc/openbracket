// Only published HTML goes here. The revision is read from D1 before every
// lookup. Public edits replace it atomically, making old entries unreachable.
export function currentKey(url, key, build, revision, day) {
  if (
    !key ||
    !build ||
    !/^[0-9a-f]{32}$/i.test(revision) ||
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !/^[A-Za-z0-9_-]+$/.test(build)
  )
    return;
  const path = key.startsWith(day) ? key.slice(day.length) : key;
  if (
    !/^\/(?:$|(?:maps|players)(?:\/[a-z0-9-]+)?$|games\/[a-z0-9-]+(?:\/tournaments)?$|tournaments\/[a-z0-9-]+$|embed\/[a-z0-9-]+(?:\?.*)?$)/.test(
      path,
    )
  )
    return;
  // Embed options are part of the path so ignoring URL query parameters in
  // a zone cache rule cannot mix host themes or header visibility.
  const slot =
    "/_rendered/current/" +
    build +
    "/" +
    revision +
    "/" +
    day +
    path.replace("?", "/").replaceAll("&", "/").replaceAll("=", "-");
  return new Request(new URL(slot, url.origin));
}

export async function readCurrent(cache, key, head = false) {
  try {
    const saved = await cache.match(key);
    if (!saved || saved.status !== 200 || saved.headers.get("X-OpenBracket-Render") !== "current") return;
    const headers = new Headers(saved.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-OpenBracket-Cache", "hit");
    headers.delete("age");
    return new Response(head ? null : saved.body, { headers });
  } catch {
    // Cache availability must never block a public read.
  }
}

export function storeCurrent(cache, key, response, ctx) {
  if (
    !response ||
    response.status !== 200 ||
    !response.body ||
    response.headers.get("X-OpenBracket-Render") !== "current" ||
    !response.headers.get("Content-Type")?.startsWith("text/html") ||
    response.headers.has("Set-Cookie")
  )
    return;
  const entry = response.clone();
  entry.headers.set("Cache-Control", "public, max-age=900");
  ctx.waitUntil(cache.put(key, entry).catch(() => undefined));
}
