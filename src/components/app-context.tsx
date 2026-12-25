"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth";
import { daysAgo, formatDate, formatDayKey, formatWhen, type Calendar } from "@/lib/dates";

export type AppData = {
  user: CurrentUser;
  features: Record<string, boolean>;
  branding: { name: string; slogan: string; logoUrl: string; loginImageUrl: string; brandColor: string };
  calendar: Calendar;
  idleLogoutMinutes: number;
  demo: boolean;
  /** The holiday decoration that is on now. null = none. The drawing comes ready from the server. */
  decoration: { greeting: ReactNode; bar: ReactNode } | null;
};

const Ctx = createContext<AppData | null>(null);

export function AppProvider({ value, children }: { value: AppData; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside provider");
  const can = (p: string) => v.user.isSuperAdmin || v.user.permissions.includes(p);
  const on = (f: string) => !!v.features[f];
  const date = (d: Date | string | null | undefined, time = false, timeZone?: string) =>
    formatDate(d, { calendar: v.calendar, timeZone: timeZone ?? v.user.timeZone, time });
  /** For lists: "Today, 09:56", "Yesterday, 18:33", else the date. Never for prints or files: "today" gets old there. */
  const when = (d: Date | string | null | undefined, time = true) =>
    formatWhen(d, { calendar: v.calendar, timeZone: v.user.timeZone, time });
  const waited = (d: Date | string) => daysAgo(d, v.user.timeZone);
  /** "2026-12-24" -> "24 Dec 2026" (or the Ethiopian date). "2026-12" -> "Dec 2026". */
  const dayText = (key: string) => formatDayKey(key, v.calendar);
  return { ...v, can, on, date, when, waited, dayText };
}
