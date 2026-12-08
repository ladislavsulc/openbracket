import { GAMES } from "@/lib/games";
import type { GameSlug } from "@/lib/types";

interface TournamentCrestProps {
  name: string;
  shortName?: string;
  slug: string;
  game: GameSlug;
  accentColor?: string;
  size?: "sm" | "lg" | number;
}

function monogramFor(name: string, shortName?: string): string {
  const source = (shortName || name).trim();
  const upperMatch = source.match(/\b([A-Z]{2,4})\b/);
  if (upperMatch?.[1]) {
    return upperMatch[1].slice(0, 3);
  }
  const words = source
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(the|of|and|in|at|for|202\d)$/i.test(w));
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
  }
  return (words[0] ?? source).slice(0, 3).toUpperCase();
}

function hashSlug(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function CrestGeometry({
  game,
  variant,
  accent,
}: {
  game: GameSlug;
  variant: number;
  accent: string;
}) {
  // Subtle architectural vector frame tailored per game discipline
  switch (game) {
    case "aoe2":
      return (
        <>
          <path
            d="M24 4L41 11V24C41 34 33.5 41 24 44C14.5 41 7 34 7 24V11L24 4Z"
            fill={accent}
            fillOpacity="0.14"
            stroke={accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <path
            d="M15 14L24 10L33 14"
            stroke={accent}
            strokeOpacity="0.45"
            strokeWidth="1.2"
            fill="none"
          />
        </>
      );
    case "cs2":
      return (
        <>
          <polygon
            points="24,4 42,14 42,34 24,44 6,34 6,14"
            fill={accent}
            fillOpacity="0.14"
            stroke={accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <path
            d="M14 10H34M14 38H34"
            stroke={accent}
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
        </>
      );
    case "dota2":
      return (
        <>
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="5"
            fill={accent}
            fillOpacity="0.14"
            stroke={accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <path
            d="M11 37L37 11"
            stroke={accent}
            strokeOpacity="0.28"
            strokeWidth="2"
          />
        </>
      );
    case "sc2":
      return (
        <>
          <polygon
            points="24,3 44,24 24,45 4,24"
            fill={accent}
            fillOpacity="0.14"
            stroke={accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <polygon
            points="24,9 38,24 24,39 10,24"
            fill="none"
            stroke={accent}
            strokeOpacity="0.3"
            strokeWidth="1"
          />
        </>
      );
    case "valorant":
      return (
        <>
          <path
            d={
              variant % 2 === 0
                ? "M8 9H40L36 35L24 43L12 35L8 9Z"
                : "M10 6H38L42 24L24 43L6 24L10 6Z"
            }
            fill={accent}
            fillOpacity="0.14"
            stroke={accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <path
            d="M14 12L24 34L34 12"
            stroke={accent}
            strokeOpacity="0.24"
            strokeWidth="1.5"
            fill="none"
          />
        </>
      );
  }
}

export function TournamentCrest({
  name,
  shortName,
  slug,
  game,
  accentColor,
  size = "sm",
}: TournamentCrestProps) {
  const config = GAMES[game];
  const accent = accentColor || config.accent;
  const label = monogramFor(name, shortName);
  const variant = hashSlug(slug);
  const boxClass =
    size === "lg"
      ? "relative flex size-20 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated/90"
      : typeof size === "number"
        ? "relative flex shrink-0 items-center justify-center rounded-md border border-line bg-elevated/90"
        : "relative flex size-12 shrink-0 items-center justify-center rounded-md border border-line bg-elevated/90";
  const boxStyle =
    typeof size === "number" ? { width: size, height: size } : undefined;
  const textClass =
    size === "lg"
      ? "relative z-10 font-mono text-base font-bold tracking-wider"
      : "relative z-10 font-mono text-[11px] font-bold tracking-wider";
  const textStyle =
    typeof size === "number"
      ? { color: "#f3f1ea", fontSize: Math.round(size * 0.32) }
      : { color: "#f3f1ea" };

  return (
    <div aria-hidden="true" className={boxClass} style={boxStyle}>
      <svg
        viewBox="0 0 48 48"
        className="absolute inset-0 h-full w-full p-1"
        fill="none"
      >
        <CrestGeometry game={game} variant={variant} accent={accent} />
      </svg>
      <span className={textClass} style={textStyle}>
        {label}
      </span>
    </div>
  );
}
