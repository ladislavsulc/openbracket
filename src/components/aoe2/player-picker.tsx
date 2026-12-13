"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import type { Competitor } from "@/lib/aoe2/catalog";
import { playerSearch } from "@/lib/aoe2/client";
import { searchText } from "@/lib/aoe2/calendar";
import { useInteractive } from "./directory";
import { PlayerFace } from "./elements";

export function PlayerPicker({
  players,
  label,
  onSelect,
  exclude,
  placeholder = "Search player or alias",
  clearAfterSelect = false,
}: {
  players: readonly Competitor[];
  label: string;
  onSelect: (player: Competitor) => void;
  exclude?: ReadonlySet<number>;
  placeholder?: string;
  clearAfterSelect?: boolean;
}) {
  const interactive = useInteractive();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  // An empty search offers suggestions, but pressing Enter must not add
  // a player until the user types a search or navigates the list.
  const [active, setActive] = useState(-1);
  const listId = useId();
  const field = useRef<HTMLInputElement>(null);
  function search(value: string) {
    setQuery(value);
    setActive(searchText(value) ? 0 : -1);
    setOpen(true);
  }
  const results = useMemo(() => {
    const term = searchText(query);
    const start: Competitor[] = [],
      any: Competitor[] = [];
    for (const p of players) {
      if (exclude?.has(p.id)) continue;
      const name = searchText(p.name);
      if (term && name === term) start.unshift(p);
      else if (name.startsWith(term)) start.push(p);
      else if (playerSearch(p).includes(term)) any.push(p);
      if (!term && start.length >= 8) break;
    }
    return [...start, ...any].slice(0, 8);
  }, [players, query, exclude]);
  function choose(p: Competitor) {
    onSelect(p);
    setQuery(clearAfterSelect ? "" : p.name);
    setActive(-1);
    setOpen(false);
  }
  function move(index: number) {
    if (!results.length) return;
    const pos = (index + results.length) % results.length;
    setActive(pos);
    document.getElementById(listId + "-" + pos)?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className="relative min-w-0">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-pewter"
          size={16}
          aria-hidden
        />
        <input
          ref={field}
          disabled={!interactive}
          role="combobox"
          aria-controls={listId}
          aria-expanded={open}
          aria-label={label}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? listId + "-" + active : undefined}
          autoComplete="off"
          maxLength={100}
          placeholder={placeholder}
          value={query}
          type="text"
          className="h-11 w-full min-w-0 rounded-md border border-[#354052] bg-surface px-9 text-base text-chalk placeholder:text-pewter sm:text-sm"
          onFocus={(e) => {
            setOpen(true);
            setActive(searchText(query) ? 0 : -1);
            if (e.currentTarget.value) e.currentTarget.select();
          }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onInput={(e) => search(e.currentTarget.value)}
          onChange={(e) => {
            if (e.nativeEvent.type === "change" && e.currentTarget.value !== query)
              search(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && open) {
              e.preventDefault();
              setOpen(false);
              e.stopPropagation();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const down = e.key === "ArrowDown";
              setOpen(true);
              if (!open || active < 0) move(down ? 0 : -1);
              else move(active + (down ? 1 : -1));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              // Replacement text can arrive without a keypress. Never commit
              // a highlighted player from a previous query.
              if (query !== e.currentTarget.value) search(e.currentTarget.value);
              else if (open && active >= 0 && results[active]) choose(results[active]);
            }
          }}
        />
        {query && (
          <button
            className="absolute inset-y-0 right-0 grid w-9 place-items-center text-pewter hover:text-white"
            type="button"
            aria-label={"Clear " + label}
            onClick={() => {
              setQuery("");
              field.current?.focus();
              setOpen(true);
              setActive(-1);
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      <div
        hidden={!open}
        className="absolute top-full right-0 left-0 z-30 mt-1 max-h-[min(320px,45dvh)] overflow-auto rounded-lg border border-line bg-elevated p-1 text-sm shadow-2xl"
      >
        <ul role="listbox" aria-label={label + " results"} id={listId}>
          {results.map((p, index) => (
            <li
              role="option"
              aria-selected={active === index}
              key={p.id}
              id={listId + "-" + index}
              className="flex items-center gap-2 rounded-md p-2 text-chalk hover:bg-line aria-selected:bg-line"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              <PlayerFace player={p} size={29} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {p.name}
                {p.team && <span className="block truncate text-xs text-pewter">{p.team}</span>}
              </span>
              {p.rank && <span className="font-mono text-xs text-amber">#{p.rank}</span>}
              {active === index && <Check size={14} className="text-amber" aria-hidden />}
            </li>
          ))}
        </ul>
        {!results.length && (
          <p className="p-3 text-pewter" role="status">
            No matching players.
          </p>
        )}
      </div>
    </div>
  );
}
