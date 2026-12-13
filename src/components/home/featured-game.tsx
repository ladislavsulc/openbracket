import { ArrowRight, BookOpen, CalendarDays, Shield, Users } from "lucide-react";
import { HUB, number } from "@/lib/aoe2/calendar";

export type GameStats = { players: number; events: number; civs: number };

export function FeaturedGame({ stats }: { stats: GameStats }) {
  const links = [
    { href: "/tournaments", label: "Tournaments", count: stats.events, Icon: CalendarDays },
    { href: "/players", label: "Players", count: stats.players, Icon: Users },
    { href: "/civilizations", label: "Civilizations", count: stats.civs, Icon: Shield },
    { href: "/tech-tree", label: "Tech tree", Icon: BookOpen },
  ];
  return (
    <section aria-label="Featured game" className="portal-feature flex min-w-0 flex-col justify-between">
      <img alt="" src="/images/aoe2/valley.webp" width={2172} height={724} fetchPriority="high" />
      <div className="flex flex-1 flex-col items-start justify-center gap-5 p-5 sm:px-8 sm:py-7">
        <h2 className="font-display text-[clamp(1.95rem,3.8vw,3.3rem)] leading-[1.07] font-bold tracking-[-.05em] text-white">
          Age of Empires II
          <span className="mt-1 block text-[.62em] font-medium tracking-[-.03em] text-white/85">
            Definitive Edition
          </span>
        </h2>
        <a className="control primary" href={HUB}>
          Explore AoE2 <ArrowRight size={17} aria-hidden />
        </a>
      </div>
      <nav
        className="grid grid-cols-2 border-t border-white/15 bg-[#0a101a]/85 backdrop-blur-md sm:flex sm:justify-between sm:px-3"
        aria-label="Age of Empires II quick links"
      >
        {links.map(({ href, label, count, Icon }) => (
          <a
            key={href}
            href={HUB + href}
            className="group flex min-h-11 items-center gap-2 px-3 text-[13px] font-medium hover:bg-white/5 hover:text-amber focus-visible:-outline-offset-2 sm:min-h-14 sm:px-2 xl:px-4 xl:text-sm"
          >
            <Icon className="shrink-0 text-amber" size={16} aria-hidden />
            <span>{label}</span>
            {count !== undefined && (
              <span className="text-[12px] font-normal text-[#b8c5d6] tabular-nums max-[380px]:hidden lg:max-xl:hidden">
                {number(count)}
              </span>
            )}
          </a>
        ))}
      </nav>
    </section>
  );
}
