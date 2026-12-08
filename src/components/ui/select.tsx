"use client";

import { Check, ChevronDown } from "lucide-react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { twMerge } from "tailwind-merge";

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export type SelectSize = "md" | "sm";

export interface SelectProps<T extends string> {
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: SelectSize;
  triggerClassName?: string;
  disabled?: boolean;
}

const GAP = 6;
const VIEWPORT_PADDING = 8;
const MAX_MENU_HEIGHT = 280;
const TYPEAHEAD_RESET_MS = 500;
const OPEN_KEYS = new Set(["Enter", " ", "ArrowDown", "ArrowUp"]);

const TRIGGER_CLASS: Record<SelectSize, string> = {
  md: "flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-elevated px-3.5 py-2 text-left text-sm text-chalk transition-colors hover:border-pewter/60 focus:border-amber focus:ring-2 focus:ring-amber/25 focus:outline-none",
  sm: "inline-flex items-center justify-between gap-1.5 rounded-md border border-line bg-ground px-2.5 py-1 text-left text-xs font-medium text-chalk transition-colors hover:border-pewter/60 focus:border-amber focus:ring-2 focus:ring-amber/25 focus:outline-none",
};
const CHEVRON_CLASS: Record<SelectSize, string> = {
  md: "size-4 text-pewter",
  sm: "size-3.5 text-pewter",
};
const OPTION_CLASS: Record<SelectSize, string> = {
  md: "px-2.5 py-1.5 text-sm",
  sm: "px-2 py-1 text-xs",
};
const MIN_MENU_WIDTH: Record<SelectSize, number> = { md: 160, sm: 112 };

const MENU_CLASS =
  "fixed z-[110] overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-2xl shadow-black/60 ring-1 ring-white/5";

const HIDDEN_MENU_STYLE: CSSProperties = { visibility: "hidden" };

export function Select<T extends string>({
  value,
  options,
  onChange,
  id,
  ariaLabel,
  ariaLabelledBy,
  size = "md",
  triggerClassName,
  disabled = false,
}: SelectProps<T>) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typeaheadRef = useRef({ buffer: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>(HIDDEN_MENU_STYLE);

  const optionId = (index: number) => `${listboxId}-${index}`;
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedLabel = selectedIndex >= 0 ? options[selectedIndex].label : value;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const minWidth = Math.max(rect.width, MIN_MENU_WIDTH[size]);
    const maxWidth = viewportWidth - VIEWPORT_PADDING * 2;
    const menuWidth = Math.min(menu.offsetWidth, maxWidth);
    const availableBelow = viewportHeight - rect.bottom - GAP - VIEWPORT_PADDING;
    const availableAbove = rect.top - GAP - VIEWPORT_PADDING;
    const openAbove = menu.scrollHeight > availableBelow && availableAbove > availableBelow;
    const left = Math.min(
      Math.max(rect.left, VIEWPORT_PADDING),
      Math.max(viewportWidth - menuWidth - VIEWPORT_PADDING, VIEWPORT_PADDING)
    );
    const available = openAbove ? availableAbove : availableBelow;
    setMenuStyle({
      left,
      minWidth,
      maxWidth,
      maxHeight: Math.min(MAX_MENU_HEIGHT, Math.max(available, 0)),
      ...(openAbove ? { bottom: viewportHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
      visibility: "visible",
    });
  }, [size]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useLayoutEffect(() => {
    if (!open || !options[activeIndex]) {
      return;
    }
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, menuStyle, options]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      const trigger = triggerRef.current;
      if (!(target instanceof Node) || !trigger) {
        return;
      }
      // The trigger's labels count as part of the control, so a click on a wrapping or
      // htmlFor label toggles the menu through its own synthesized click instead of
      // closing here and reopening immediately.
      const insideLabel = Array.from(trigger.labels ?? []).some((label) =>
        label.contains(target)
      );
      if (insideLabel || trigger.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) {
        return;
      }
      updatePosition();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open, updatePosition]);

  function openMenu() {
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setMenuStyle(HIDDEN_MENU_STYLE);
    setOpen(true);
  }

  function closeMenu() {
    setOpen(false);
  }

  function selectIndex(index: number) {
    const option = options[index];
    if (option && option.value !== value) {
      onChange(option.value);
    }
    closeMenu();
  }

  function handleTypeahead(char: string) {
    if (options.length === 0) {
      return;
    }
    const now = Date.now();
    const buffer =
      now - typeaheadRef.current.time < TYPEAHEAD_RESET_MS
        ? typeaheadRef.current.buffer + char
        : char;
    typeaheadRef.current = { buffer, time: now };
    const normalized = buffer.toLowerCase();
    for (let offset = 1; offset <= options.length; offset += 1) {
      const index = (activeIndex + offset) % options.length;
      if (options[index].label.toLowerCase().startsWith(normalized)) {
        setActiveIndex(index);
        return;
      }
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (!open) {
      if (OPEN_KEYS.has(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    const count = options.length;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((current) => (current + 1) % count);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((current) => (current - 1 + count) % count);
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(count - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        selectIndex(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
        break;
      case "Tab":
        closeMenu();
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          handleTypeahead(event.key);
        }
    }
  }

  const activeDescendant = open && options[activeIndex] ? optionId(activeIndex) : undefined;
  const listboxLabelledBy = ariaLabelledBy ?? (ariaLabel ? undefined : id);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeDescendant}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
        className={twMerge(TRIGGER_CLASS[size], triggerClassName)}
      >
        <span className="min-w-0 truncate">{selectedLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={twMerge(
            CHEVRON_CLASS[size],
            "shrink-0 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            aria-labelledby={listboxLabelledBy}
            onMouseDown={(event) => event.preventDefault()}
            style={menuStyle}
            className={MENU_CLASS}
          >
            {options.map((option, index) => {
              const selected = option.value === value;
              const active = index === activeIndex;
              return (
                <div
                  key={option.value}
                  id={optionId(index)}
                  role="option"
                  aria-selected={selected}
                  onPointerMove={(event) => {
                    if (event.pointerType === "mouse") {
                      setActiveIndex(index);
                    }
                  }}
                  onClick={() => selectIndex(index)}
                  className={twMerge(
                    "flex items-center justify-between gap-2 rounded-md transition-colors",
                    OPTION_CLASS[size],
                    !active && !selected && "text-pewter",
                    selected && "text-chalk",
                    active && "bg-elevated text-chalk"
                  )}
                >
                  <span className="truncate">{option.label}</span>
                  {selected && (
                    <Check aria-hidden="true" className="size-3.5 shrink-0 text-amber" />
                  )}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
