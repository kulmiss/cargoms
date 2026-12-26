"use client";
// The list of data: a table on a computer, short rows on a phone.
import type { ReactNode } from "react";
import clsx from "clsx";
import { ArrowUp, ArrowDown, ChevronsUpDown } from "lucide-react";
import { Empty } from "@/components/ui/show";
import { SideScroll } from "@/components/ui/tabs";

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
                    c.label || <span className="sr-only">Buttons</span>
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
