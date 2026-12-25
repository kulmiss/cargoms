"use client";
import type { InputHTMLAttributes } from "react";
import { formatDayKey } from "@/lib/dates";
import { useApp } from "./app-context";
import { Input } from "./ui";

/** A date box. Browsers only know the normal calendar, so with Ethiopian dates we write the Ethiopian day under it. */
export function DateBox(p: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value"> & { value: string }) {
  const { calendar } = useApp();
  const box = <Input type="date" {...p} />;
  if (calendar !== "ethiopian") return box;
  return (
    <span className="block">
      {box}
      {p.value && (
        <span className="mt-1 block text-xs text-slate-500" data-testid="ethiopian-day">
          {formatDayKey(p.value, calendar)}
        </span>
      )}
    </span>
  );
}
