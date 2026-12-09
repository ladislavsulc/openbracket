import { describe, expect, it } from "vitest";
import {
  MAP_THUMBNAIL_ART,
  MAP_THUMBNAIL_SLUGS,
  buildFallbackMapArt,
  hasCustomMapArt,
} from "@/components/ui/map-thumbnail";
import { GAMES } from "@/lib/games";
import { MAP_CATALOG } from "@/lib/maps";
import { GAME_SLUGS } from "@/lib/types";

const AMBER = "#e5a93b";
const FORBIDDEN_MARKUP = /<script|<\/script|<image|<foreignObject|href=|url\(|id=/i;
const EVENT_HANDLER = /\son[a-z]+\s*=/i;
const PRIMITIVE = /<(?:path|rect|circle|ellipse|polygon|polyline|line)\b/;
const TAG = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;

/** Inner SVG markup must be balanced, drawable, and free of active content. */
function expectStaticSvg(markup: string, label: string): void {
  expect(markup.length, label).toBeGreaterThan(40);
  expect(markup, label).toMatch(PRIMITIVE);
  expect(markup, label).not.toMatch(FORBIDDEN_MARKUP);
  expect(markup, label).not.toMatch(EVENT_HANDLER);
  expect(markup, label).not.toMatch(/\sstyle\s*=/i);

  const open: string[] = [];
  for (const match of markup.matchAll(TAG)) {
    const [, closing, name, attributes] = match;
    const tag = (name ?? "").toLowerCase();
    if (closing) {
      expect(open.pop(), `${label}: unexpected </${tag}>`).toBe(tag);
    } else if (!attributes?.trimEnd().endsWith("/")) {
      open.push(tag);
    }
  }
  expect(open, `${label}: unclosed tags`).toEqual([]);
}

describe("map thumbnail catalog coverage", () => {
  it("ships dedicated art for exactly the catalog slugs (1:1, no gaps)", () => {
    const catalogSlugs = MAP_CATALOG.map((entry) => entry.slug).sort();
    expect([...MAP_THUMBNAIL_SLUGS].sort()).toEqual(catalogSlugs);
    expect(new Set(MAP_THUMBNAIL_SLUGS).size).toBe(MAP_THUMBNAIL_SLUGS.length);
    expect(Object.keys(MAP_THUMBNAIL_ART)).toHaveLength(MAP_CATALOG.length);
  });

  it("resolves every catalog entry to hand-drawn art", () => {
    for (const entry of MAP_CATALOG) {
      expect(MAP_THUMBNAIL_SLUGS, entry.slug).toContain(entry.slug);
      expect(hasCustomMapArt(entry.slug), entry.slug).toBe(true);
      expect(MAP_THUMBNAIL_ART[entry.slug]?.length ?? 0, entry.slug).toBeGreaterThan(100);
    }
  });

  it("matches slugs case-insensitively and rejects unknown or inherited keys", () => {
    expect(hasCustomMapArt("arabia")).toBe(true);
    expect(hasCustomMapArt(" Arabia ")).toBe(true);
    expect(hasCustomMapArt("captains-mode")).toBe(true);
    expect(hasCustomMapArt("Vítkov Ridge")).toBe(false);
    expect(hasCustomMapArt("not-a-map")).toBe(false);
    expect(hasCustomMapArt("constructor")).toBe(false);
    expect(hasCustomMapArt("")).toBe(false);
  });
});

describe("map thumbnail SVG safety", () => {
  it("keeps every hand-drawn map free of scripts, external references, and ids", () => {
    for (const slug of MAP_THUMBNAIL_SLUGS) {
      expectStaticSvg(MAP_THUMBNAIL_ART[slug] ?? "", slug);
    }
  });

  it("draws a static fallback for every game with and without the custom flag", () => {
    for (const game of GAME_SLUGS) {
      for (const custom of [false, true]) {
        for (const slug of ["arabia", "captains-mode", "quiet-harbor", "some-custom-arena"]) {
          expectStaticSvg(buildFallbackMapArt(slug, game, custom), `${slug}:${game}:${custom}`);
        }
      }
    }
    expectStaticSvg(buildFallbackMapArt("", "sc2"), "empty:sc2");
  });

  it("styles the fallback with the game accent and reserves amber for custom maps", () => {
    for (const game of GAME_SLUGS) {
      const standard = buildFallbackMapArt("quiet-harbor", game, false);
      const custom = buildFallbackMapArt("quiet-harbor", game, true);
      expect(standard, game).toContain(GAMES[game].accent);
      expect(custom, game).toContain(GAMES[game].accent);
      expect(standard, game).not.toContain(AMBER);
      expect(custom, game).toContain(AMBER);
    }
  });
});

describe("fallback map determinism", () => {
  it("returns identical markup for the same slug and inputs", () => {
    expect(buildFallbackMapArt("quiet-harbor", "aoe2")).toBe(
      buildFallbackMapArt("quiet-harbor", "aoe2")
    );
    expect(buildFallbackMapArt("quiet-harbor", "sc2", true)).toBe(
      buildFallbackMapArt("quiet-harbor", "sc2", true)
    );
  });

  it("varies the drawing by slug, game, and custom flag", () => {
    const bySlug = new Set(
      ["arabia", "arena", "acropolis", "hideout", "quiet-harbor"].map((slug) =>
        buildFallbackMapArt(slug, "sc2")
      )
    );
    expect(bySlug.size).toBe(5);

    expect(buildFallbackMapArt("quiet-harbor", "aoe2")).not.toBe(
      buildFallbackMapArt("quiet-harbor", "cs2")
    );
    expect(buildFallbackMapArt("quiet-harbor", "aoe2")).not.toBe(
      buildFallbackMapArt("quiet-harbor", "aoe2", true)
    );
  });
});
