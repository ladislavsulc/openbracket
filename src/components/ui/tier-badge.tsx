import type { Tier } from "@/lib/types";

const TIER_STYLES: Record<Tier, string> = {
  S: "border-amber/50 bg-amber/15 text-amber",
  A: "border-ice/50 bg-ice/15 text-ice",
  B: "border-emerald/50 bg-emerald/15 text-emerald",
  C: "border-pewter/50 bg-pewter/15 text-pewter",
  Community: "border-line bg-elevated text-meta",
};

interface TierBadgeProps {
  tier: Tier;
  score?: number;
  compact?: boolean;
}

export function TierBadge({ tier, score, compact }: TierBadgeProps) {
  const label = compact ? tier : `Tier ${tier}`;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-mono font-semibold uppercase tracking-wide ${
        compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs"
      } ${TIER_STYLES[tier]}`}
    >
      {label}
      {score !== undefined ? (
        <span className="font-normal opacity-70">· {Math.round(score)}</span>
      ) : null}
    </span>
  );
}
