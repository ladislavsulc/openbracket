import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  Import,
  SlidersHorizontal,
  Users,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Page not found",
  description:
    "The page you are looking for does not exist on OpenBracket. Head back to the tournament explorer, player directory, studio, or Liquipedia importer.",
};

const QUICK_LINKS = [
  {
    href: "/",
    label: "Explore Tournaments",
    description: "Live and upcoming events across every game",
    icon: Compass,
  },
  {
    href: "/players",
    label: "Player Directory",
    description: "Native profiles with match history and open JSON",
    icon: Users,
  },
  {
    href: "/studio",
    label: "Visual Studio",
    description: "Build and edit tournaments without wikitext",
    icon: SlidersHorizontal,
  },
  {
    href: "/import",
    label: "Liquipedia Importer",
    description: "Convert a Liquipedia page into structured data",
    icon: Import,
  },
] as const;

export default function NotFound() {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto flex min-h-[60vh] max-w-[1380px] flex-col items-center justify-center px-4 py-20 text-center sm:px-6 lg:px-8"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        className="size-12"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="square"
      >
        <path d="M11 5H5v22h6" className="text-amber" />
        <path d="M21 5h6v22h-6" className="text-chalk" />
        <path d="M13 16h6" className="text-amber" />
      </svg>

      <p className="mt-6 font-mono text-sm tracking-[0.25em] text-amber uppercase">
        404
      </p>
      <h1
        id="not-found-heading"
        className="mt-3 font-display text-4xl font-bold tracking-tight text-chalk sm:text-5xl"
      >
        Page not found
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-pewter">
        The page you&apos;re looking for doesn&apos;t exist or has moved. Check
        the URL for typos, or jump to one of the places every bracket lives
        under.
      </p>

      <nav
        aria-label="Quick links"
        className="mt-10 grid w-full max-w-4xl gap-3 text-left sm:grid-cols-2"
      >
        {QUICK_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="group flex items-center gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-amber/60 hover:bg-elevated"
          >
            <link.icon
              className="size-5 shrink-0 text-amber"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-base font-semibold text-chalk">
                {link.label}
              </span>
              <span className="mt-0.5 block text-sm text-pewter">
                {link.description}
              </span>
            </span>
            <ArrowRight
              className="size-4 shrink-0 text-pewter transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </section>
  );
}
