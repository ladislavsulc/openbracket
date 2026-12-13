"use client";

import { usePathname } from "next/navigation";
import { ChevronDown, Menu, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CommandSearch } from "./command-search";

const primary = [
  ["/games/aoe2", "AoE2"],
  ["/players", "Players"],
  ["/maps", "Maps"],
  ["/studio", "Studio"],
];
const explore = [
  ["/", "All tournaments"],
  ["/games/aoe2/following", "Following on AoE2"],
  ["/organizers", "Organizers"],
  ["/rules", "Tier & visibility rules"],
  ["/studio/community/edits", "My contributions"],
  ["/import", "Import a tournament"],
  ["/api-docs", "Developer API"],
];
const games = [
  ["/games/aoe2", "Age of Empires II"],
  ["/games/sc2", "StarCraft II"],
  ["/games/cs2", "Counter-Strike 2"],
  ["/games/dota2", "Dota 2"],
  ["/games/valorant", "VALORANT"],
];

function Brand() {
  return (
    <a
      className="flex shrink-0 items-center gap-2 font-display text-[20px] font-bold tracking-[-.045em] text-chalk hover:text-amber"
      href="/"
    >
      <svg
        viewBox="0 0 36 28"
        className="h-7 w-8 text-amber"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        aria-hidden="true"
      >
        <path d="M1 2h13v24H1M1 14h13M14 8h13v12H14m13-6h8" />
      </svg>
      OpenBracket
    </a>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [menu, setMenu] = useState<"mobile" | "explore" | null>(null);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const mobile = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMenu(null);
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    function close(e: Event) {
      if (!header.current?.contains(e.target as Node)) setMenu(null);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenu(null);
        (menu === "explore" ? toggle : mobile).current?.focus();
      }
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  const link = ([href, label]: string[]) => {
    const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
    return (
      <a
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        onClick={() => setMenu(null)}
        className={
          "block rounded-md px-3 py-2 text-sm font-medium transition-colors " +
          (active ? "bg-amber/15 text-amber" : "text-chalk/85 hover:bg-elevated hover:text-white")
        }
      >
        {label}
      </a>
    );
  };

  return (
    <header ref={header} className="sticky top-0 z-50 border-b border-line bg-ground/95 backdrop-blur-md">
      <div className="site-width flex h-[60px] items-center justify-between gap-3 lg:gap-6">
        <Brand />
        <nav
          className="mr-auto hidden items-center gap-0.5 border-l border-line pl-4 lg:flex xl:gap-2"
          aria-label="Primary"
        >
          <div className="relative">
            <button
              type="button"
              ref={toggle}
              aria-expanded={menu === "explore"}
              aria-controls="explore-nav"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium hover:bg-elevated"
              onClick={() => setMenu(menu === "explore" ? null : "explore")}
            >
              Explore <ChevronDown size={15} aria-hidden />
            </button>
            {menu === "explore" && (
              <div
                id="explore-nav"
                className="absolute top-full left-0 mt-2 grid w-[405px] grid-cols-2 gap-3 rounded-lg border border-line bg-surface p-3 shadow-2xl"
              >
                <div>{explore.map(link)}</div>
                <div className="border-l border-line pl-3">{games.map(link)}</div>
              </div>
            )}
          </div>
          {primary.map(link)}
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <CommandSearch />
          <a
            href="/studio?new=1"
            aria-label="Create tournament"
            className="flex min-h-10 items-center justify-center gap-2 rounded-md bg-amber px-2.5 text-sm font-semibold text-ground transition-colors hover:bg-[#f5bb52] sm:px-4"
          >
            <Plus size={18} aria-hidden />
            <span className="hidden sm:inline">Create tournament</span>
          </a>
          <button
            type="button"
            ref={mobile}
            aria-expanded={menu === "mobile"}
            aria-controls="mobile-nav"
            aria-label={menu === "mobile" ? "Close menu" : "Open menu"}
            onClick={() => setMenu(menu === "mobile" ? null : "mobile")}
            className="inline-flex size-10 items-center justify-center rounded-md hover:bg-elevated lg:hidden"
          >
            {menu === "mobile" ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
      {menu === "mobile" && (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="absolute inset-x-0 max-h-[calc(100dvh-61px)] overflow-auto border-y border-line bg-surface p-3 shadow-2xl lg:hidden"
        >
          <div>{primary.map(link)}</div>
          <div className="mt-2 grid grid-cols-2 gap-x-1 border-t border-line pt-2">
            <div>{explore.map(link)}</div>
            <div>{games.map(link)}</div>
          </div>
        </nav>
      )}
    </header>
  );
}
