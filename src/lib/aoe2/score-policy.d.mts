import type { SeriesRow } from "./series";

export function distinctStage(stage: string | null): string | null;
export type ScoreSlot = [a: number, b: number, completed: number];
export function slotsFor(rows: readonly SeriesRow[]): ScoreSlot[];
export function lostMeetings(before: readonly ScoreSlot[], after: readonly ScoreSlot[]): string[];
