"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth";
import { formatDate, type Calendar } from "@/lib/dates";

export type AppData = {
  user: CurrentUser;
  features: Record<string, boolean>;
  branding: { name: string; slogan: string; logoUrl: string; loginImageUrl: string; brandColor: string };
  calendar: Calendar;
  idleLogoutMinutes: number;
  demo: boolean;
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
  return { ...v, can, on, date };
}
