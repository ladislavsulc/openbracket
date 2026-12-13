export const shardCount: number;
export function lookupKeys(handle: string): string[];
export function lookupSlots(id: number, handle: string): number[];
export function lookupQuery(value: string): { id: number | null; needle: string; slots: number[] };
