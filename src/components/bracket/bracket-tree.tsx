"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Clock,
  Columns3,
  ExternalLink,
  List,
  Radio,
  Trophy,
  X,
} from "lucide-react";
import { formatSeries, recordingLink } from "@/lib/series-details";
import { utcClock, utcSchedule } from "@/lib/utc";
import { CountryFlag } from "@/components/ui/country-flag";
import { getCountryName } from "@/lib/countries";
import {
  type GameSlug,
  type Participant,
  type BracketMatch,
  type BracketRound,
} from "@/lib/types";

import { profilePath, playerKey } from "@/lib/aoe2/identity";

export type BracketTheme = "dark" | "light" | "koe";

export interface BracketTreeProps {
  rounds: BracketRound[];
  theme?: BracketTheme;
  accentColor?: string;
  compact?: boolean;
  tournamentSlug?: string;
  game?: GameSlug;
  participants?: readonly Participant[];
  teamSize?: number;
}

type Side = "A" | "B";

interface Selection {
  matchId: string;
  side: Side | null;
}

interface Box {
  left: number;
  top: number;
  right: number;
  width: number;
  height: number;
}

interface Connector {
  id: string;
  fromId: string;
  toId: string;
  d: string;
}

interface HighlightPath {
  matches: Set<string>;
  entrants: Set<string>;
}

interface Entrant {
  label: string;
  seed?: string;
  country?: string;
  score?: number | null;
  winner?: boolean;
}

interface MatchCardProps {
  match: BracketMatch;
  path: HighlightPath;
  hasActiveSelection: boolean;
  selected: Selection | null;
  compact: boolean;
  connectable: boolean;
  square: boolean;
  onHover: (selection: Selection | null) => void;
  onSelect: (selection: Selection) => void;
}

const DEFAULT_ACCENT = "#e5a93b";
const KOE_GOLD = "#dfc28d";
const KOE_ORIGIN = "https://openbrackets.org";
const LIVE_COLOR = "#e5484d";
const SIDES: readonly Side[] = ["A", "B"];
const TRAILING_BEST_OF = /\s*[·•-]\s*BO\s*\d+\s*$/i;
const PLACEHOLDER_LABEL = /^(bye|winner|loser|tbd|to be determined)\b/i;

const THEME_TOKENS: Record<BracketTheme, Record<string, string>> = {
  dark: {
    "--bt-ground": "#0b0e13",
    "--bt-panel": "#121720",
    "--bt-card": "#1a212e",
    "--bt-border": "#263042",
    "--bt-text": "#f3f1ea",
    "--bt-muted": "#9aa5b6",
    "--bt-meta": "#93a3ba",
    "--bt-chip": "#263042",
    "--bt-hover": "#222d40",
    "--bt-connector": "#3a475f",
    "--bt-accent-text": "var(--bt-accent)",
    "--bt-live-text": "#f87171",
  },
  light: {
    "--bt-ground": "#f4f1ea",
    "--bt-panel": "#fffdf8",
    "--bt-card": "#ffffff",
    "--bt-border": "#d9d3c6",
    "--bt-text": "#15181e",
    "--bt-muted": "#5a6373",
    "--bt-meta": "#596272",
    "--bt-chip": "#ece7dc",
    "--bt-hover": "#f3efe6",
    "--bt-connector": "#b9b2a3",
    "--bt-accent-text": "#8a5600",
    "--bt-live-text": "#b91c1c",
  },
  koe: {
    "--bt-ground": "#0c1720",
    "--bt-panel": "#122430",
    "--bt-card": "#172c3a",
    "--bt-border": "#3b4b53",
    "--bt-text": "#f0ede4",
    "--bt-muted": "#aebbc1",
    "--bt-meta": "#9fb2bd",
    "--bt-chip": "#122430",
    "--bt-hover": "#1d3644",
    "--bt-connector": "#3b4b53",
    "--bt-accent-text": "#dfc28d",
    "--bt-live-text": "#f87171",
  },
};

const corner = (square: boolean, rounded: string): string =>
  square ? "rounded-none" : rounded;

const LOCAL_SCHEDULE = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
});

const subscribeToNothing = () => () => {};

function useMounted(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getEntrant(match: BracketMatch, side: Side): Entrant {
  return side === "A" ? match.entrantA : match.entrantB;
}

function hasScore(entrant: Entrant): entrant is Entrant & { score: number } {
  return typeof entrant.score === "number";
}

function isWinnerSide(match: BracketMatch, side: Side): boolean {
  const entrant = getEntrant(match, side);
  const other = getEntrant(match, side === "A" ? "B" : "A");
  if (entrant.winner !== undefined) return entrant.winner;
  if (other.winner) return false;
  if (hasScore(entrant) && hasScore(other) && entrant.score !== other.score) {
    return entrant.score > other.score;
  }
  return false;
}

function entrantKey(matchId: string, side: Side): string {
  return `${matchId}:${side}`;
}

function resolveNextSlot(
  match: BracketMatch,
  side: Side,
  byId: Map<string, BracketMatch>
): { match: BracketMatch; side: Side } | null {
  if (!match.nextMatchId) return null;
  const next = byId.get(match.nextMatchId);
  if (!next) return null;
  const label = getEntrant(match, side).label;
  for (const nextSide of SIDES) {
    const nextLabel = getEntrant(next, nextSide).label;
    if (nextLabel === `Winner ${match.id}`) return { match: next, side: nextSide };
    if (label && label.toUpperCase() !== "TBD" && nextLabel === label) {
      return { match: next, side: nextSide };
    }
  }
  return null;
}

function resolvePrevSlot(
  match: BracketMatch,
  side: Side,
  byId: Map<string, BracketMatch>,
  feedersOf: Map<string, BracketMatch[]>
): { match: BracketMatch; side: Side | null } | null {
  const label = getEntrant(match, side).label;
  const winnerReference = /^Winner\s+(.+)$/i.exec(label);
  if (winnerReference?.[1]) {
    const previous = byId.get(winnerReference[1].trim());
    if (previous) return { match: previous, side: null };
  }
  for (const previous of feedersOf.get(match.id) ?? []) {
    for (const previousSide of SIDES) {
      const entrant = getEntrant(previous, previousSide);
      if (
        entrant.label === label &&
        (previous.status !== "completed" ||
          isWinnerSide(previous, previousSide))
      ) {
        return { match: previous, side: previousSide };
      }
    }
  }
  return null;
}

function buildHighlightPath(
  columns: BracketRound[],
  selection: Selection | null,
  byId: Map<string, BracketMatch>,
  feedersOf: Map<string, BracketMatch[]>
): HighlightPath {
  const path: HighlightPath = { matches: new Set(), entrants: new Set() };
  if (!selection) return path;
  const origin = byId.get(selection.matchId);
  if (!origin) return path;

  path.matches.add(origin.id);
  if (selection.side) path.entrants.add(entrantKey(origin.id, selection.side));

  if (selection.side) {
    const visited = new Set<string>();
    let cursor = origin;
    let cursorSide: Side = selection.side;
    while (!visited.has(cursor.id)) {
      visited.add(cursor.id);
      if (cursor.status === "completed" && !isWinnerSide(cursor, cursorSide)) {
        break;
      }
      const next = resolveNextSlot(cursor, cursorSide, byId);
      if (!next) break;
      path.matches.add(next.match.id);
      path.entrants.add(entrantKey(next.match.id, next.side));
      cursor = next.match;
      cursorSide = next.side;
    }
  } else if (origin.nextMatchId) {
    const next = byId.get(origin.nextMatchId);
    if (next) path.matches.add(next.id);
  }

  const queue: Array<{ match: BracketMatch; side: Side | null }> = [
    { match: origin, side: selection.side },
  ];
  const visited = new Set<string>();
  let current = queue.shift();
  while (current) {
    const sides: readonly Side[] = current.side ? [current.side] : SIDES;
    for (const side of sides) {
      const key = entrantKey(current.match.id, side);
      if (visited.has(key)) continue;
      visited.add(key);
      const previous = resolvePrevSlot(
        current.match,
        side,
        byId,
        feedersOf
      );
      if (!previous) continue;
      path.matches.add(previous.match.id);
      if (previous.side) {
        path.entrants.add(entrantKey(previous.match.id, previous.side));
      }
      queue.push({ match: previous.match, side: previous.side });
    }
    current = queue.shift();
  }

  return path;
}

function formatScore(entrant: Entrant, live: boolean): string {
  if (hasScore(entrant)) return String(entrant.score);
  return live ? "0" : "–";
}

function LiveIndicator() {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[var(--bt-live-text)]">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--bt-live)] motion-reduce:animate-none" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--bt-live)]" />
      </span>
      LIVE
    </span>
  );
}

function EntrantRow({
  match,
  side,
  path,
  selected,
  compact,
  square,
  onHover,
  onSelect,
}: {
  match: BracketMatch;
  side: Side;
  path: HighlightPath;
  selected: Selection | null;
  compact: boolean;
  square: boolean;
  onHover: (selection: Selection | null) => void;
  onSelect: (selection: Selection) => void;
}) {
  const entrant = getEntrant(match, side);
  const other = getEntrant(match, side === "A" ? "B" : "A");
  const completed = match.status === "completed";
  const live = match.status === "live";
  const winner = completed ? isWinnerSide(match, side) : entrant.winner === true;
  const lost =
    completed && !winner && (hasScore(entrant) || hasScore(other));
  const highlighted = path.entrants.has(entrantKey(match.id, side));
  const placeholder = PLACEHOLDER_LABEL.test(entrant.label);
  const score = formatScore(entrant, live);
  const isSelected =
    selected?.matchId === match.id && selected.side === side;
  const textSize = compact ? "text-[13px]" : "text-sm";
  const countryName = getCountryName(entrant.country);

  return (
    <button
      type="button"
      onMouseEnter={() => onHover({ matchId: match.id, side })}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover({ matchId: match.id, side })}
      onBlur={() => onHover(null)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect({ matchId: match.id, side });
      }}
      aria-pressed={isSelected}
      aria-description={[entrant.seed && "Seed " + entrant.seed, countryName, winner && "Winner", "Score " + score].filter(Boolean).join(", ")}
      className={`relative flex w-full items-center gap-2 ${corner(square, "rounded-md")} px-2 text-left transition-colors ${
        compact ? "py-0.5" : "py-1.5"
      } ${
        highlighted
          ? "bg-[var(--bt-accent-soft)]"
          : "hover:bg-[var(--bt-hover)] focus-visible:bg-[var(--bt-hover)]"
      } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bt-accent)]`}
    >
      {winner && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-0 w-[3px] ${corner(square, "rounded-full")} bg-[var(--bt-accent)]`}
        />
      )}
      {entrant.seed && (
        <span className={`min-w-[2.25rem] ${corner(square, "rounded")} bg-[var(--bt-chip)] px-1 py-px text-center font-mono text-[10px] font-semibold text-[var(--bt-muted)] tabular-nums`}>
          {entrant.seed}
        </span>
      )}
      {entrant.country && (
        <CountryFlag
          code={entrant.country}
          size="xs"
          title={countryName ?? entrant.country}
        />
      )}
      <span
        className={`min-w-0 flex-1 truncate ${textSize} ${
          lost || placeholder
            ? "text-[var(--bt-muted)]"
            : "font-medium text-[var(--bt-text)]"
        } ${placeholder ? "italic" : ""}`}
      >
        {entrant.label}
      </span>
      <span
        className={`w-6 shrink-0 text-right font-mono font-bold tabular-nums ${textSize} ${
          winner
            ? "text-[var(--bt-accent-text)]"
            : lost
              ? "text-[var(--bt-meta)]"
              : "text-[var(--bt-text)]"
        }`}
      >
        {score}
      </span>
    </button>
  );
}

function MatchCard({
  match,
  path,
  hasActiveSelection,
  selected,
  compact,
  connectable,
  square,
  onHover,
  onSelect,
}: MatchCardProps) {
  const inPath = path.matches.has(match.id);
  const dimmed = hasActiveSelection && !inPath;
  const lit = hasActiveSelection && inPath;
  const live = match.status === "live";
  const date = parseDate(match.scheduledAt);

  return (
    <article
      data-match-id={connectable ? match.id : undefined}
      className={`relative w-full ${corner(square, "rounded-lg")} border transition-[background-color,border-color,opacity,box-shadow] duration-150 ${
        lit
          ? "border-[color:var(--bt-accent)] bg-[var(--bt-card-active)] shadow-[0_0_0_1px_var(--bt-accent)]"
          : "border-[color:var(--bt-border)] bg-[var(--bt-card)]"
      } ${dimmed ? "opacity-40" : ""}`}
    >
      <button
        type="button"
        onClick={() => onSelect({ matchId: match.id, side: null })}
        aria-pressed={selected?.matchId === match.id && selected.side === null}
        aria-description={`${match.entrantA.label} vs ${match.entrantB.label}, ${formatSeries(match)}`}
        className={`flex w-full items-center justify-between gap-2 border-b border-[color:var(--bt-border)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--bt-accent)] ${
          compact ? "px-2.5 py-1" : "px-3 py-1.5"
        }`}
      >
        <span className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold tracking-wide text-[var(--bt-muted)] tabular-nums">
            {match.id}
          </span>
          {live && <LiveIndicator />}
        </span>
        <span className="flex items-center gap-1.5">
          {date && !live && (
            <time
              dateTime={match.scheduledAt}
              className="font-mono text-[11px] text-[var(--bt-meta)] tabular-nums"
            >
              {utcClock(date)}
            </time>
          )}
          <span className={`${corner(square, "rounded")} border border-[color:var(--bt-border)] px-1 py-px font-mono text-[10px] font-medium text-[var(--bt-muted)]`}>
            {formatSeries(match).toUpperCase()}
          </span>
        </span>
      </button>
      <div className={`flex flex-col ${compact ? "gap-0.5 p-1" : "gap-1 p-1.5"}`}>
        <EntrantRow
          match={match}
          side="A"
          path={path}
          selected={selected}
          compact={compact}
          square={square}
          onHover={onHover}
          onSelect={onSelect}
        />
        <EntrantRow
          match={match}
          side="B"
          path={path}
          selected={selected}
          compact={compact}
          square={square}
          onHover={onHover}
          onSelect={onSelect}
        />
      </div>
      {(match.ruling || match.playAll && match.status === "completed" && match.entrantA.score === match.entrantB.score || !!match.games?.length) &&
        <p className="border-t border-[color:var(--bt-border)] px-3 py-1.5 text-xs text-[var(--bt-accent-text)]">
          {[match.ruling ? match.ruling.type === "admin" ? "Admin decision" : "Forfeit" :
            match.playAll && match.status === "completed" && match.entrantA.score === match.entrantB.score ? "Draw" : "",
            match.games?.length ? "Game log available" : ""].filter(Boolean).join(" · ")}
        </p>}
      {match.note && (
        <p className="border-t border-[color:var(--bt-border)] px-3 py-1.5 text-[11px] leading-snug text-[var(--bt-muted)]">
          {match.note}
        </p>
      )}
    </article>
  );
}

function RoundHeading({
  round,
  compact,
  square,
  liveCount,
}: {
  round: BracketRound;
  compact: boolean;
  square: boolean;
  liveCount: number;
}) {
  const dateLabel = round.dateLabel?.replace(TRAILING_BEST_OF, "").trim();
  return (
    <div
      className={`flex shrink-0 flex-col justify-end ${
        compact ? "h-14 gap-1 pb-2" : "h-16 gap-1.5 pb-3"
      }`}
    >
      <h3 className="truncate text-sm font-semibold text-[var(--bt-text)]">
        {round.title}
      </h3>
      <div className="flex items-center gap-2">
        {dateLabel && (
          <span className="truncate font-mono text-[11px] text-[var(--bt-meta)] tabular-nums">
            {dateLabel}
          </span>
        )}
        <span className={`${corner(square, "rounded-full")} border border-[color:var(--bt-border)] px-1.5 py-px font-mono text-[10px] text-[var(--bt-muted)]`}>
          {round.matches[0]?.playAll ? "All " : "BO"}{round.bestOf}
        </span>
        {liveCount > 0 && (
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[var(--bt-live-text)]">
            <span className={`h-1.5 w-1.5 ${corner(square, "rounded-full")} bg-[var(--bt-live)]`} />
            {liveCount} live
          </span>
        )}
      </div>
    </div>
  );
}

function BestOfPill({
  bestOf,
  square,
}: {
  bestOf: number;
  square: boolean;
}) {
  return (
    <span className={`${corner(square, "rounded")} border border-[color:var(--bt-border)] px-1 py-px font-mono text-[10px] text-[var(--bt-muted)]`}>
      BO{bestOf}
    </span>
  );
}

export function BracketTree({
  rounds,
  theme = "dark",
  accentColor = DEFAULT_ACCENT,
  compact = false,
  tournamentSlug,
  game,
  participants,
  teamSize = 1,
}: BracketTreeProps) {
  const baseId = useId();
  const detailsRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<number, HTMLButtonElement>());
  const [boxes, setBoxes] = useState<Map<string, Box>>(() => new Map());
  const [hovered, setHovered] = useState<Selection | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [activeRound, setActiveRound] = useState(0);
  const [fullScroll, setFullScroll] = useState(false);
  const mounted = useMounted();
  const square = theme === "koe";
  const accent = theme === "koe" ? KOE_GOLD : accentColor;

  const columns = useMemo(
    () =>
      rounds.map((round) => ({
        ...round,
        matches: [...round.matches].sort((a, b) => a.order - b.order),
      })),
    [rounds]
  );

  const byId = useMemo(
    () =>
      new Map(
        columns.flatMap((round) =>
          round.matches.map((match) => [match.id, match] as const)
        )
      ),
    [columns]
  );

  const feedersOf = useMemo(() => {
    const map = new Map<string, BracketMatch[]>();
    for (const round of columns) {
      for (const match of round.matches) {
        if (!match.nextMatchId) continue;
        const list = map.get(match.nextMatchId) ?? [];
        list.push(match);
        map.set(match.nextMatchId, list);
      }
    }
    return map;
  }, [columns]);

  const active = hovered ?? selected;
  const activeMatch = active ? (byId.get(active.matchId) ?? null) : null;
  useLayoutEffect(() => {
    if (detailsRef.current) detailsRef.current.scrollTop = 0;
  }, [activeMatch?.id]);
  const path = useMemo(
    () => buildHighlightPath(columns, active, byId, feedersOf),
    [columns, active, byId, feedersOf]
  );

  const style = useMemo(() => {
    const tokens: Record<string, string> = {
      ...THEME_TOKENS[theme],
      "--bt-accent": accent,
      "--bt-live": LIVE_COLOR,
      "--bt-accent-soft": "color-mix(in srgb, var(--bt-accent) 16%, transparent)",
      "--bt-card-active": `color-mix(in srgb, var(--bt-accent) 9%, ${theme === "light" ? "#ffffff" : THEME_TOKENS[theme]["--bt-card"]})`,
    };
    return tokens as CSSProperties;
  }, [theme, accent]);

  const safeRound = Math.min(activeRound, Math.max(0, columns.length - 1));
  const activeColumn = columns[safeRound];

  const measure = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width === 0) return;
    const next = new Map<string, Box>();
    for (const node of canvas.querySelectorAll<HTMLElement>("[data-match-id]")) {
      const id = node.dataset.matchId;
      if (!id) continue;
      const rect = node.getBoundingClientRect();
      next.set(id, {
        left: rect.left - bounds.left,
        top: rect.top - bounds.top,
        right: rect.right - bounds.left,
        width: rect.width,
        height: rect.height,
      });
    }
    setBoxes(next);
  }, []);

  useLayoutEffect(() => {
    measure();
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(canvas);
    for (const node of canvas.querySelectorAll("[data-match-id]")) {
      observer.observe(node);
    }
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(measure).catch(() => undefined);
    }
    return () => observer.disconnect();
  }, [measure, columns]);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  const toggleSelection = useCallback((selection: Selection) => {
    setSelected((current) =>
      current &&
      current.matchId === selection.matchId &&
      current.side === selection.side
        ? null
        : selection
    );
  }, []);

  const clearSelection = useCallback(() => {
    setSelected(null);
    setHovered(null);
  }, []);

  const onTabKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 || columns.length === 0) return;
    event.preventDefault();
    const next = (safeRound + delta + columns.length) % columns.length;
    setActiveRound(next);
    tabRefs.current.get(next)?.focus();
  };

  if (columns.length === 0) {
    return (
      <div
        style={style}
        className={`flex flex-col items-center justify-center gap-3 ${corner(square, "rounded-xl")} border border-[color:var(--bt-border)] bg-[var(--bt-panel)] px-6 py-14 text-center`}
      >
        <Trophy
          className="h-8 w-8 text-[var(--bt-accent)]"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-[var(--bt-text)]">
          Bracket not published yet
        </p>
        <p className="max-w-sm text-sm text-[var(--bt-muted)]">
          The organizer has not published a bracket for this tournament.
          {tournamentSlug && (
            <>
              {" "}
              <a
                href={`/studio/${tournamentSlug}`}
                className="font-medium text-[var(--bt-accent-text)] hover:underline"
              >
                Open in Studio
              </a>
            </>
          )}
        </p>
      </div>
    );
  }

  const connectors: Connector[] = [];
  for (const round of columns) {
    for (const match of round.matches) {
      if (!match.nextMatchId) continue;
      const from = boxes.get(match.id);
      const to = boxes.get(match.nextMatchId);
      if (!from || !to) continue;
      const startX = from.right;
      const startY = from.top + from.height / 2;
      const endX = to.left;
      const endY = to.top + to.height / 2;
      const midX = startX + (endX - startX) / 2;
      connectors.push({
        id: `${match.id}>${match.nextMatchId}`,
        fromId: match.id,
        toId: match.nextMatchId,
        d: `M ${startX} ${startY} H ${midX} V ${endY} H ${endX}`,
      });
    }
  }

  const hasActiveSelection = active !== null;
  const nextMatch =
    activeMatch?.nextMatchId ? (byId.get(activeMatch.nextMatchId) ?? null) : null;
  const activeDate = parseDate(activeMatch?.scheduledAt);
  const profileLinks = activeMatch && teamSize === 1
    ? [
        ...new Set(
          [activeMatch.entrantA.label, activeMatch.entrantB.label].filter(
            (label) => !PLACEHOLDER_LABEL.test(label) && !participants?.some(p=>p.eventOnly && playerKey(p.name,game)===playerKey(label,game))
          )
        ),
      ]
    : [];

  return (
    <div style={style} className="text-[var(--bt-text)]">
      {/* Keep the draw stationary as the hint, match data and actions swap.
          Long notes scroll inside the panel instead of moving the hovered row. */}
      <div
        ref={detailsRef}
        role="region"
        aria-label="Match details"
        aria-live="polite"
        className={`mb-4 grid h-32 items-center overflow-y-auto py-2 sm:h-24 lg:h-[4.5rem] ${corner(square, "rounded-xl")} border border-[color:var(--bt-border)] bg-[var(--bt-panel)] ${
          compact ? "px-3" : "px-4"
        } ${!compact ? "sticky top-20 z-20 shadow-lg shadow-black/25" : ""}`}
      >
        {activeMatch && active ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:gap-x-3 [overflow-wrap:anywhere]">
            <div className="flex items-center gap-2 max-sm:-order-1">
              <span className="font-mono text-xs font-semibold text-[var(--bt-muted)] tabular-nums">
                {activeMatch.id}
              </span>
              {activeMatch.status === "live" && <LiveIndicator />}
              {activeMatch.playAll ? <span className="text-xs">All {activeMatch.bestOf}</span> :
                <BestOfPill bestOf={activeMatch.bestOf} square={square} />}
            </div>
            <p className="flex flex-wrap items-center font-semibold text-[var(--bt-text)] max-sm:basis-full">
              <span className="inline-flex items-center gap-1.5">
                {activeMatch.entrantA.country && (
                  <CountryFlag
                    code={activeMatch.entrantA.country}
                    size="xs"
                    title={
                      getCountryName(activeMatch.entrantA.country) ??
                      activeMatch.entrantA.country
                    }
                  />
                )}
                {activeMatch.entrantA.label}
              </span>
              <span className="mx-2 font-mono tabular-nums text-[var(--bt-accent-text)]">
                {formatScore(activeMatch.entrantA, activeMatch.status === "live")}
              </span>
              <span className="text-[var(--bt-meta)]">vs</span>
              <span className="mx-2 font-mono tabular-nums text-[var(--bt-accent-text)]">
                {formatScore(activeMatch.entrantB, activeMatch.status === "live")}
              </span>
              <span className="inline-flex items-center gap-1.5">
                {activeMatch.entrantB.country && (
                  <CountryFlag
                    code={activeMatch.entrantB.country}
                    size="xs"
                    title={
                      getCountryName(activeMatch.entrantB.country) ??
                      activeMatch.entrantB.country
                    }
                  />
                )}
                {activeMatch.entrantB.label}
              </span>
            </p>
            {activeDate && (
              <p className="flex items-center gap-1.5 font-mono text-xs text-[var(--bt-muted)] tabular-nums max-sm:basis-full">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <time dateTime={activeMatch.scheduledAt}>
                  {utcSchedule(activeDate)} UTC
                  {mounted && ` · ${LOCAL_SCHEDULE.format(activeDate)}`}
                </time>
              </p>
            )}
            {recordingLink(activeMatch.streamUrl) && (
              <a
                href={activeMatch.streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--bt-live-text)] hover:underline"
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                {activeMatch.status === "completed" ? "Watch recording" : "Watch stream"}
              </a>
            )}
            {!!activeMatch.games?.length && tournamentSlug && <a className="text-sm font-semibold text-[var(--bt-accent-text)] hover:underline"
              target={compact ? "_blank" : undefined} rel={compact ? "noreferrer" : undefined}
              href={(compact ? KOE_ORIGIN : "") + "/tournaments/" + tournamentSlug + "#results/" + activeMatch.id}>View game log →</a>}
            {nextMatch && (
              <p className="font-mono text-xs text-[var(--bt-muted)] tabular-nums max-sm:-order-1">
                Winner advances to{" "}
                <span className="text-[var(--bt-text)]">{nextMatch.id}</span>
              </p>
            )}
            {teamSize > 1 && tournamentSlug && (
              <a className="text-sm font-medium hover:underline" href={(compact ? KOE_ORIGIN : "") + "/tournaments/" + tournamentSlug + "#participants"}
                target={compact ? "_blank" : undefined} rel={compact ? "noopener noreferrer" : undefined}>View team lineups</a>
            )}
            {profileLinks.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs sm:gap-x-3">
                <span className="font-mono text-[var(--bt-meta)] max-sm:sr-only">
                  Profiles
                </span>
                {profileLinks.map((label) => {
                  const participant = participants?.find(p => playerKey(p.name, game) === playerKey(label, game));
                  const path = profilePath(label, game, participant?.profileUrl);
                  const href = compact ? KOE_ORIGIN + path : path;
                  const linkClass =
                    "inline-flex items-center gap-0.5 font-medium text-[var(--bt-muted)] hover:text-[var(--bt-accent-text)] hover:underline sm:gap-1";
                  return compact ? (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={linkClass}
                    >
                      {label}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span className="sr-only">
                        OpenBracket profile (opens in new tab)
                      </span>
                    </a>
                  ) : (
                    <a key={label} href={href} className={linkClass}>
                      {label}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span className="sr-only">OpenBracket profile</span>
                    </a>
                  );
                })}
              </p>
            )}
            {compact && tournamentSlug && (
              <a
                href={`/tournaments/${tournamentSlug}#bracket`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[var(--bt-muted)] hover:text-[var(--bt-text)]"
              >
                <span className="sm:hidden">Details</span>
                <span className="hidden sm:inline">Full details</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            {activeMatch.note && (
              <p className="basis-full text-xs text-[var(--bt-muted)]">
                {activeMatch.note}
              </p>
            )}
            {selected && (
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Clear selection"
                className={`ml-auto inline-flex items-center gap-1 ${corner(square, "rounded-md")} border border-[color:var(--bt-border)] px-2 py-1 text-xs text-[var(--bt-muted)] hover:bg-[var(--bt-hover)] hover:text-[var(--bt-text)]}`}
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span className="max-sm:sr-only">Clear</span>
              </button>
            )}
          </div>
        ) : (
          <p className={`text-[var(--bt-muted)] ${compact ? "text-xs" : "text-sm"}`}>
            Hover or select a player to trace their path through the bracket.
          </p>
        )}
      </div>

      <div className="hidden overflow-x-auto pb-2 md:block">
        <div
          ref={canvasRef}
          className={`relative flex min-w-max items-stretch pr-1 ${
            compact ? "gap-12" : "gap-16"
          }`}
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          >
            {connectors.map((connector) => {
              const lit =
                hasActiveSelection &&
                path.matches.has(connector.fromId) &&
                path.matches.has(connector.toId);
              if (lit) {
                return (
                  <g key={connector.id}>
                    <path
                      d={connector.d}
                      fill="none"
                      stroke="var(--bt-accent)"
                      strokeOpacity={0.18}
                      strokeWidth={7}
                    />
                    <path
                      d={connector.d}
                      fill="none"
                      stroke="var(--bt-accent)"
                      strokeWidth={2.25}
                    />
                  </g>
                );
              }
              return (
                <path
                  key={connector.id}
                  d={connector.d}
                  fill="none"
                  stroke="var(--bt-connector)"
                  strokeWidth={1.5}
                  strokeOpacity={hasActiveSelection ? 0.35 : 1}
                  className="transition-[stroke-opacity] duration-150"
                />
              );
            })}
          </svg>
          {columns.map((round) => {
            const liveCount = round.matches.filter(
              (match) => match.status === "live"
            ).length;
            return (
              <section
                key={round.id}
                aria-label={round.title}
                className={`flex shrink-0 flex-col ${
                  compact ? "w-[228px]" : "w-[272px]"
                }`}
              >
                <RoundHeading
                  round={round}
                  compact={compact}
                  square={square}
                  liveCount={liveCount}
                />
                <div className="flex flex-1 flex-col justify-around">
                  {round.matches.map((match) => (
                    <div key={match.id} className="py-1">
                      <MatchCard
                        match={match}
                        path={path}
                        hasActiveSelection={hasActiveSelection}
                        selected={selected}
                        compact={compact}
                        connectable
                        square={square}
                        onHover={setHovered}
                        onSelect={toggleSelection}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <div className="md:hidden">
        <div className="mb-3 flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Bracket rounds"
            onKeyDown={onTabKeyDown}
            className={`flex min-w-0 flex-1 gap-1 overflow-x-auto ${corner(square, "rounded-lg")} border border-[color:var(--bt-border)] bg-[var(--bt-panel)] p-1`}
          >
            {columns.map((round, index) => {
              const isActive = index === safeRound;
              const liveCount = round.matches.filter(
                (match) => match.status === "live"
              ).length;
              return (
                <button
                  key={round.id}
                  ref={(node) => {
                    if (node) tabRefs.current.set(index, node);
                    else tabRefs.current.delete(index);
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-round-tab-${index}`}
                  aria-selected={isActive}
                  aria-controls={
                    isActive ? `${baseId}-round-panel-${index}` : undefined
                  }
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveRound(index)}
                  className={`shrink-0 ${corner(square, "rounded-md")} px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-[var(--bt-accent)] text-[#0b0e13]"
                      : "text-[var(--bt-muted)] hover:bg-[var(--bt-hover)]"
                  }`}
                >
                  {round.title}
                  {liveCount > 0 && (
                    <span
                      aria-label={`${liveCount} live`}
                      className={`ml-1.5 inline-block h-1.5 w-1.5 ${corner(square, "rounded-full")} bg-[var(--bt-live)] align-middle`}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setFullScroll((value) => !value)}
            aria-pressed={fullScroll}
            className={`inline-flex shrink-0 items-center gap-1.5 ${corner(square, "rounded-lg")} border border-[color:var(--bt-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--bt-muted)] hover:bg-[var(--bt-hover)] hover:text-[var(--bt-text)]}`}
          >
            {fullScroll ? (
              <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {fullScroll ? "Round view" : "Full scroll view"}
          </button>
        </div>

        {fullScroll ? (
          <div className="flex flex-col gap-5">
            {columns.map((round, index) => (
              <section
                key={round.id}
                role="region"
                aria-labelledby={`${baseId}-round-heading-${index}`}
              >
                <RoundHeading
                  round={round}
                  compact={compact}
                  square={square}
                  liveCount={round.matches.filter(
                    (match) => match.status === "live"
                  ).length}
                />
                <div className="flex flex-col gap-2">
                  {round.matches.map((match) => (
                    <MatchCard
                      key={match.id}
                      match={match}
                      path={path}
                      hasActiveSelection={hasActiveSelection}
                      selected={selected}
                      compact={compact}
                      connectable={false}
                      square={square}
                      onHover={setHovered}
                      onSelect={toggleSelection}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div
            role="tabpanel"
            id={`${baseId}-round-panel-${safeRound}`}
            aria-labelledby={`${baseId}-round-tab-${safeRound}`}
          >
            <RoundHeading
              round={activeColumn}
              compact={compact}
              square={square}
              liveCount={activeColumn.matches.filter(
                (match) => match.status === "live"
              ).length}
            />
            <div className="flex flex-col gap-2">
              {activeColumn.matches.map((match) => (
                <MatchCard
                  key={match.id}
                  match={match}
                  path={path}
                  hasActiveSelection={hasActiveSelection}
                  selected={selected}
                  compact={compact}
                  connectable={false}
                  square={square}
                  onHover={setHovered}
                  onSelect={toggleSelection}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
