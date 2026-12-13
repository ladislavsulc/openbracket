import { ExternalLink } from "lucide-react";

const GITHUB_URL = "https://github.com/ladislavsulc/openbracket";

const FOOTER_COLUMNS = [
  {
    title: "Platform",
    links: [
      { href: "/games/aoe2", label: "Age of Empires II" },
      { href: "/rules", label: "Tier & Visibility Rules" },
      { href: "/players", label: "Player Directory" },
      { href: "/import", label: "Import Tournaments" },
      { href: "/organizers#directory", label: "Organizer directory" },
    ],
  },
  {
    title: "Open Data",
    links: [
      { href: "/games/aoe2/coverage", label: "Data sources & coverage" },
      { href: "/api-docs", label: "API Reference" },
      { href: "/llms.txt", label: "llms.txt" },
      { href: "/api/v1/calendar.ics", label: "Calendar (.ics)" },
      { href: "/api/v1/players", label: "Players API (JSON)" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1380px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <p className="font-display text-lg font-semibold text-chalk">
            OpenBracket
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-meta">
            An open esports encyclopedia. Find a tournament, explore a player’s record or run your own bracket.
          </p>
          <ul className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-meta">
            <li>Code licensed under MIT</li>
            <li aria-hidden="true">·</li>
            <li>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition-colors hover:text-chalk"
              >
                GitHub
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </div>

        {FOOTER_COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="text-xs font-semibold tracking-wider text-pewter uppercase">
              {column.title}
            </p>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-meta transition-colors hover:text-chalk"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line pt-4 text-sm text-meta md:col-span-3">
          <p>
            Created by{" "}
            <a href="https://www.ladislavsulc.com/" rel="author" className="inline-flex min-h-11 items-center text-chalk underline underline-offset-4 hover:text-ice">
              Ladislav Šulc
            </a>
          </p>
          <nav aria-label="Related projects" className="flex flex-wrap gap-x-5">
            <a href="https://kingofeurope.site/" className="inline-flex min-h-11 items-center text-chalk hover:text-ice">
              King of Europe
            </a>
            <a href="https://draft.kingofeurope.site/" className="inline-flex min-h-11 items-center text-chalk hover:text-ice">
              Draft Atlas
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
