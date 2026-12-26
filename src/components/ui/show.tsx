"use client";
// Small things that show something: badges, numbers, empty lists, notes.
import type { ReactNode } from "react";
import clsx from "clsx";
import { Loader2, CheckCircle2, AlertTriangle, Info, RefreshCw } from "lucide-react";
import { useLoadProblem } from "@/components/load-problem";
import { Button } from "@/components/ui/buttons";

// ---------- Display ----------
const BADGE = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700",
  blue: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-900/50 dark:text-blue-200 dark:ring-blue-800/60",
  green:
    "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-800/60",
  red: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/40 dark:text-red-200 dark:ring-red-800/60",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-900/40 dark:text-amber-200 dark:ring-amber-800/60",
  purple:
    "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-900/40 dark:text-violet-200 dark:ring-violet-800/60",
  cyan: "bg-cyan-50 text-cyan-800 ring-cyan-200 dark:bg-cyan-900/40 dark:text-cyan-200 dark:ring-cyan-800/60",
  pink: "bg-pink-50 text-pink-800 ring-pink-200 dark:bg-pink-900/40 dark:text-pink-200 dark:ring-pink-800/60",
};

export type BadgeColor = keyof typeof BADGE;

/** A small label. dot = a small colored dot in front (used for status). */
export function Badge({
  color = "gray",
  children,
  className,
  dot,
}: {
  color?: BadgeColor;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        BADGE[color],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("h-5 w-5 animate-spin text-slate-400", className)} />;
}

export function Empty({
  title,
  text,
  icon,
  action,
}: {
  title: string;
  text?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 text-slate-400">{icon}</div>}
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Gray bars while a list loads. If it cannot load (no internet, server problem), it says so and gives "Try again". */
export function Skeleton({ rows = 5 }: { rows?: number }) {
  const problem = useLoadProblem();
  if (problem) return <LoadProblem text={problem.text} retry={problem.retry} />;
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ))}
    </div>
  );
}

/** Around rows that can be the old ones while the new ones load: they go pale, and "Loading..." shows. */
export function OldRows({ on, className, children }: { on: boolean; className?: string; children: ReactNode }) {
  return (
    <div className="relative" aria-busy={on || undefined}>
      {/* Always here, so that a screen reader says it when the text comes. */}
      <div role="status" className="pointer-events-none absolute inset-x-0 top-14 z-10 flex justify-center">
        {on && (
          <span className="card animate-late flex items-center gap-2 px-3 py-2 text-sm shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </span>
        )}
      </div>
      <div className={clsx(className, on && "animate-old")}>{children}</div>
    </div>
  );
}

export function LoadProblem({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-amber-500" />
      <div>
        <div className="font-medium">This did not load</div>
        <p className="mt-1 text-sm text-slate-500">{text}</p>
      </div>
      <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * The top of a page. "sub" explains the page, and phones do not show it: there the room is for the list, and Help says
 * the same. subOnPhone = the text says something about THIS thing (a route, a branch), so phones show it too.
 */
export function PageHeader({
  title,
  sub,
  subOnPhone,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  subOnPhone?: boolean;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 max-sm:items-center">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className={clsx("mt-0.5 text-sm text-slate-500", !subOnPhone && "max-sm:hidden")}>{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Tone = "blue" | "green" | "purple" | "amber" | "red" | "gray";

export const TONE_TEXT: Record<Tone, string> = {
  blue: "text-blue-500",
  green: "text-emerald-500",
  purple: "text-violet-500",
  amber: "text-amber-500",
  red: "text-red-500",
  gray: "text-slate-400",
};

const TONE_BOX: Record<Tone, string> = {
  blue: "tint-blue",
  green: "tint-green",
  purple: "tint-purple",
  amber: "tint-amber",
  red: "tint-red",
  gray: "tint-gray",
};

/** A number card. tone = soft color (like Fleetbase). */
export function Stat({
  label,
  value,
  sub,
  icon,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className={clsx("rounded-xl border p-4", tone ? TONE_BOX[tone] : "card")}>
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
        {icon && <span className={tone ? TONE_TEXT[tone] : undefined}>{icon}</span>}
      </div>
      <div className="mt-1.5 text-2xl font-bold tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Alert({
  kind = "info",
  children,
  className,
}: {
  kind?: "info" | "warn" | "danger" | "ok";
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
        {
          info: "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200",
          warn: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
          danger: "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200",
          ok: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
        }[kind],
        className,
      )}
    >
      {kind === "ok" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      ) : kind === "info" ? (
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
