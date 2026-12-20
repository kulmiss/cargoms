// Customer loyalty rewards. Plain rules with no database, so the browser and the server use the same ones.
//
// How it works:
// - Each customer has a count of the shipments they SENT (cancelled ones are taken away). It never starts again.
// - Every Xth shipment (10th, 20th, 30th...) gets a discount. The level of the customer decides the %.
// - If a worker sets the discount to 0, the reward is kept: the next shipment gets it.
// - Rewards earned = floor(count / X). A new shipment gets a discount when the rewards earned are more than the rewards used.

import { round2 } from "./money";

/** Badge colors the owner can pick. Fixed names, so the page never shows an unknown color. All are dark enough for white letters. */
export const LOYALTY_COLORS = {
  bronze: { label: "Bronze", hex: "#b45309" },
  silver: { label: "Silver", hex: "#64748b" },
  gold: { label: "Gold", hex: "#a16207" },
  green: { label: "Green", hex: "#15803d" },
  blue: { label: "Blue", hex: "#2563eb" },
  purple: { label: "Purple", hex: "#7c3aed" },
  pink: { label: "Pink", hex: "#be185d" },
  red: { label: "Red", hex: "#dc2626" },
  black: { label: "Black", hex: "#1e293b" },
} as const;
export type LoyaltyColor = keyof typeof LOYALTY_COLORS;
export const LOYALTY_COLOR_KEYS = Object.keys(LOYALTY_COLORS) as LoyaltyColor[];

export const LOYALTY_LIMITS = {
  maxPercent: 50,
  maxLevels: 10,
  minEvery: 2,
  maxEvery: 1000,
  maxFrom: 1_000_000,
} as const;

export type LoyaltyLevel = { name: string; from: number; percent: number; color: LoyaltyColor };
export type LoyaltySettings = { on: boolean; every: number; levels: LoyaltyLevel[] };

export const DEFAULT_LOYALTY: LoyaltySettings = {
  on: false,
  every: 10,
  levels: [
    { name: "Bronze", from: 1, percent: 10, color: "bronze" },
    { name: "Silver", from: 50, percent: 15, color: "silver" },
    { name: "Gold", from: 100, percent: 20, color: "gold" },
  ],
};

/** The level for a shipment number (the highest level that starts at or below it). null = below the first level. */
export function levelFor(levels: LoyaltyLevel[], count: number): LoyaltyLevel | null {
  let best: LoyaltyLevel | null = null;
  for (const l of levels) if (l.from <= count && (!best || l.from > best.from)) best = l;
  return best;
}

/** Rewards earned with this many shipments. */
export const rewardsEarned = (count: number, every: number) =>
  every >= 1 ? Math.floor(Math.max(0, count) / every) : 0;

/**
 * What the NEXT shipment of a customer gets.
 * count/used = the customer's numbers now (before the new shipment).
 */
export function nextReward(s: LoyaltySettings, count: number, used: number) {
  const no = count + 1; // the number of the new shipment
  const level = levelFor(s.levels, no);
  const ready = s.on && rewardsEarned(no, s.every) > used;
  const percent = ready && level ? level.percent : 0;
  return { no, level, ready: ready && percent > 0, percent };
}

/**
 * The next shipment number that gets a reward, and its %. null = no reward can come (loyalty off or no levels).
 * Example: count 8, every 10, nothing used -> { no: 10, percent: 10 }: after the next shipment (9th), 1 more gets it.
 */
export function nextRewardAt(s: LoyaltySettings, count: number, used: number): { no: number; percent: number } | null {
  if (!s.on || !s.levels.length || s.every < 1) return null;
  const first = Math.min(...s.levels.map((l) => l.from));
  // The first number with more rewards earned than used, that is also in a level.
  const no = Math.max(count + 1, (used + 1) * s.every, first);
  const level = levelFor(s.levels, no);
  if (!level || level.percent <= 0) return null;
  return { no, percent: level.percent };
}

/** The discount money for a price (2 decimals). */
export const loyaltyDiscount = (subtotal: number, percent: number) =>
  percent > 0 && subtotal > 0 ? round2((subtotal * percent) / 100) : 0;

/** Check the owner's settings. Returns a short easy message, or null when OK. */
export function loyaltyProblem(s: LoyaltySettings): string | null {
  const L = LOYALTY_LIMITS;
  if (!Number.isInteger(s.every) || s.every < L.minEvery || s.every > L.maxEvery)
    return `"Every how many shipments" must be a whole number from ${L.minEvery} to ${L.maxEvery}.`;
  if (s.levels.length > L.maxLevels) return `You can have ${L.maxLevels} levels, not more.`;
  if (s.on && s.levels.length === 0) return "Please add at least one level, or turn loyalty off.";
  const names = new Set<string>();
  const froms = new Set<number>();
  for (const l of s.levels) {
    const n = l.name.trim();
    if (n.length < 1 || n.length > 20) return "Each level needs a name (20 letters max).";
    if (names.has(n.toLowerCase())) return `Two levels have the same name: "${n}".`;
    names.add(n.toLowerCase());
    if (!Number.isInteger(l.from) || l.from < 1 || l.from > L.maxFrom)
      return `Level "${n}": "From shipment" must be a whole number, 1 or more.`;
    if (froms.has(l.from)) return `Two levels start at the same shipment (${l.from}).`;
    froms.add(l.from);
    if (!Number.isInteger(l.percent) || l.percent < 1 || l.percent > L.maxPercent)
      return `Level "${n}": the discount must be a whole number from 1% to ${L.maxPercent}%.`;
    if (!(l.color in LOYALTY_COLORS)) return `Level "${n}": please pick a badge color.`;
  }
  return null;
}

/** Levels sorted from the first to the last. */
export const sortLevels = (levels: LoyaltyLevel[]) => [...levels].sort((a, b) => a.from - b.from);

/** 1st, 2nd, 3rd, 4th, 11th, 21st... */
export function ordinal(n: number) {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
