import type { TournamentInput } from "@/lib/types";

export type Field = keyof TournamentInput;
export type Patch = { [K in Field]?: TournamentInput[K] | null };

// Zod and database records may serialize the same fields in different orders.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((value, i) => same(value, b[i]));
  }
  if (Array.isArray(b)) return false;
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  return (
    Object.keys(left).every((key) => same(left[key], right[key])) &&
    Object.keys(right).every((key) => key in left || right[key] === undefined)
  );
}

export function changedFields(base: TournamentInput, patch: Patch): Field[] {
  return (Object.keys(patch) as Field[]).filter(
    (key) => key !== "slug" && !same(base[key], patch[key] ?? undefined),
  );
}

export function applyChanges(base: TournamentInput, changes: Patch): TournamentInput {
  return {
    ...base,
    ...Object.fromEntries(Object.entries(changes).map(([field, value]) => [field, value ?? undefined])),
  };
}

export function diff(base: TournamentInput, current: TournamentInput): Patch {
  const keys = new Set([...Object.keys(base), ...Object.keys(current)] as Field[]);
  return Object.fromEntries(
    [...keys]
      .filter((k) => k !== "slug" && k !== "verifiedOrganizer" && !same(base[k], current[k]))
      .map((k) => [k, current[k] ?? null]),
  );
}

// Concurrent changes to the same array require an explicit choice. Combining
// two independently edited score trees or seed lists by position is unsafe.
export function rebase(base: TournamentInput, mine: TournamentInput, latest: TournamentInput) {
  const edited = diff(base, mine);
  const fields = Object.keys(edited) as Field[];
  const conflicts = fields.filter((key) => !same(latest[key], base[key]) && !same(latest[key], mine[key]));
  return {
    conflicts,
    merged: { ...latest, ...Object.fromEntries(fields.map((key) => [key, mine[key]])) } as TournamentInput,
  };
}
