"use client";
// The data table used on every list: search, sort, filter, show/hide columns, pages and rows per page.
// Two ways to use it:
//  - On the screen: give all rows. Search, sort and pages work in the browser.
//  - On the server: give `server` (total, page, sort). The page asks the API for the right rows.
// Each worker's choices (hidden columns, rows per page) are remembered on their account.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Filter, X } from "lucide-react";
import { api } from "@/lib/client";
import { compare, pageNumbers, rowText } from "@/lib/table";
import { useAddressSearch } from "@/lib/address";
import { useApp } from "./app-context";
import {
  Button,
  DataList,
  Empty,
  OldRows,
  SearchBox,
  Skeleton,
  clsx,
  type Column,
  type Selection,
  type ShortRow,
  type SortState,
  type SortDir,
  SMALL_SELECT,
} from "./ui";
import { useEsc } from "./layers";

export const PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;

type Saved = { hidden?: string[]; size?: number; at?: number };
// Choices saved during this visit (the page data from the server can be older).
const memory = new Map<string, Saved>();
const prefKey = (id: string) => `table.${id}`;

/** Remembered choices for one table: rows per page and hidden columns. */
export function useTableState(id: string) {
  const { user } = useApp();
  const localKey = `${prefKey(id)}.${user.id}`;
  const first = useMemo<Saved>(() => {
    if (memory.has(localKey)) return memory.get(localKey)!;
    return parseSaved(user.prefs[prefKey(id)]);
  }, [id, localKey, user.prefs]);
  const [size, setSizeRaw] = useState<number>(
    PAGE_SIZES.includes(first.size as never) ? first.size! : DEFAULT_PAGE_SIZE,
  );
  const [hidden, setHiddenRaw] = useState<string[] | null>(Array.isArray(first.hidden) ? first.hidden : null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // This computer's copy is the newest (the copy from the server can be a few seconds old).
  // Read it after the first paint, so the page from the server and the browser match.
  useEffect(() => {
    let v = memory.get(localKey);
    if (!v) {
      let raw: string | null = null;
      try {
        raw = localStorage.getItem(localKey);
      } catch {}
      if (!raw) return;
      v = parseSaved(raw);
      if ((v.at ?? 0) <= (first.at ?? 0)) return; // the server copy is newer (changed on another computer)
      memory.set(localKey, v);
    }
    if ((v.at ?? 0) <= (first.at ?? 0)) return;
    if (PAGE_SIZES.includes(v.size as never)) setSizeRaw(v.size!);
    if (Array.isArray(v.hidden)) setHiddenRaw(v.hidden);
  }, [localKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (choice: Saved) => {
    const next = { ...choice, at: Date.now() };
    memory.set(localKey, next);
    try {
      localStorage.setItem(localKey, JSON.stringify(next));
    } catch {}
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => void api("/me/prefs", { method: "PATCH", body: { [prefKey(id)]: JSON.stringify(next) } }).catch(() => {}),
      600,
    );
  };
  return {
    size,
    setSize: (n: number) => {
      setSizeRaw(n);
      save({ hidden: hidden ?? undefined, size: n });
    },
    /** null = nothing chosen yet (use each column's default). */
    hidden,
    setHidden: (h: string[]) => {
      setHiddenRaw(h);
      save({ hidden: h, size });
    },
  };
}
export type TableState = ReturnType<typeof useTableState>;

function parseSaved(raw: unknown): Saved {
  if (typeof raw !== "string") return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Saved) : {};
  } catch {
    return {};
  }
}

type ServerMode = {
  total: number;
  page: number;
  /** The rows are still the ones of the last search. */
  loading?: boolean;
  onPage: (p: number) => void;
  sort?: SortState;
  onSort?: (s: SortState) => void;
};

export function DataTable<T extends { id: string }>(props: {
  /** A short name to remember the worker's choices, for example "shipments". */
  id: string;
  /** undefined = still loading */
  rows: T[] | undefined;
  /** The rows are still the old ones (a new search or filter loads). */
  loading?: boolean;
  columns: Column<T>[];
  /** Search box. Give value + onChange when the server searches. Give only placeholder to search on the screen. */
  search?: { placeholder?: string; value?: string; onChange?: (v: string) => void };
  /** Filter fields, shown when the worker clicks "Filter". */
  filters?: ReactNode;
  /** How many filters are on now (shown on the button). */
  activeFilters?: number;
  onClearFilters?: () => void;
  /** More buttons on the right of the bar. */
  actions?: ReactNode;
  /** Something above the table, under the bar (for example tabs). */
  top?: ReactNode;
  server?: ServerMode;
  state?: TableState;
  onRowClick?: (r: T) => void;
  selectedId?: string | null;
  empty?: ReactNode;
  selection?: Selection;
  /** Shown when rows are picked (tick boxes). */
  bulkBar?: ReactNode;
  /** Phones: two short lines for each row, so more rows fit. Without it a row shows every column. */
  short?: ShortRow<T>;
  /** The default sort on the screen. */
  defaultSort?: SortState;
  className?: string;
}) {
  const {
    id,
    rows,
    columns,
    search,
    filters,
    activeFilters = 0,
    onClearFilters,
    actions,
    top,
    server,
    onRowClick,
    selectedId,
    empty,
    selection,
    bulkBar,
    short,
    defaultSort = null,
    className,
  } = props;
  const own = useTableState(id);
  const st = props.state ?? own;
  // The page can have more tables (one in each tab), so each has its own name in the address.
  const { text: localQ, setText: setLocalQ } = useAddressSearch(`q-${id}`);
  const [localSort, setLocalSort] = useState<SortState>(defaultSort);
  const [localPage, setLocalPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const serverSearch = !!search?.onChange;
  const q = serverSearch ? (search!.value ?? "") : localQ;

  const hideable = columns.filter((c) => c.canHide !== false && c.label);
  const hiddenKeys = st.hidden ?? columns.filter((c) => c.hidden).map((c) => c.key);
  const shown = columns.filter((c) => !hiddenKeys.includes(c.key) || c.canHide === false || !c.label);

  // Rows for this page (on the screen), or the rows the server sent.
  const sort = server ? (server.sort ?? null) : localSort;
  const view = useMemo(() => {
    if (!rows) return { list: undefined as T[] | undefined, total: 0 };
    if (server) return { list: rows, total: server.total };
    let list = rows;
    const needle = localQ.trim().toLowerCase();
    if (needle) {
      const withText = columns.filter((c) => c.text);
      list = list.filter((r) => {
        const hay = withText.length ? withText.map((c) => c.text!(r) ?? "").join(" ") : rowText(r);
        return hay.toLowerCase().includes(needle);
      });
    }
    const col = sort && columns.find((c) => c.key === sort.key);
    if (col && typeof col.sort === "function") {
      const get = col.sort;
      const m = sort!.dir === "asc" ? 1 : -1;
      list = [...list].sort((a, b) => compare(get(a), get(b)) * m);
    }
    return { list, total: list.length };
  }, [rows, server, localQ, sort, columns]);

  const page = server ? server.page : localPage;
  const pages = Math.max(1, Math.ceil(view.total / st.size));
  const box = useRef<HTMLDivElement>(null);
  const setPage = (p: number) => {
    if (server) server.onPage(p);
    else setLocalPage(p);
    // The buttons are under the list. Go up, so the person sees the first new rows.
    if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView({ block: "start" });
  };
  // Go back to page 1 when the search or the sort changes, or when the page is now too far.
  useEffect(() => {
    if (!server) setLocalPage(1);
  }, [localQ, localSort, st.size, server]);
  useEffect(() => {
    if (!server && localPage > pages) setLocalPage(pages);
  }, [pages, localPage, server]);
  // The same for lists from the server: the last item of the last page is gone, or an old address asks for page 99.
  const tooFar = !!server && !!rows && !server.loading && !rows.length && server.total > 0 && server.page > pages;
  useEffect(() => {
    if (tooFar) server!.onPage(pages);
  }, [tooFar, pages]); // eslint-disable-line react-hooks/exhaustive-deps
  const pageRows = view.list && (server ? view.list : view.list.slice((page - 1) * st.size, page * st.size));

  const onSort = (key: string, dir?: SortDir | null) => {
    const next: SortState =
      dir !== undefined
        ? dir
          ? { key, dir }
          : null
        : sort?.key !== key
          ? { key, dir: "asc" }
          : sort.dir === "asc"
            ? { key, dir: "desc" }
            : null;
    if (server) server.onSort?.(next);
    else setLocalSort(next);
  };

  // Like the list itself: only the columns that are shown can be sorted, and the short rows can use all of them.
  const canSort = !server || !!server.onSort;
  const sortable = canSort ? (short ? columns : shown).filter((c) => c.sort && c.label) : [];
  const allPicked = !!selection && !!pageRows?.length && pageRows.every((r) => selection.ids.has(r.id));

  const from = view.total ? (page - 1) * st.size + 1 : 0;
  const to = Math.min(view.total, page * st.size);

  return (
    <div
      ref={box}
      className={clsx(
        "card scroll-mt-[calc(var(--head)+0.75rem)] overflow-hidden has-[[data-menu]]:overflow-visible",
        className,
      )}
    >
      {top}
      <div className="relative flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        {search && (
          <SearchBox
            value={q}
            onChange={(v) => (serverSearch ? search!.onChange!(v) : setLocalQ(v))}
            placeholder={search.placeholder ?? "Search..."}
            // Phone: the buttons next to it show only their picture, so all of them fit on one line.
            className="min-w-32 flex-1 sm:max-w-xs"
          />
        )}
        {filters && (
          <Button
            variant="secondary"
            className="px-3 max-sm:relative max-sm:w-10 max-sm:gap-0 max-sm:px-0"
            icon={<Filter className="h-4 w-4" />}
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
          >
            <span className="max-sm:sr-only">Filter</span>
            {activeFilters > 0 && (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white max-sm:absolute max-sm:-right-1.5 max-sm:-top-1.5">
                {activeFilters}
              </span>
            )}
          </Button>
        )}
        {sortable.length > 0 && <PhoneSort columns={sortable} sort={sort} onSort={onSort} />}
        {hideable.length > 1 && (
          // Short rows on a phone have no columns, so there is nothing to choose.
          <ColumnsButton columns={hideable} hidden={hiddenKeys} onChange={st.setHidden} notOnPhone={!!short} />
        )}
        {actions && <div className="flex flex-wrap items-center gap-2 max-sm:basis-full sm:ml-auto">{actions}</div>}
      </div>
      {filters && showFilters && (
        <div className="border-b border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <div data-search className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {filters}
          </div>
          {activeFilters > 0 && onClearFilters && (
            <button
              onClick={onClearFilters}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <X className="h-3.5 w-3.5" /> Clear all filters
            </button>
          )}
        </div>
      )}
      {selection && selection.ids.size > 0 && bulkBar && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-brand-50 px-3 py-2 text-sm dark:border-slate-800 dark:bg-slate-800">
          {pageRows && (
            <label className="-m-2 inline-flex cursor-pointer p-2 sm:hidden">
              <input
                type="checkbox"
                aria-label="Pick all rows on this page"
                className="h-5 w-5 rounded accent-[var(--brand)]"
                checked={allPicked}
                onChange={() => {
                  const next = new Set(selection.ids);
                  for (const r of pageRows)
                    if (allPicked) next.delete(r.id);
                    else next.add(r.id);
                  selection.onChange(next);
                }}
              />
            </label>
          )}
          <span className="font-medium">{selection.ids.size} picked</span>
          <button onClick={() => selection.onChange(new Set())} className="text-xs text-slate-500 hover:underline">
            Clear
          </button>
          <div className="ml-auto flex flex-wrap gap-2">{bulkBar}</div>
        </div>
      )}
      {!pageRows ? (
        <Skeleton rows={8} />
      ) : (
        <OldRows on={!!(props.loading || server?.loading)}>
          <DataList
            rows={pageRows}
            columns={shown}
            sort={sort}
            onSort={onSort}
            onRowClick={onRowClick}
            selectedId={selectedId}
            selection={selection}
            short={short}
            sortAbove
            empty={
              q || activeFilters ? <Empty title="Nothing found" text="Try other words, or clear the filters." /> : empty
            }
          />
        </OldRows>
      )}
      {pageRows && view.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3 py-2.5 text-sm text-slate-500 dark:border-slate-800">
          <span>
            Showing {from} to {to} of {view.total}
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label data-search className="flex items-center gap-1.5 text-xs">
              <span className="hidden sm:inline">Rows</span>
              <select
                aria-label="Rows per page"
                value={st.size}
                onChange={(e) => {
                  st.setSize(Number(e.target.value));
                  if (server) server.onPage(1);
                }}
                className={SMALL_SELECT}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {pages > 1 && <Pager page={page} pages={pages} onPage={setPage} />}
          </div>
        </div>
      )}
    </div>
  );
}

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const nums = pageNumbers(page, pages);
  const cell = "grid h-8 min-w-8 place-items-center px-2 text-xs transition disabled:opacity-40";
  return (
    <div className="flex overflow-hidden rounded-md border border-slate-200 dark:border-slate-700">
      <button
        className={clsx(cell, "hover:bg-slate-100 dark:hover:bg-slate-800")}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label="Back"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {nums.map((n, i) =>
        n === 0 ? (
          <span key={"gap" + i} className={clsx(cell, "max-sm:hidden border-l border-slate-200 dark:border-slate-700")}>
            …
          </span>
        ) : (
          <button
            key={n}
            onClick={() => onPage(n)}
            aria-current={n === page ? "page" : undefined}
            className={clsx(
              cell,
              "hidden border-l border-slate-200 sm:grid dark:border-slate-700",
              n === page ? "bg-brand font-semibold text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800",
            )}
          >
            {n}
          </button>
        ),
      )}
      <span className={clsx(cell, "border-l border-slate-200 sm:hidden dark:border-slate-700")}>
        {page} / {pages}
      </span>
      <button
        className={clsx(
          cell,
          "border-l border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800",
        )}
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        aria-label="Next"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

/** A menu that opens under the screen is brought into view (a phone on its side is very low). */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

/** Phones: the list of sorts behind one small button. Bigger screens sort with the column names. */
function PhoneSort<T>({
  columns,
  sort,
  onSort,
}: {
  columns: Column<T>[];
  sort: SortState;
  onSort: (key: string, dir?: SortDir | null) => void;
}) {
  const look =
    "grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900";
  return (
    <div data-search className="flex gap-2 sm:hidden">
      <span
        className={clsx(
          look,
          "relative focus-within:ring-2 focus-within:ring-brand",
          sort && "border-brand text-brand",
        )}
      >
        <ArrowUpDown className="h-4 w-4" aria-hidden />
        {/* The phone's own list opens: it is big and easy to use. The box itself is not seen, only the button. */}
        <select
          aria-label="Sort by"
          value={sort?.key ?? ""}
          onChange={(e) => onSort(e.target.value || sort!.key, e.target.value ? "asc" : null)}
          className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
        >
          <option value="">{sort ? "No sorting" : "Sort by"}</option>
          {columns.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </span>
      {sort && (
        <button
          type="button"
          className={look}
          aria-label={sort.dir === "asc" ? "Now up. Change to down" : "Now down. Change to up"}
          onClick={() => onSort(sort.key, sort.dir === "asc" ? "desc" : "asc")}
        >
          {sort.dir === "asc" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}

function ColumnsButton<T>({
  columns,
  hidden,
  onChange,
  notOnPhone,
}: {
  columns: Column<T>[];
  hidden: string[];
  onChange: (h: string[]) => void;
  notOnPhone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  useEsc(open, () => setOpen(false));
  const flip = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    // Keep at least one column.
    if (columns.every((c) => next.includes(c.key))) return;
    onChange(next);
  };
  return (
    <div ref={ref} className={clsx("sm:relative", notOnPhone && "max-sm:hidden")}>
      <Button
        variant="secondary"
        className="px-3 max-sm:w-10 max-sm:px-0"
        icon={<Columns3 className="h-4 w-4" />}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Columns"
      >
        <span className="hidden sm:inline">Columns</span>
      </Button>
      {open && (
        <div
          data-menu
          ref={intoView}
          className="card absolute inset-x-3 top-full z-30 -mt-1 max-h-[min(26rem,calc(100dvh-var(--head)-1rem))] scroll-mt-[calc(var(--head)+0.5rem)] scroll-mb-2 overflow-y-auto overscroll-contain p-1 shadow-xl animate-pop-in sm:inset-x-auto sm:right-0 sm:top-11 sm:mt-0 sm:w-56"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Show these columns
          </div>
          {columns.map((c) => (
            <label
              data-search
              key={c.key}
              className="flex cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--brand)]"
                checked={!hidden.includes(c.key)}
                onChange={() => flip(c.key)}
              />
              {c.label}
            </label>
          ))}
          {hidden.length > 0 && (
            <button
              onClick={() => onChange([])}
              className="w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-brand hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Show all
            </button>
          )}
        </div>
      )}
    </div>
  );
}
