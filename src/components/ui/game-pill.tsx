import Link from "next/link";
import { GAMES } from "@/lib/games";
import type { GameSlug } from "@/lib/types";

interface GamePillProps {
  game: GameSlug;
  linked?: boolean;
}

export function GamePill({ game, linked }: GamePillProps) {
  const config = GAMES[game];

  const content = (
    <>
      <span
        aria-hidden="true"
        className="size-2 rounded-full"
        style={{ backgroundColor: config.accent }}
      />
      <span className="font-mono text-xs font-medium tracking-wide text-pewter">
        {config.shortName}
      </span>
    </>
  );

  const className =
    "inline-flex items-center gap-2 rounded-full border border-line px-3 py-1";

  if (linked) {
    return (
      <Link
        href={`/?game=${game}`}
        className={`${className} transition-colors hover:border-pewter hover:text-chalk`}
        style={{ backgroundColor: config.accentSoft }}
      >
        {content}
      </Link>
    );
  }

  return (
    <span className={className} style={{ backgroundColor: config.accentSoft }}>
      {content}
    </span>
  );
}
