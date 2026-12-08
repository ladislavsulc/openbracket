import type { Metadata } from "next";
import { WikitextImporter } from "@/components/importer/wikitext-importer";

export const metadata: Metadata = {
  title: "Import from Liquipedia",
  description:
    "Fetch a Liquipedia tournament URL or paste wikitext to convert it into a validated OpenBracket tournament with a deterministic tier, YAML, JSON and Markdown exports.",
  alternates: {
    canonical: "/import",
  },
};

const STEPS = [
  {
    title: "Fetch a URL or paste source",
    body: "Enter any liquipedia.net tournament URL or paste its wikitext — infobox, participants, maps, prize pool, bracket and broadcast crew.",
  },
  {
    title: "Review the parsed draft",
    body: "Every field is mapped live, validated against the OpenBracket schema and scored with the transparent tier formula.",
  },
  {
    title: "Publish or export",
    body: "Publish straight to the calendar, or download clean YAML / JSON for a git-friendly pull request.",
  },
];

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8 max-w-3xl">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber">
          Liquipedia migration
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-chalk sm:text-4xl">
          Import a tournament from wikitext
        </h1>
        <p className="mt-3 leading-relaxed text-pewter">
          Paste an existing <code className="rounded-sm bg-elevated px-1.5 py-0.5 font-mono text-[13px] text-chalk">{"{{Infobox league}}"}</code>{" "}
          page. OpenBracket parses the metadata, participants, map pool, prize distribution, bracket and
          broadcast crew into a validated draft — then publishes it with a deterministic tier. No
          reviewer queue, no logo tribunal.
        </p>
      </header>

      <ol className="mb-8 grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="rounded-sm border border-line bg-surface px-4 py-3">
            <span className="font-mono text-xs tabular-nums text-amber">0{index + 1}</span>
            <p className="mt-1 text-sm font-semibold text-chalk">{step.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-meta">{step.body}</p>
          </li>
        ))}
      </ol>

      <WikitextImporter />
    </div>
  );
}
