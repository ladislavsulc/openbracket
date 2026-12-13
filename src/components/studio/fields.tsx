"use client";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useLayoutEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import type { TournamentInput } from "@/lib/types";
import type { Problem, Update } from "@/lib/studio/draft";
import { clockValue, utcTime } from "@/lib/studio/schedule";

export type EditorProps = { data: TournamentInput; change: Update; problems: Problem[] };
export const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const date = (value: string) =>
  Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";
export const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const move = <T,>(items: T[], from: number, to: number) => {
  const copy = items.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
};
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="st-heading">
      <h2 tabIndex={-1} id="studio-step">
        {title}
      </h2>
      {children && <p>{children}</p>}
    </div>
  );
}

interface Base {
  label: string;
  hint?: ReactNode;
  error?: string;
  id?: string;
  className?: string;
}
function Label({ label, hint, error, id, children, className = "" }: Base & { children: ReactNode }) {
  return (
    <div className={"st-field " + className}>
      <label htmlFor={id}>{label}</label>
      {children}
      {(error || hint) && (
        <div id={id + "-hint"} className={error ? "st-error" : "st-hint"}>
          {error || hint}
        </div>
      )}
    </div>
  );
}

type TextProps = Base &
  Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id" | "className"> & {
    value?: string | number;
    onChange: (value: string) => void;
  };

export function Text({ label, value, hint, error, id, className, onChange, ...props }: TextProps) {
  const auto = useId();
  const key = id || auto;
  return (
    <Label {...{ label, hint, error, id: key, className }}>
      <input
        {...props}
        className="st-input"
        id={key}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint || error ? key + "-hint" : undefined}
        aria-invalid={error ? true : undefined}
      />
    </Label>
  );
}

export function NumberField({
  value,
  onChange,
  optional,
  ...props
}: Omit<TextProps, "value" | "onChange"> & {
  value?: number;
  onChange: (value: number) => void;
  optional?: boolean;
}) {
  const [raw, setRaw] = useState<string>();
  return (
    <Text
      type="number"
      inputMode={props.step === "0.01" ? "decimal" : "numeric"}
      min={0}
      {...props}
      value={raw ?? value}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={() => setRaw(undefined)}
      onChange={(v) => {
        setRaw(v);
        onChange(v === "" && optional ? NaN : Number(v));
      }}
    />
  );
}

export function Area({
  label,
  value,
  hint,
  error,
  id,
  onChange,
  max = 1000,
  rows = 4,
  placeholder,
  counter = false,
}: Base & {
  value?: string;
  max?: number;
  rows?: number;
  placeholder?: string;
  counter?: boolean;
  onChange: (v: string) => void;
}) {
  const auto = useId(),
    key = id || auto;
  return (
    <Label
      {...{ label, error, id: key }}
      hint={
        counter ? (
          <div className="flex items-start justify-between gap-3">
            <span>{hint}</span>
            <span className="shrink-0 tabular-nums">
              {value?.length ?? 0} / {max}
            </span>
          </div>
        ) : (
          hint
        )
      }
    >
      <textarea
        id={key}
        className="st-input"
        rows={rows}
        maxLength={max}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || counter || error ? key + "-hint" : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Label>
  );
}

export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
  error,
  id,
  className,
}: Base & {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  const auto = useId(),
    key = id || auto;
  return (
    <Label {...{ label, hint, error, id: key, className }}>
      <NativeSelect
        className="w-full"
        id={key}
        title={options.find(([id]) => id === value)?.[1]}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? key + "-hint" : undefined}
      >
        {options.map(([id, text]) => (
          <NativeSelectOption key={id} value={id}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Label>
  );
}

export function TimeField({
  label,
  value,
  onChange,
  local,
  id,
}: Base & {
  value?: string;
  local: boolean;
  onChange: (iso: string) => void;
}) {
  const [error, setError] = useState("");
  return (
    <Text
      type="datetime-local"
      label={label}
      id={id}
      value={clockValue(value, local)}
      error={error}
      onChange={(input) => {
        try {
          onChange(utcTime(input, local));
          setError("");
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    />
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (b: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="inline-flex min-h-9 items-center gap-2 text-sm text-chalk">
      <input
        className="size-4 shrink-0 accent-amber"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function Disclosure({
  label,
  children,
  open,
  id,
}: {
  label: ReactNode;
  children: ReactNode;
  open?: boolean;
  id?: string;
}) {
  return (
    <details className="st-disclosure" open={open || undefined} id={id}>
      <summary>
        <ChevronDown size={15} aria-hidden />
        {label}
      </summary>
      <div className="st-stack">{children}</div>
    </details>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const node = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      className={"st-dialog" + (wide ? " st-wide" : "")}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div>
        <div className="st-dialog-top">
          <h2 id={titleId} className="font-display text-xl font-bold">
            {title}
          </h2>
          <button className="st-icon" aria-label="Close dialog" onClick={onClose}>
            <X size={19} aria-hidden />
          </button>
        </div>
        <div className="st-dialog-body st-stack">{children}</div>
      </div>
    </dialog>
  );
}
