"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { CommandSearch } from "./command-search";

const NAV_LINKS = [
  { href: "/", label: "Explore" },
  { href: "/players", label: "Players" },
  { href: "/maps", label: "Maps" },
  { href: "/studio", label: "Studio" },
  { href: "/rules", label: "Rules" },
] as const;

// Shown on the desktop bar from lg up so the primary links never crowd it.
const NAV_LINKS_WIDE = [
  { href: "/import", label: "Import" },
  { href: "/organizers", label: "Organizers" },
  { href: "/api-docs", label: "API" },
] as const;

const MOBILE_LINKS = [...NAV_LINKS, ...NAV_LINKS_WIDE];

const NAV_LINK_BASE =
  "rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-elevated hover:text-chalk";
const NAV_LINK_IDLE = "text-pewter";
const NAV_LINK_ACTIVE = "bg-elevated text-chalk";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function navLinkProps(pathname: string, href: string) {
  const active = isActive(pathname, href);
  return {
    "aria-current": active ? ("page" as const) : undefined,
    className: `${NAV_LINK_BASE} ${active ? NAV_LINK_ACTIVE : NAV_LINK_IDLE}`,
  };
}

function Emblem() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      className="size-8"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="square"
    >
      <path d="M11 5H5v22h6" className="text-amber" />
      <path d="M21 5h6v22h-6" className="text-chalk" />
      <path d="M13 16h6" className="text-amber" />
    </svg>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b border-line bg-ground/90 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-md text-chalk transition-colors hover:text-amber"
          onClick={() => setOpen(false)}
        >
          <Emblem />
          <span className="font-display text-lg font-semibold tracking-tight">
            OpenBracket
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} {...navLinkProps(pathname, link.href)}>
              {link.label}
            </Link>
          ))}
          {NAV_LINKS_WIDE.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              {...navLinkProps(pathname, link.href)}
              className={`${navLinkProps(pathname, link.href).className} hidden lg:inline-flex`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <CommandSearch />
          <Link
            href="/studio"
            className="hidden rounded-md bg-amber px-4 py-2 text-sm font-semibold text-ground transition-colors hover:bg-amber/85 sm:inline-flex"
          >
            + Create Tournament
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex size-10 items-center justify-center rounded-md text-chalk transition-colors hover:bg-elevated md:hidden"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id={menuId}
          aria-label="Mobile"
          className="border-t border-line bg-surface px-4 py-3 md:hidden"
        >
          <ul className="flex flex-col gap-1">
            {MOBILE_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setOpen(false)}
                  {...navLinkProps(pathname, link.href)}
                  className={`block ${navLinkProps(pathname, link.href).className}`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="pt-2">
              <Link
                href="/studio"
                onClick={() => setOpen(false)}
                className="block rounded-md bg-amber px-3 py-2.5 text-center text-sm font-semibold text-ground"
              >
                + Create Tournament
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
