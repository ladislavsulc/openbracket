import { ExternalLink, Play, Trophy } from "lucide-react";
import { durationLabel, recordingLink } from "@/lib/series-details";
import { civPath } from "@/lib/aoe2/identity";
import { mapSlugFromName, getCatalogMapBySlug } from "@/lib/maps";
import type { BracketMatch } from "@/lib/types";
import { MapThumbnail } from "@/components/ui/map-thumbnail";

function Picks({ picks, origin }: { picks: string[]; origin: string }) {
  if (!picks.length) return <span aria-label="Civilization unknown">–</span>;
  return (
    <div className="flex flex-wrap gap-x-1">
      {picks.map((name, index) => (
        <a
          key={index}
          className="hover:underline"
          href={origin + civPath(name)}
          target={origin ? "_blank" : undefined}
          rel={origin ? "noreferrer" : undefined}
        >
          {name}
          {index < picks.length - 1 ? "," : ""}
        </a>
      ))}
    </div>
  );
}

export function GameResults({ match: m, origin = "" }: { match: BracketMatch; origin?: string }) {
  if (!m.games?.length) return null;
  return (
    <ol aria-label="Games played" className="grid min-w-0 gap-2 text-sm leading-5 [overflow-wrap:anywhere]">
      {m.games.map(({ map, winner, civsA, civsB, seconds, vod }, i) => {
        const slug = mapSlugFromName(map);
        const link = getCatalogMapBySlug(slug)?.game === "aoe2";
        const video = recordingLink(vod);
        return (
          <li key={i} className="grid min-w-0 gap-2 rounded-lg border border-current/15 p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {link && (
                <MapThumbnail slug={slug} name={map} game="aoe2" className="h-10 w-14 shrink-0 rounded-md" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs opacity-85">
                  Game {i + 1}
                  {seconds && " · " + durationLabel(seconds)}
                </div>
                {link ? (
                  <a
                    href={origin + "/maps/" + slug}
                    target={origin ? "_blank" : undefined}
                    rel={origin ? "noreferrer" : undefined}
                    className="font-semibold hover:underline"
                  >
                    {map}
                  </a>
                ) : (
                  <strong>{map}</strong>
                )}
              </div>
              {video && (
                <a
                  className="flex min-h-9 items-center gap-1 font-medium hover:underline"
                  href={video}
                  target="_blank"
                  rel="noopener nofollow noreferrer"
                >
                  <Play size={14} aria-hidden />
                  Watch <ExternalLink size={12} aria-hidden />
                </a>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-current/10 pt-2">
              {[m.entrantA, m.entrantB].map((entrant, j) => {
                const won = winner === (j ? "B" : "A");
                return (
                  <div key={j} className="min-w-0">
                    <div className="flex items-start gap-1">
                      {won && (
                        <>
                          <Trophy
                            className="mt-0.5 shrink-0 text-[var(--bt-accent-text,var(--amber))]"
                            size={14}
                            aria-hidden
                          />
                          <span className="sr-only">Winner</span>
                        </>
                      )}
                      <span className={won ? "font-semibold" : ""}>{entrant.label}</span>
                    </div>
                    <div className="mt-0.5 text-[13px] opacity-90">
                      <Picks picks={j ? civsB : civsA} origin={origin} />
                    </div>
                  </div>
                );
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
