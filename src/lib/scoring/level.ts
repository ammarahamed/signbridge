import { useSyncExternalStore } from 'react';

/** How close a sign must be to pass. Everyone starts on easy and can turn it up. */
export type Level = 'easy' | 'exact';
/** The share of the way there, 0..1, that passes. The number on screen uses the same scale. */
export const PASS: Record<Level, number> = { easy: 0.65, exact: 0.85 };
export const HOLD_MS: Record<Level, number> = { easy: 350, exact: 600 };

/** Turns a measurement into 0..1 through [measured, closeness] points, in order of `measured`. */
export function scale(v: number, points: [number, number][]): number {
  if (v <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, x] = points[i - 1], [b, y] = points[i];
    if (v <= b) return x + ((v - a) / (b - a)) * (y - x);
  }
  return points[points.length - 1][1];
}

const KEY = 'sb-level';
const heard = new Set<() => void>();
let now: Level | null = null;
function read(): Level {
  if (!now) { try { now = localStorage.getItem(KEY) === 'exact' ? 'exact' : 'easy'; } catch { now = 'easy'; } }
  return now;
}
export function setLevel(level: Level) {
  now = level;
  try { localStorage.setItem(KEY, level); } catch {} // private windows: keep it for this visit
  heard.forEach(f => f());
}
export const useLevel = () => useSyncExternalStore(f => { heard.add(f); return () => { heard.delete(f); }; }, read, (): Level => 'easy');
