// Holiday decorations: a small drawing and a greeting for one event. Only the super admin can change it
// (Settings > Decorations). The drawings are in src/components/decoration.tsx.
import { dayKey } from "./dates";

export const DECORATIONS = [
  { key: "ramadan", name: "Ramadan", greeting: "Ramadan Mubarak" },
  { key: "eid_fitr", name: "Eid al-Fitr", greeting: "Eid Mubarak" },
  { key: "eid_adha", name: "Eid al-Adha", greeting: "Eid al-Adha Mubarak" },
  { key: "mawlid", name: "Mawlid", greeting: "Mawlid Mubarak" },
  { key: "new_year", name: "New Year (1 January)", greeting: "Happy New Year" },
  { key: "ethiopian_new_year", name: "Ethiopian New Year", greeting: "Happy Ethiopian New Year" },
] as const;

export type DecorationKey = (typeof DECORATIONS)[number]["key"];
export const DECORATION_KEYS = DECORATIONS.map((d) => d.key) as [DecorationKey, ...DecorationKey[]];

/** until = the last day it shows, like "2027-01-03". Empty = until someone turns it off. */
export type DecorationSetting = { on: boolean; event: DecorationKey; until: string };
export const DEFAULT_DECORATION: DecorationSetting = { on: false, event: "ramadan", until: "" };

/** One day for the whole company. Ethiopia, Somalia and Kenya have the same time. */
export const decorationToday = (now = new Date()) => dayKey(now, "Africa/Addis_Ababa");

/** A real day, like 2027-01-03 (not 2027-02-31). */
export function isDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(day);
}

/** The event to show now. null = nothing: it is off, or its last day is over. */
export function decorationNow(s: DecorationSetting, now = new Date()) {
  if (!s.on || (s.until && decorationToday(now) > s.until)) return null;
  return DECORATIONS.find((d) => d.key === s.event) ?? null;
}
