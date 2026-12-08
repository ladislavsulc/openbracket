"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, TriangleAlert } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: unknown;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <section
      aria-labelledby="error-heading"
      className="mx-auto flex min-h-[60vh] max-w-[1380px] flex-col items-center justify-center px-4 py-20 text-center sm:px-6 lg:px-8"
    >
      <div className="flex max-w-2xl flex-col items-center">
        <span className="flex size-14 items-center justify-center rounded-full border border-crimson/40 bg-crimson/15">
          <TriangleAlert
            className="size-6 text-crimson"
            aria-hidden="true"
          />
        </span>

        <p className="mt-6 font-mono text-sm tracking-[0.25em] text-amber uppercase">
          Something went wrong
        </p>
        <h1
          id="error-heading"
          className="mt-3 font-display text-4xl font-bold tracking-tight text-chalk sm:text-5xl"
        >
          This page hit an error
        </h1>
        <p className="mt-4 text-base leading-relaxed text-pewter">
          OpenBracket ran into a problem while rendering this page. Retrying
          usually clears it. If it keeps happening, head back to the
          tournament explorer.
        </p>

        {digest ? (
          <p className="mt-6 rounded-md border border-line bg-surface px-4 py-2 font-mono text-xs text-pewter">
            Error ID: <code className="text-chalk">{digest}</code>
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-md bg-amber px-5 py-2.5 text-sm font-semibold text-ground transition-colors hover:bg-amber/85"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-chalk transition-colors hover:border-pewter/60 hover:bg-elevated"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Explore
          </Link>
        </div>
      </div>
    </section>
  );
}
