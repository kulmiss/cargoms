"use client";
import {
  forwardRef,
  useEffect,
  useState,
  createContext,
  useContext,
  useCallback,
  useId,
  useRef,
  type ReactNode,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Search,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { keepTabInside, useEsc, useFocusInside, useTyped, useStillPage } from "./layers";
import { useLoadProblem } from "./load-problem";

export { clsx };

// ---------- Button ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};
const buttonLook = (variant: BtnProps["variant"] = "primary", size: BtnProps["size"] = "md", className?: string) =>
  clsx(
    "inline-flex select-none items-center justify-center gap-2 rounded-lg font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
    size === "sm" && "min-h-8 px-3 py-1 text-xs",
    size === "md" && "min-h-10 px-4 py-1.5 text-sm",
    size === "lg" && "min-h-12 px-5 py-1.5 text-base",
    variant === "primary" && "bg-brand text-white shadow-sm hover:bg-brand-600",
    variant === "secondary" &&
      "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800",
    variant === "ghost" && "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
    variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
    variant === "success" && "bg-emerald-700 text-white hover:bg-emerald-800",
    className,
  );

/**
 * A link that looks like a button. A button inside a link needs the Tab key two times, and a screen reader reads it
 * two times. file = a print page or a download (not a page of the app).
 */
export function LinkButton({
  href,
  file,
  variant,
  size,
  icon,
  className,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> &
  Pick<BtnProps, "variant" | "size" | "icon"> & { href: string; file?: boolean; prefetch?: boolean }) {
  const all = { ...rest, href, className: buttonLook(variant, size, className) };
  const inside = (
    <>
      {icon}
      {children}
    </>
  );
  return file ? <a {...all}>{inside}</a> : <Link {...all}>{inside}</Link>;
}

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, onClick, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled}
      // While it works, the button does nothing. It is not "disabled": the browser would take the cursor away from it,
      // and after an error the Tab key would start again at the top of the page.
      aria-disabled={loading || undefined}
      data-variant={variant}
      onClick={(e) => (loading ? e.preventDefault() : onClick?.(e))}
      className={buttonLook(variant, size, className)}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

// ---------- Form fields ----------
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...p },
  ref,
) {
  return <input ref={ref} className={clsx("input", className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...p },
  ref,
) {
  return (
    <select ref={ref} className={clsx("input pr-8", className)} {...p}>
      {children}
    </select>
  );
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...p },
  ref,
) {
  return <textarea ref={ref} className={clsx("input h-auto min-h-20 py-2", className)} {...p} />;
});

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("block", className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-red-600">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50",
        checked ? "bg-brand" : "bg-slate-300 dark:bg-slate-700",
      )}
    >
      <span
        className={clsx(
          "inline-block h-5 w-5 rounded-full bg-white shadow transition",
          checked ? "translate-x-5" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={clsx("flex cursor-pointer items-start gap-2 text-sm", disabled && "opacity-50")}>
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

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

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  wrap,
}: {
  tabs: { key: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  wrap?: boolean; // many tabs: use more lines, so no tab is hidden at the side
}) {
  // On a phone not all tabs fit. Slide the bar so the open tab is always fully on the screen.
  const bar = useRef<HTMLDivElement>(null);
  // Some tabs are outside the screen: an arrow at that side says so. A tap on it slides the bar.
  const [hid, setHid] = useState({ left: false, right: false });
  const look = () => {
    const el = bar.current;
    if (!el) return;
    const left = el.scrollLeft > 8;
    const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 8;
    setHid((h) => (h.left === left && h.right === right ? h : { left, right }));
  };
  useEffect(() => {
    look();
    const seen = new ResizeObserver(look);
    if (bar.current) seen.observe(bar.current);
    return () => seen.disconnect();
  }, [tabs.length]);
  useEffect(() => {
    const el = bar.current;
    const on = el?.querySelector<HTMLElement>("[data-open]");
    if (!el || !on) return;
    const [left, right] = [on.offsetLeft - el.offsetLeft, on.offsetLeft - el.offsetLeft + on.offsetWidth];
    if (left < el.scrollLeft) el.scrollLeft = left - 24;
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth + 24;
  }, [value, tabs.length]);
  const arrow = (right: boolean) => (
    // Not for the keyboard and screen readers: the arrow keys already go to every tab.
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      data-testid={right ? "tabs-right" : "tabs-left"}
      onClick={() => bar.current?.scrollBy({ left: right ? 160 : -160, behavior: "smooth" })}
      className={clsx(
        "absolute inset-y-0 flex w-12 items-center from-slate-100 from-50% to-transparent text-slate-600 dark:from-slate-950 dark:text-slate-300",
        right ? "right-0 justify-end bg-linear-to-l" : "left-0 justify-start bg-linear-to-r",
      )}
    >
      {right ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
    </button>
  );
  return (
    <div className="relative mb-4">
      <div
        ref={bar}
        onScroll={look}
        role="tablist"
        // One Tab key press goes to the open tab. The arrow keys go to the tab next to it.
        onKeyDown={(e) => {
          const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const i = tabs.findIndex((t) => t.key === value);
          const next = (i + step + tabs.length) % tabs.length;
          onChange(tabs[next].key);
          bar.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
        }}
        className={clsx(
          "flex gap-1 border-b border-slate-200 dark:border-slate-800",
          wrap ? "flex-wrap" : "overflow-x-auto",
        )}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={value === t.key}
            tabIndex={value === t.key ? 0 : -1}
            data-open={value === t.key || undefined}
            onClick={() => onChange(t.key)}
            className={clsx(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition",
              value === t.key
                ? "border-brand text-brand"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {hid.left && arrow(false)}
      {hid.right && arrow(true)}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search...",
  className,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div data-search className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        className="input truncate pl-9"
        aria-label={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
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

// ---------- Responsive list: table on computer, cards on phone ----------
// The full "data table" (search, sort, filter, columns, pages) is in data-table.tsx and uses this list.
export type SortDir = "asc" | "desc";
export type SortState = { key: string; dir: SortDir } | null;
export type Column<T> = {
  key: string;
  label: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  mobile?: boolean | "title" | "sub";
  /** Click the column name to sort. A function gives the value to sort by (sorting on the screen). true = the server sorts. */
  sort?: true | ((row: T) => string | number | null | undefined);
  /** Text used by the search box (search on the screen). */
  text?: (row: T) => string | null | undefined;
  /** Hidden at first. The worker can show it with the "Columns" button. */
  hidden?: boolean;
  /** On a phone card: use the full width (long text, routes). Without it two columns stand side by side. */
  wide?: boolean;
  /** false = this column is always shown (it cannot be hidden). */
  canHide?: boolean;
};
/** One row on a phone: two short lines. The other things are shown when the person taps the row. */
export type ShortRow<T> = (row: T) => {
  /** Bold, on the right of the first line (money, a date). */
  right?: ReactNode;
  /** The second line. */
  line: ReactNode;
  /** Small and gray, on the right of the second line. */
  note?: ReactNode;
  /** Buttons under the two lines, for lists where a tap does not open anything. */
  below?: ReactNode;
  /** false = do not show the "sub" columns (they are in the lines already). */
  badges?: boolean;
};
export type Selection = { ids: Set<string>; onChange: (ids: Set<string>) => void };

/** A small word that does something ("change"). On a phone it looks like a small button, so a finger can hit it. */
export const SMALL_LINK =
  "tap ml-1 text-xs text-brand hover:underline max-sm:rounded-md max-sm:border max-sm:border-slate-300 max-sm:px-2.5 max-sm:py-1 max-sm:text-sm max-sm:font-medium dark:max-sm:border-slate-600";

/** The small lists under and above a table. */
export const SMALL_SELECT =
  "h-8 rounded-md border border-slate-200 bg-white px-1.5 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";

export function DataList<T extends { id: string }>({
  rows,
  columns,
  onRowClick,
  empty,
  selectedId,
  sort,
  onSort,
  selection,
  short,
  sortAbove,
}: {
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (r: T) => void;
  empty?: ReactNode;
  selectedId?: string | null;
  sort?: SortState;
  /** dir = this direction (null = no sort). Without dir: the next one (up, down, no sort). */
  onSort?: (key: string, dir?: SortDir | null) => void;
  selection?: Selection;
  short?: ShortRow<T>;
  /** On a phone, the sort and "pick all" are in the bar above the list (DataTable), so they take no line here. */
  sortAbove?: boolean;
}) {
  if (!rows.length) return <>{empty ?? <Empty title="Nothing here yet" />}</>;
  const title = columns.find((c) => c.mobile === "title") ?? columns[0];
  const sub = columns.filter((c) => c.mobile === "sub");
  const rest = columns.filter((c) => c !== title && !sub.includes(c) && c.mobile !== false);
  const allOn = !!selection && rows.every((r) => selection.ids.has(r.id));
  const flip = (id: string) => {
    if (!selection) return;
    const n = new Set(selection.ids);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    selection.onChange(n);
  };
  const flipAll = () => {
    if (!selection) return;
    const n = new Set(selection.ids);
    for (const r of rows)
      if (allOn) n.delete(r.id);
      else n.add(r.id);
    selection.onChange(n);
  };
  // The label around the box makes the place to tap bigger than the box itself.
  const box = (on: boolean, onClick: () => void, label: string) => (
    <label className="-m-2 inline-flex cursor-pointer p-2" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        aria-label={label}
        checked={on}
        onChange={onClick}
        className="h-5 w-5 cursor-pointer rounded accent-[var(--brand)] md:h-4 md:w-4"
      />
    </label>
  );
  // A row can be opened with the keyboard too: Tab goes to it, Enter opens it.
  const opens = (r: T) =>
    onRowClick
      ? {
          tabIndex: 0,
          onClick: () => onRowClick(r),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key !== "Enter" || e.target !== e.currentTarget) return;
            e.preventDefault();
            onRowClick(r);
          },
        }
      : {};
  // The room for the list decides, not the screen: next to the side menu a small laptop has no more room than a tablet.
  // Cards show everything. A table that is too wide hides its last columns, and the status is one of them.
  const few = columns.length + (selection ? 1 : 0) <= 6;
  const table = few ? "hidden @min-[640px]:block" : "hidden @min-[920px]:block";
  const cards = few ? "@min-[640px]:hidden" : "@min-[920px]:hidden";
  const sortable = onSort ? columns.filter((c) => c.sort && c.label) : [];
  const ring = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand";
  return (
    <div className="@container">
      <SideScroll outer={table}>
        <table className="w-full">
          <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900">
            <tr>
              {selection && <th className="th w-10">{box(allOn, flipAll, "Pick all rows on this page")}</th>}
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={clsx("th", c.className)}
                  aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {c.sort && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(c.key)}
                      className={clsx(
                        "inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-slate-900 dark:hover:text-white",
                        sort?.key === c.key && "text-slate-900 dark:text-white",
                      )}
                      title="Sort"
                    >
                      {c.label}
                      {sort?.key === c.key ? (
                        sort.dir === "asc" ? (
                          <ArrowUp className="h-3 w-3" />
                        ) : (
                          <ArrowDown className="h-3 w-3" />
                        )
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 opacity-50" />
                      )}
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr
                key={r.id}
                {...opens(r)}
                className={clsx(
                  "transition-colors",
                  ring,
                  onRowClick && "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50",
                  (selectedId === r.id || selection?.ids.has(r.id)) && "bg-brand-50 dark:bg-slate-800",
                )}
              >
                {selection && (
                  <td className="td w-10">{box(selection.ids.has(r.id), () => flip(r.id), "Pick this row")}</td>
                )}
                {columns.map((c) => (
                  <td key={c.key} className={clsx("td", c.className)}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </SideScroll>
      {(sortable.length > 0 || selection) && (
        <div
          data-search
          className={clsx(
            "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800",
            cards,
            sortAbove && "max-sm:hidden",
          )}
        >
          {selection && (
            <span className="flex items-center gap-3">
              {box(allOn, flipAll, "Pick all rows on this page")} <span aria-hidden>Pick all</span>
            </span>
          )}
          {sortable.length > 0 && (
            <span className="ml-auto flex items-center gap-1">
              <select
                aria-label="Sort by"
                value={sort?.key ?? ""}
                onChange={(e) => onSort!(e.target.value || sort!.key, e.target.value ? "asc" : null)}
                className={SMALL_SELECT}
              >
                <option value="">{sort ? "No sorting" : "Sort by"}</option>
                {sortable.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              {sort && (
                <button
                  type="button"
                  className="rounded-md p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label={sort.dir === "asc" ? "Now up. Change to down" : "Now down. Change to up"}
                  onClick={() => onSort!(sort.key, sort.dir === "asc" ? "desc" : "asc")}
                >
                  {sort.dir === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                </button>
              )}
            </span>
          )}
        </div>
      )}
      <div className={clsx("divide-y divide-slate-100 dark:divide-slate-800", cards)}>
        {rows.map((r) => (
          <div
            key={r.id}
            {...opens(r)}
            className={clsx(
              "flex gap-3",
              short ? "px-3 py-2.5 @min-[640px]:p-3" : "p-3",
              ring,
              onRowClick && "active:bg-slate-50 dark:active:bg-slate-800",
              selection?.ids.has(r.id) && "bg-brand-50 dark:bg-slate-800",
            )}
          >
            {selection && (
              <div className="pt-0.5">{box(selection.ids.has(r.id), () => flip(r.id), "Pick this row")}</div>
            )}
            {short && <ShortLines row={short(r)} title={title.render(r)} badges={sub.map((c) => c.render(r))} />}
            <div className={clsx("min-w-0 flex-1", short && "hidden @min-[640px]:block")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 font-medium">{title.render(r)}</div>
                <div className="flex shrink-0 gap-1">
                  {sub.map((c) => (
                    <span key={c.key}>{c.render(r)}</span>
                  ))}
                </div>
              </div>
              <div className="mt-1 grid grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 [&_.whitespace-nowrap]:whitespace-normal gap-x-3 gap-y-0.5 text-xs text-slate-500">
                {rest.map((c) => (
                  <div key={c.key} className={c.wide ? "col-span-2 min-w-0 break-words" : "min-w-0 break-words"}>
                    {c.label ? <span className="text-slate-500 dark:text-slate-400">{c.label}: </span> : null}
                    <span className="text-slate-700 dark:text-slate-300">{c.render(r)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ShortLines({
  row,
  title,
  badges,
}: {
  row: ReturnType<ShortRow<unknown>>;
  title: ReactNode;
  badges: ReactNode[];
}) {
  return (
    <div className="min-w-0 flex-1 @min-[640px]:hidden" data-testid="short-row">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-medium">
          {title}
          {(row.badges === false ? [] : badges).map((b, i) => (
            <span key={i} className="flex flex-wrap gap-1">
              {b}
            </span>
          ))}
        </div>
        {row.right && <div className="shrink-0 text-right text-sm font-semibold">{row.right}</div>}
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-3 text-sm">
        <div className="min-w-0 truncate text-slate-700 dark:text-slate-300">{row.line}</div>
        {row.note && <div className="shrink-0 text-xs text-slate-500">{row.note}</div>}
      </div>
      {row.below}
    </div>
  );
}

/** A wide table. When a part is outside the screen, a line says that you can slide it (scroll bars are hidden in the app). */
export function SideScroll({
  children,
  className,
  outer,
}: {
  children: ReactNode;
  className?: string;
  outer?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [wide, setWide] = useState(false);
  const look = () => {
    const el = box.current;
    if (!el) return;
    setWide(el.scrollWidth - el.clientWidth > 8);
    setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
  };
  useEffect(() => {
    look();
    const seen = new ResizeObserver(look);
    if (box.current) seen.observe(box.current);
    if (box.current?.firstElementChild) seen.observe(box.current.firstElementChild);
    return () => seen.disconnect();
  }, []);
  return (
    <div className={outer}>
      {/* At the end of the table the line is empty, but it keeps its room. Else the list jumps up under the finger. */}
      {wide && (
        <div
          className={clsx(
            "flex items-center justify-end gap-1.5 px-3 py-1.5 text-xs text-slate-500",
            !more && "invisible",
          )}
          data-testid="slide-hint"
        >
          Slide to see more <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </div>
      )}
      <div ref={box} onScroll={look} tabIndex={wide ? 0 : undefined} className={clsx("overflow-auto", className)}>
        {children}
      </div>
    </div>
  );
}

// ---------- Modal and side panel ----------
function Portal({ children }: { children: ReactNode }) {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m ? createPortal(children, document.body) : null;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  noBackStep,
  cancel,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  noBackStep?: boolean;
  /** A "Cancel" button before the main button (or another word, like "Close"). */
  cancel?: boolean | string;
}) {
  if (!open) return null;
  return (
    <Portal>
      <ModalBox
        onClose={onClose}
        title={title}
        footer={
          cancel ? (
            <>
              <Button variant="secondary" onClick={onClose}>
                {cancel === true ? "Cancel" : cancel}
              </Button>
              {footer}
            </>
          ) : (
            footer
          )
        }
        wide={wide}
        noBackStep={noBackStep}
      >
        {children}
      </ModalBox>
    </Portal>
  );
}

/**
 * What every window needs: Esc and the phone's Back button close it, the cursor stays inside, Enter saves,
 * and typed text is never thrown away by a tap outside, Esc or Back.
 */
function useWindow(onClose: () => void, back = true) {
  const box = useRef<HTMLDivElement>(null);
  const [before] = useState(() => document.activeElement);
  useFocusInside(box, before);
  const { watch, typed } = useTyped();
  const toast = useToast();
  const soft = () => {
    if (!typed()) return onClose();
    toast.info("Your text is not saved yet. To close this window, press X.");
    return "stays" as const;
  };
  useEsc(true, soft, back);
  useStillPage(true);
  return {
    box: {
      ref: box,
      role: "dialog",
      "aria-modal": true,
      tabIndex: -1,
      onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
        keepTabInside(e);
        enterSaves(e);
      },
      ...watch,
    },
    outside: soft,
  };
}

/** Enter in a text box presses the main button of the window. Never a red button: those need a real press. */
function enterSaves(e: React.KeyboardEvent<HTMLElement>) {
  const t = e.target;
  if (e.key !== "Enter" || e.defaultPrevented || e.nativeEvent.isComposing || !(t instanceof HTMLInputElement)) return;
  if (!e.currentTarget.contains(t) || t.form || t.closest("[data-search],[data-now]")) return;
  if (["checkbox", "radio", "file", "button", "color"].includes(t.type)) return;
  const all = e.currentTarget.querySelectorAll<HTMLButtonElement>(
    ":scope > [data-footer] button[data-variant=primary]",
  );
  const main = all[all.length - 1];
  if (!main || main.disabled) return;
  e.preventDefault();
  main.click();
}

const CLOSE_X = "-my-1 -mr-1 rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800";

function ModalBox({
  onClose,
  title,
  children,
  footer,
  wide,
  noBackStep,
}: {
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  noBackStep?: boolean;
}) {
  const id = useId();
  const win = useWindow(onClose, !noBackStep);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4 short:p-1 animate-fade-in"
      onMouseDown={win.outside}
    >
      <div
        {...win.box}
        aria-labelledby={id}
        className={clsx(
          "card outline-none flex max-h-[92dvh] short:max-h-dvh w-full flex-col rounded-b-none shadow-xl animate-pop-in sm:rounded-xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800">
          <h2 id={id} className="font-semibold">
            {title}
          </h2>
          <button onClick={onClose} className={CLOSE_X} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <div
            data-footer
            className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function SidePanel({
  open,
  onClose,
  title,
  children,
  footer,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  if (!open) return null;
  return (
    <Portal>
      <PanelBox onClose={onClose} title={title} footer={footer} width={width}>
        {children}
      </PanelBox>
    </Portal>
  );
}

function PanelBox({
  onClose,
  title,
  children,
  footer,
  width,
}: {
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width: string;
}) {
  const id = useId();
  const win = useWindow(onClose);
  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-950/30 animate-fade-in" onClick={win.outside} />
      <div
        {...win.box}
        aria-labelledby={id}
        className={clsx(
          "outline-none fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl animate-slide-in dark:border-slate-800 dark:bg-slate-900",
          width,
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800">
          <div id={id} role="heading" aria-level={2} className="min-w-0 font-semibold">
            {title}
          </div>
          <button onClick={onClose} className={CLOSE_X} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
        {footer && (
          <div
            data-footer
            className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 short:py-1.5 dark:border-slate-800"
          >
            {footer}
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Toasts ----------
type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => {
  const push = useContext(ToastCtx);
  return {
    ok: (t: string) => push("ok", t),
    error: (t: string) => push("error", t),
    info: (t: string) => push("info", t),
  };
};
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-3), { id, kind, text }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {/* The messages are at the top: at the bottom they covered the Save button of a window. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed left-1/2 top-3 z-[60] flex w-[92vw] max-w-sm -translate-x-1/2 flex-col gap-2"
      >
        {list.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-white shadow-lg animate-pop-in",
              t.kind === "ok" ? "bg-emerald-700" : t.kind === "error" ? "bg-red-600" : "bg-slate-800",
            )}
          >
            {t.kind === "ok" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : t.kind === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Confirm ----------
export function Confirm({
  open,
  title,
  text,
  onYes,
  onNo,
  yes = "Yes",
  danger,
  loading,
  children,
  noBackStep,
}: {
  open: boolean;
  title: string;
  text?: ReactNode;
  onYes: () => void;
  onNo: () => void;
  yes?: string;
  danger?: boolean;
  loading?: boolean;
  children?: ReactNode;
  noBackStep?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onNo}
      noBackStep={noBackStep}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onNo}>
            No, go back
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onYes}>
            {yes}
          </Button>
        </>
      }
    >
      {text && <p className="text-sm text-slate-600 dark:text-slate-300">{text}</p>}
      {children}
    </Modal>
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
