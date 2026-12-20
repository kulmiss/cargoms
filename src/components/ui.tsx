"use client";
import {
  forwardRef,
  useEffect,
  useState,
  createContext,
  useContext,
  useCallback,
  type ReactNode,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Info,
  Search,
  ArrowUp,
  ArrowDown,
  ChevronsUpDown,
} from "lucide-react";

export { clsx };

// ---------- Button ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex select-none items-center justify-center gap-2 rounded-lg font-medium transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-5 text-base",
        variant === "primary" && "bg-brand text-white shadow-sm hover:bg-brand-600",
        variant === "secondary" &&
          "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800",
        variant === "ghost" && "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
        variant === "danger" && "bg-red-600 text-white hover:bg-red-700",
        variant === "success" && "bg-emerald-600 text-white hover:bg-emerald-700",
        className,
      )}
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
  text?: string;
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

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ))}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
      {tabs.map((t) => (
        <button
          key={t.key}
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
    <div className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        className="input pl-9"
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
  /** false = this column is always shown (it cannot be hidden). */
  canHide?: boolean;
};
export type Selection = { ids: Set<string>; onChange: (ids: Set<string>) => void };

export function DataList<T extends { id: string }>({
  rows,
  columns,
  onRowClick,
  empty,
  selectedId,
  sort,
  onSort,
  selection,
}: {
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (r: T) => void;
  empty?: ReactNode;
  selectedId?: string | null;
  sort?: SortState;
  onSort?: (key: string) => void;
  selection?: Selection;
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
  const box = (on: boolean, onClick: () => void, label: string) => (
    <input
      type="checkbox"
      aria-label={label}
      checked={on}
      onChange={onClick}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 cursor-pointer rounded accent-[var(--brand)]"
    />
  );
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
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
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={clsx(
                  "transition-colors",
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
      </div>
      <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
        {rows.map((r) => (
          <div
            key={r.id}
            onClick={onRowClick ? () => onRowClick(r) : undefined}
            className={clsx(
              "flex gap-3 p-3",
              onRowClick && "active:bg-slate-50 dark:active:bg-slate-800",
              selection?.ids.has(r.id) && "bg-brand-50 dark:bg-slate-800",
            )}
          >
            {selection && (
              <div className="pt-0.5">{box(selection.ids.has(r.id), () => flip(r.id), "Pick this row")}</div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 font-medium">{title.render(r)}</div>
                <div className="flex shrink-0 gap-1">
                  {sub.map((c) => (
                    <span key={c.key}>{c.render(r)}</span>
                  ))}
                </div>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-slate-500">
                {rest.map((c) => (
                  <div key={c.key} className="truncate">
                    {c.label ? <span className="text-slate-500 dark:text-slate-400">{c.label}: </span> : null}
                    <span className="text-slate-700 dark:text-slate-300">{c.render(r)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- Modal and side panel ----------
function Portal({ children }: { children: ReactNode }) {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m ? createPortal(children, document.body) : null;
}

function useEsc(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEsc(open, onClose);
  if (!open) return null;
  return (
    <Portal>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4 animate-fade-in"
        onMouseDown={onClose}
      >
        <div
          className={clsx(
            "card flex max-h-[92vh] w-full flex-col rounded-b-none shadow-xl animate-pop-in sm:rounded-xl",
            wide ? "sm:max-w-3xl" : "sm:max-w-lg",
          )}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 className="font-semibold">{title}</h2>
            <button
              onClick={onClose}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="overflow-y-auto p-4">{children}</div>
          {footer && (
            <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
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
  useEsc(open, onClose);
  if (!open) return null;
  return (
    <Portal>
      <div className="fixed inset-0 z-40 bg-slate-950/30 animate-fade-in" onClick={onClose} />
      <aside
        className={clsx(
          "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-200 bg-white shadow-2xl animate-slide-in dark:border-slate-800 dark:bg-slate-900",
          width,
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="min-w-0 font-semibold">{title}</div>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
            {footer}
          </div>
        )}
      </aside>
    </Portal>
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
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[92vw] max-w-sm -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-4 sm:translate-x-0">
        {list.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-white shadow-lg animate-pop-in",
              t.kind === "ok" ? "bg-emerald-600" : t.kind === "error" ? "bg-red-600" : "bg-slate-800",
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
}) {
  return (
    <Modal
      open={open}
      onClose={onNo}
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
