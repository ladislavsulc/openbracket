"use client";

import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  CalendarPlus,
  Star,
  LayoutGrid,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePreferences } from "./follow-controls";
import { HUB } from "@/lib/aoe2/calendar";

const links = [
  ["", "Overview"],
  ["/tournaments", "Tournaments"],
  ["/results", "Results"],
  ["/schedule", "Schedule"],
  ["/players", "Players"],
  ["/teams", "Teams"],
  ["/ladder", "Ranked ladders"],
  ["/stats", "Stats"],
  ["/civilizations", "Civilizations"],
  ["/tech-tree", "Tech tree"],
  ["/maps", "Maps"],
  ["/countries", "Countries"],
  ["/draft", "Draft board"],
  ["/updates", "Updates"],
  ["/coverage", "Coverage"],
];
const sections = [
  [
    "Competition",
    [
      ["", "Overview"],
      ["/tournaments", "Tournaments"],
      ["/schedule", "Match schedule"],
      ["/tournaments/series", "Tournament series"],
      ["/results", "Results"],
      ["/teams/history", "Team results"],
      ["/following", "Following"],
    ],
  ],
  [
    "Players & teams",
    [
      ["/players", "Players"],
      ["/players/compare", "Head to head"],
      ["/teams", "Teams"],
      ["/countries", "Countries"],
      ["/ladder", "Ranked ladders"],
      ["/players?view=lineups", "Event lineups"],
    ],
  ],
  [
    "Game reference",
    [
      ["/civilizations", "Civilizations"],
      ["/civilizations/compare", "Compare civs"],
      ["/tech-tree", "Tech tree"],
      ["/tech-tree/compare", "Compare units"],
      ["/maps", "Maps"],
      ["/draft", "Draft board"],
    ],
  ],
  [
    "Data & news",
    [
      ["/stats", "1v1 stats"],
      ["/stats/teams", "Team stats"],
      ["/updates", "Updates"],
      ["/coverage", "Coverage"],
    ],
  ],
] as const;
const feed = "/api/v1/aoe2/calendar.ics";

export function Subscribe() {
  const menu = useRef<HTMLDetailsElement>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  useEffect(() => {
    function close(event: Event) {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  async function copy() {
    const url = new URL(feed, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3500);
    } catch {
      setManual(url);
    }
  }
  return (
    <details
      ref={menu}
      className="relative z-10 w-fit text-sm"
      onKeyDown={(e) => {
        if (e.key === "Escape" && menu.current) {
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="flex min-h-10 list-none items-center gap-2.5 rounded-md border border-white/45 bg-ground/75 px-3.5 font-medium text-chalk backdrop-blur-sm hover:bg-ground [&::-webkit-details-marker]:hidden">
        <CalendarDays size={17} aria-hidden /> Subscribe to calendar <ChevronDown size={15} aria-hidden />
      </summary>
      <div className="calendar-menu absolute top-full left-0 mt-1.5 w-64 rounded-lg border border-line bg-surface p-2 shadow-2xl">
        <p className="px-2 py-2 text-xs leading-5 text-pewter">
          Follow current and upcoming AoE2 events. Your calendar controls refresh timing.
        </p>
        <a href="webcal://openbrackets.org/api/v1/aoe2/calendar.ics">
          <CalendarPlus />
          Open calendar app
        </a>
        <button type="button" onClick={copy} aria-live="polite">
          {copied ? <Check /> : <Copy />}
          {copied ? "Link copied" : "Copy subscription link"}
        </button>
        {manual && (
          <input readOnly aria-label="Subscription link" onFocus={(e) => e.target.select()} value={manual} />
        )}
        <a href={feed} download="openbracket-aoe2.ics">
          <Download />
          Download .ics file
        </a>
      </div>
    </details>
  );
}

export function HubNav() {
  const pathname = usePathname();
  const { data } = usePreferences();
  const overview = pathname === HUB;
  const nav = useRef<HTMLElement>(null);
  const all = useRef<HTMLDetailsElement>(null);
  // Measure actual labels so font settings, translation and narrow phones
  // never leave half a link in the row. Retain the current section at any width.
  useLayoutEffect(() => {
    const list = nav.current;
    if (!list) return;
    let mounted = true;
    const update = () => {
      if (!mounted) return;
      const items = Array.from(list.querySelectorAll("a"));
      for (const link of items) link.removeAttribute("data-collapsed");
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const widths = items.map((link) => Math.ceil(link.getBoundingClientRect().width));
      const current = items.findIndex((link) => link.hasAttribute("aria-current"));
      const visible = new Set<number>();
      let free = list.clientWidth;
      const priorities = [current, 0, 1, 4, 2, 3, 5, 6, 7, 8, 9, 10];
      for (const i of priorities) {
        if (i < 0 || visible.has(i)) continue;
        const need = widths[i] + (visible.size ? gap : 0);
        if (free < need && visible.size) continue;
        visible.add(i);
        free -= need;
      }
      items.forEach((link, i) => link.toggleAttribute("data-collapsed", !visible.has(i)));
      list.scrollLeft = 0;
    };
    const close = (e: Event) => {
      if (all.current && !all.current.contains(e.target as Node)) all.current.open = false;
    };
    update();
    void document.fonts.ready.then(update);
    // Collapsing links can change the height of the observed row in WebKit.
    // Apply the new layout outside the observer's own delivery cycle.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    });
    observer.observe(list);
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      mounted = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [pathname]);
  const followed = pathname === HUB + "/following";
  return (
    <>
      {overview ? (
        <div className="aoe-hero">
          <img alt="" src="/images/aoe2/valley.webp" width={2172} height={724} fetchPriority="high" />
          <div className="site-width relative flex min-h-[214px] flex-col items-start justify-center gap-5 py-7 sm:min-h-[244px]">
            <h1 className="font-display text-[clamp(2rem,4vw,3.55rem)] leading-[1.06] font-bold tracking-[-.05em] text-white">
              Age of Empires II
              <span className="mt-1 block text-[.66em] font-medium tracking-[-.035em] text-white/85">
                Definitive Edition
              </span>
            </h1>
            <Subscribe />
          </div>
        </div>
      ) : (
        <div className="site-width flex items-center gap-2 pt-5 text-sm">
          <a href={HUB} className="font-semibold text-pewter hover:text-amber">
            Age of Empires II
          </a>
          <ChevronRight className="text-meta" size={14} aria-hidden />
          <span className="text-pewter">Definitive Edition</span>
        </div>
      )}
      <div className="border-b border-line">
        <div className="site-width">
          <div className="relative flex items-stretch">
            <nav
              ref={nav}
              aria-label="Age of Empires II"
              className="aoe-sections relative flex min-w-0 flex-1 gap-4 overflow-x-auto sm:gap-5 xl:gap-6"
            >
              {links.map(([href, label]) => {
                const active = pathname === HUB + href || (!!href && pathname.startsWith(HUB + href + "/"));
                return (
                  <a
                    href={HUB + href}
                    key={href}
                    aria-current={active ? "page" : undefined}
                    className={
                      "flex shrink-0 items-center gap-1.5 border-b-[3px] py-3.5 text-[14px] font-medium sm:text-[15px] " +
                      (active ? "border-amber text-chalk" : "border-transparent text-pewter hover:text-chalk")
                    }
                  >
                    {label}
                  </a>
                );
              })}
            </nav>
            <a
              href={HUB + "/following"}
              aria-label="Following"
              title="Following"
              aria-current={followed ? "page" : undefined}
              className={
                "inline-flex min-w-10 shrink-0 items-center justify-center gap-1.5 border-b-[3px] text-sm font-medium sm:px-2 " +
                (followed ? "border-amber text-chalk" : "border-transparent text-pewter hover:text-amber")
              }
            >
              <Star size={17} aria-hidden fill={data?.follows.length ? "currentColor" : "none"} />
              <span className="hidden sm:inline">Following</span>
            </a>
            <details
              ref={all}
              className="relative flex shrink-0 items-center sm:ml-3"
              onKeyDown={(e) => {
                if (e.key === "Escape" && all.current) {
                  all.current.open = false;
                  all.current.querySelector("summary")?.focus();
                }
              }}
            >
              <summary
                className="flex min-h-10 min-w-10 cursor-pointer list-none items-center justify-center gap-2 rounded-md text-sm font-medium text-pewter hover:bg-elevated hover:text-white sm:px-2 [&::-webkit-details-marker]:hidden"
                aria-label="All sections for AoE2"
              >
                <LayoutGrid aria-hidden size={18} />
                <span className="hidden sm:inline">All sections</span>
              </summary>
              <nav
                aria-label="All sections for AoE2"
                className="absolute top-full right-0 z-30 grid max-h-[58dvh] w-[min(432px,calc(100vw-2rem))] grid-cols-2 gap-x-1 gap-y-3 overflow-auto overscroll-contain rounded-lg border border-line bg-elevated p-2 text-sm shadow-2xl sm:gap-x-4 sm:p-4"
              >
                {sections.map(([group, items]) => (
                  <div key={group} className="min-w-0">
                    <p className="mx-2 mb-1 flex min-h-9 items-center border-b border-line text-[13px] font-semibold text-chalk">
                      {group}
                    </p>
                    {items.map(([href, label]) => (
                      <a
                        key={href}
                        href={HUB + href}
                        aria-current={pathname === HUB + href ? "page" : undefined}
                        className="flex min-h-11 items-center gap-1.5 rounded px-2 py-1 text-pewter hover:bg-line hover:text-chalk aria-[current=page]:bg-amber/10 aria-[current=page]:text-amber"
                      >
                        {label}
                      </a>
                    ))}
                  </div>
                ))}
              </nav>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}
