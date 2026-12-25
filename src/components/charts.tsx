"use client";
import { useState } from "react";
import { useApp } from "./app-context";

// A simple, light bar chart (no big chart package needed).
export function BarChart({
  labels,
  values,
  format = (v) => String(v),
  height = 160,
  color = "var(--brand)",
}: {
  labels: string[];
  values: number[];
  format?: (v: number) => string;
  height?: number;
  color?: string;
}) {
  const { dayText } = useApp();
  // "2026-12-24" -> "24 Dec" (the year is clear), or the Ethiopian date.
  const short = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? dayText(s).replace(/ \d{4}$/, "") : s);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const w = 100 / values.length;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 100 ${height / 3}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
        role="img"
        aria-label="Bar chart"
      >
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <line
            key={g}
            x1="0"
            x2="100"
            y1={(height / 3) * (1 - g)}
            y2={(height / 3) * (1 - g)}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="0.15"
          />
        ))}
        {values.map((v, i) => {
          const h = (v / max) * (height / 3 - 1);
          return (
            <rect
              key={i}
              x={i * w + w * 0.15}
              width={w * 0.7}
              y={height / 3 - h}
              height={Math.max(h, 0.2)}
              rx="0.6"
              fill={color}
              opacity={hover === null || hover === i ? 1 : 0.45}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-slate-500">
        {labels.length <= 8
          ? labels.map((l, i) => (
              <span key={i} className="flex-1 text-center">
                {short(l)}
              </span>
            ))
          : [0, Math.floor(labels.length / 2), labels.length - 1].map((i) => <span key={i}>{short(labels[i])}</span>)}
      </div>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -top-2 rounded bg-slate-900 px-2 py-1 text-xs text-white shadow"
          style={{ left: `${Math.min(80, hover * w)}%` }}
        >
          {dayText(labels[hover])}: <b>{format(values[hover])}</b>
        </div>
      )}
    </div>
  );
}
