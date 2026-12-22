import { round2 } from "./money";

/** Prices can be rounded to these steps. 0.01 = no rounding. */
export const ROUND_STEPS = [0.01, 0.5, 1, 5, 10, 50, 100] as const;

/**
 * The new price after "change all prices by X %".
 * A price that was more than 0 never becomes 0 (it stays at least one step), so nothing is free by mistake.
 * Rounding never turns the change around: lowering never makes a price higher, raising never makes it lower.
 */
export function changedPrice(old: number, percent: number, step: number) {
  if (old <= 0) return old;
  // Work in cents, so 0.1 + 0.2 style errors cannot move a price to the next step.
  const cents = Math.round(step * 100);
  const raw = round2(old * (1 + percent / 100)) * 100;
  const steps = Math.floor(raw / cents + 0.5 + 1e-9);
  const rounded = round2((Math.max(1, steps) * cents) / 100);
  return percent < 0 ? Math.min(old, rounded) : Math.max(old, rounded);
}
