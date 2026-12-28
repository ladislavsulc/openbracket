import { twMerge } from "tailwind-merge";
import { AOE2_MAP_ART } from "./map-art-aoe2";
import { TACTICAL_MAP_ART } from "./map-art-tactical";
import { GAMES } from "@/lib/games";
import { safeMediaUrl } from "@/lib/svg";
import type { GameSlug } from "@/lib/types";

/**
 * Inline map artwork shared by every OpenBracket map surface. Hand-drawn
 * minimaps and radar schematics live in `map-art-aoe2` and `map-art-tactical`;
 * maps outside those sets get a deterministic radar generated below. All
 * markup is static inner SVG drawn inside a 160×100 viewBox.
 */

export const MAP_THUMBNAIL_ART: Readonly<Record<string, string>> = {
  ...AOE2_MAP_ART,
  ...TACTICAL_MAP_ART,
};

export const MAP_THUMBNAIL_SLUGS: readonly string[] = Object.keys(
  MAP_THUMBNAIL_ART
);

function customArtFor(slug: string): string | undefined {
  const key = slug.trim().toLowerCase();
  return Object.hasOwn(MAP_THUMBNAIL_ART, key)
    ? MAP_THUMBNAIL_ART[key]
    : undefined;
}

export function hasCustomMapArt(slug: string): boolean {
  return customArtFor(slug) !== undefined;
}

const INK = "#0b0e13";
const GRID_LINE = "#1c2431";
const EDGE = "#2b3648";
const CHALK = "#e2e8f0";
const AMBER = "#e5a93b";

const GRID_PATH =
  Array.from({ length: 7 }, (_, i) => `M${(i + 1) * 20} 0v100`).join("") +
  Array.from({ length: 4 }, (_, i) => `M0 ${(i + 1) * 20}h160`);

function hashSlug(slug: string): number {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i += 1) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic LCG so a slug always draws the same radar. */
function seededRandom(seed: number): () => number {
  let state = seed || 0x9e3779b9;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const coord = (value: number): string => value.toFixed(1);

export function buildFallbackMapArt(
  slug: string,
  game: GameSlug,
  custom = false
): string {
  const accent = GAMES[game].accent;
  const detail = custom ? AMBER : CHALK;
  const random = seededRandom(hashSlug(slug));
  const between = (min: number, span: number) => min + random() * span;

  const cx = between(64, 32);
  const cy = between(38, 22);
  const shore = Array.from({ length: 8 }, (_, i) => {
    const angle = (i / 8) * Math.PI * 2;
    const radius = between(16, 12);
    return `${coord(cx + Math.cos(angle) * radius * 1.7)} ${coord(cy + Math.sin(angle) * radius)}`;
  }).join(" ");

  const lanes = [-1, 0, 1].map((lane) => {
    const endX = 80 + lane * between(30, 18);
    const endY = between(8, 8);
    const bendX = 80 + lane * 6 + between(-7, 14);
    const bendY = between(48, 16);
    return `M80 92Q${coord(bendX)} ${coord(bendY)} ${coord(endX)} ${coord(endY)}`;
  });

  const sites = Array.from({ length: 2 + Math.floor(random() * 2) }, () => {
    const x = coord(between(22, 106));
    const y = coord(between(14, 58));
    return `<rect x="${x}" y="${y}" width="12" height="9" fill="${accent}" fill-opacity=".2" stroke="${accent}" stroke-width=".8" stroke-opacity=".7"/>`;
  });

  const pips = Array.from({ length: 4 }, () => {
    const x = coord(between(18, 124));
    const y = coord(between(12, 66));
    return `<circle cx="${x}" cy="${y}" r="1.8" fill="${accent}" stroke="${INK}" stroke-width=".8"/>`;
  });

  return (
    `<rect width="160" height="100" fill="${INK}"/>` +
    `<path d="${GRID_PATH}" stroke="${GRID_LINE}" stroke-width=".6"/>` +
    `<rect x=".5" y=".5" width="159" height="99" fill="none" stroke="${EDGE}"/>` +
    (custom
      ? `<rect x="4" y="4" width="152" height="92" fill="none" stroke="${AMBER}" stroke-width=".8" stroke-dasharray="6 4" stroke-opacity=".7"/>`
      : "") +
    `<polygon points="${shore}" fill="${accent}" fill-opacity=".14" stroke="${accent}" stroke-width="1" stroke-opacity=".6"/>` +
    lanes
      .map(
        (d) =>
          `<path d="${d}" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" opacity=".14"/>` +
          `<path d="${d}" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>`
      )
      .join("") +
    sites.join("") +
    `<circle cx="${coord(cx)}" cy="${coord(cy)}" r="7" fill="none" stroke="${detail}" stroke-width="1.4" stroke-dasharray="4 2.6"/>` +
    `<circle cx="${coord(cx)}" cy="${coord(cy)}" r="2.2" fill="${detail}"/>` +
    pips.join("") +
    `<rect x="70" y="84" width="20" height="10" fill="${detail}" fill-opacity=".25" stroke="${detail}" stroke-width=".8"/>`
  );
}

export type MapThumbnailVariant = "hero" | "card" | "compact" | "thumb";

const VARIANT_CLASS: Record<MapThumbnailVariant, string> = {
  hero: "w-full aspect-[16/10] sm:w-60 lg:w-64 shrink-0 overflow-hidden rounded-xl border border-line bg-ground",
  card: "w-full aspect-[16/10] overflow-hidden rounded-lg border border-line bg-ground",
  compact: "w-full aspect-[16/10] overflow-hidden rounded-md border border-line bg-ground",
  thumb: "h-8 w-12 shrink-0 overflow-hidden rounded border border-line bg-ground",
};

export interface MapThumbnailProps {
  slug: string;
  name: string;
  game: GameSlug;
  custom?: boolean;
  imageUrl?: string;
  variant?: MapThumbnailVariant;
  className?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function MapThumbnail({
  slug,
  name,
  game,
  custom,
  imageUrl,
  variant = "card",
  className,
}: MapThumbnailProps) {
  const image = safeMediaUrl(imageUrl);
  const art = customArtFor(slug) ?? buildFallbackMapArt(slug, game, custom);

  return (
    <div className={twMerge(VARIANT_CLASS[variant], className)}>
      {image ? (
        <img
          src={image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />
      ) : (
        <svg
          viewBox="0 0 160 100"
          className="block h-full w-full"
          focusable="false"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid slice"
          dangerouslySetInnerHTML={{
            __html: `<title>${escapeHtml(name)}</title>${art}`,
          }}
        />
      )}
    </div>
  );
}
