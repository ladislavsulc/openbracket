"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, CodeXml, Copy, ExternalLink, X } from "lucide-react";
import { createPortal } from "react-dom";

export interface EmbedCodeDialogProps {
  tournamentSlug: string;
  tournamentName: string;
  accentColor?: string;
  className?: string;
}

type EmbedTheme = "dark" | "light" | "koe";
type CopyState = "idle" | "copied" | "manual";

interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

const THEME_OPTIONS: SegmentedOption<EmbedTheme>[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "koe", label: "King of Europe (Midnight & Gold)" },
];

const DEFAULT_EMBED_ORIGIN = "https://openbrackets.org";

const HEIGHT_OPTIONS: SegmentedOption<number>[] = [
  { value: 520, label: "520px" },
  { value: 680, label: "680px" },
  { value: 820, label: "820px" },
];

const THEME_BACKGROUND: Record<EmbedTheme, string> = {
  dark: "#0b0e13",
  light: "#f4f1ea",
  koe: "#0c1720",
};

const PREVIEW_MAX_HEIGHT = 600;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const selectOption = (
    event: ReactKeyboardEvent<HTMLDivElement>,
    index: number
  ) => {
    const next = (index + options.length) % options.length;
    onChange(options[next].value);
    const radios = event.currentTarget.querySelectorAll<HTMLElement>(
      '[role="radio"]'
    );
    radios[next]?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = options.findIndex((option) => option.value === value);
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        selectOption(event, current - 1);
        break;
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        selectOption(event, current + 1);
        break;
      case "Home":
        event.preventDefault();
        selectOption(event, 0);
        break;
      case "End":
        event.preventDefault();
        selectOption(event, options.length - 1);
        break;
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <span className="text-sm font-medium text-[#f3f1ea]">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="inline-flex rounded-lg border border-[#263042] bg-[#0b0e13] p-0.5"
      >
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(option.value)}
              className={`rounded-md px-3 py-1.5 font-mono text-xs tabular-nums transition-colors ${
                checked
                  ? "bg-[#1a212e] text-[#f3f1ea] shadow-sm"
                  : "text-[#9aa5b6] hover:text-[#f3f1ea]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function EmbedCodeDialog({
  tournamentSlug,
  tournamentName,
  accentColor = "#e5a93b",
  className,
}: EmbedCodeDialogProps) {
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const resetTimer = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<EmbedTheme>("dark");
  const [height, setHeight] = useState<number>(680);
  const [origin, setOrigin] = useState("");
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const embedUrl = `${origin}/embed/${tournamentSlug}?theme=${theme}`;
  const code = [
    `<iframe`,
    `  src="${embedUrl}"`,
    `  width="100%"`,
    `  height="${height}"`,
    `  style="border:0;border-radius:12px;background:${THEME_BACKGROUND[theme]}"`,
    `  loading="lazy"`,
    `  title="${escapeHtml(tournamentName)} — OpenBracket bracket"`,
    `></iframe>`,
  ].join("\n");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
      triggerRef.current?.focus();
    };
  }, [open]);

  const openDialog = () => {
    setOrigin(window.location.origin || DEFAULT_EMBED_ORIGIN);
    setCopyState("idle");
    setOpen(true);
  };

  const resetCopyState = () => {
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    setCopyState("idle");
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
      codeRef.current?.select();
      return;
    }
    resetTimer.current = window.setTimeout(() => setCopyState("idle"), 2000);
  };

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const current = document.activeElement;
    if (!panelRef.current.contains(current)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey && current === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const previewHeight = Math.min(height, PREVIEW_MAX_HEIGHT);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openDialog}
        className={`inline-flex items-center gap-2 rounded-lg border border-[#263042] bg-[#1a212e] px-3 py-2 text-sm font-medium text-[#f3f1ea] transition-colors hover:border-[#3a475f] hover:bg-[#222d40] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a93b] ${
          className ?? ""
        }`}
      >
        <CodeXml className="h-4 w-4" style={{ color: accentColor }} aria-hidden="true" />
        Embed Bracket
      </button>

      {mounted &&
        open &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              onKeyDown={trapFocus}
              className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#263042] bg-[#121720] text-[#f3f1ea] shadow-2xl outline-none sm:max-w-4xl sm:rounded-2xl"
            >
              <header className="flex items-start justify-between gap-4 border-b border-[#263042] px-5 py-4">
                <div>
                  <h2 id={titleId} className="text-lg font-semibold">
                    Embed this bracket
                  </h2>
                  <p className="text-sm text-[#9aa5b6]">
                    Paste one line into any website. Scores update live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close embed dialog"
                  className="rounded-md p-1.5 text-[#9aa5b6] transition-colors hover:bg-[#1a212e] hover:text-[#f3f1ea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a93b]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </header>

              <div className="grid gap-6 overflow-y-auto p-5 lg:grid-cols-2">
                <div className="flex flex-col gap-5">
                  <Segmented
                    label="Theme"
                    options={THEME_OPTIONS}
                    value={theme}
                    onChange={(next) => {
                      setTheme(next);
                      resetCopyState();
                    }}
                  />
                  <Segmented
                    label="Height"
                    options={HEIGHT_OPTIONS}
                    value={height}
                    onChange={(next) => {
                      setHeight(next);
                      resetCopyState();
                    }}
                  />
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">Embed code</span>
                      <button
                        type="button"
                        onClick={copyCode}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e5a93b] ${
                          copyState === "copied"
                            ? "bg-[#2ec27e]/15 text-[#2ec27e]"
                            : "bg-[#e5a93b] text-[#0b0e13] hover:bg-[#f0bb55]"
                        }`}
                      >
                        {copyState === "copied" ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copyState === "copied"
                          ? "Copied"
                          : copyState === "manual"
                            ? "Press ⌘/Ctrl+C"
                            : "Copy"}
                      </button>
                    </div>
                    <textarea
                      ref={codeRef}
                      readOnly
                      value={code}
                      rows={8}
                      spellCheck={false}
                      aria-label="iframe embed code"
                      className="w-full resize-none rounded-lg border border-[#263042] bg-[#0b0e13] p-3 font-mono text-xs leading-relaxed text-[#d7dee9] outline-none focus:border-[#e5a93b]"
                    />
                    <p className="mt-2 text-xs text-meta">
                      Embed URL:{" "}
                      <code className="font-mono text-[#9aa5b6]">{embedUrl}</code>
                    </p>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-meta">
                      Live preview
                    </span>
                    <a
                      href={embedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#38bdf8] hover:underline"
                    >
                      Open in new tab
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                  <iframe
                    key={`${theme}-${height}`}
                    title={`${tournamentName} bracket preview`}
                    src={embedUrl}
                    className="w-full rounded-lg border border-[#263042]"
                    style={{ height: previewHeight }}
                  />
                  {previewHeight < height && (
                    <p className="text-xs text-meta">
                      Preview capped at {PREVIEW_MAX_HEIGHT}px; the embed renders at{" "}
                      {height}px.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
