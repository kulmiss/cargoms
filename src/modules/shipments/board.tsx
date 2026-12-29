"use client";
// Shipments board: one column for each step of an item that is not finished.
// Cards cannot be dragged: some steps need a scan or a check, so each card has a button
// that opens the right screen for the next step (only if the worker's role may do it).
import { useList } from "@/lib/use-list";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Clock, Eye, Plane, ScanLine, HandHelping, PackageCheck, Filter, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { SHIPMENT_STATUS } from "@/lib/status";
import { lateText } from "@/lib/late";
import { Badge, Button, SearchBox, Skeleton, clsx, OldRows } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsGet } from "@/app/api/v1/shipments/route";
import { many } from "@/lib/plural";

const COLUMNS = ["SAVED", "IN_BATCH", "AT_AIRPORT", "ARRIVED", "READY"] as const;
const DOT: Record<string, string> = {
  gray: "bg-slate-400",
  amber: "bg-amber-500",
  blue: "bg-blue-500",
  cyan: "bg-cyan-500",
  green: "bg-emerald-500",
};
const STEP = 20;

export function ShipmentBoard({
  filters,
  search,
  onSearch,
  filterFields,
  activeFilters,
  onClearFilters,
  onOpen,
}: {
  filters: Record<string, string>;
  search: string;
  onSearch: (v: string) => void;
  filterFields: ReactNode;
  activeFilters: number;
  onClearFilters: () => void;
  onOpen: (id: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="card mb-3 flex flex-wrap items-center gap-2 p-3">
        <SearchBox
          value={search}
          onChange={onSearch}
          placeholder="Code, phone or name"
          className="min-w-0 flex-1 sm:max-w-xs"
        />
        <Button
          variant="secondary"
          className="px-3"
          icon={<Filter className="h-4 w-4" />}
          onClick={() => setShow(!show)}
          aria-expanded={show}
        >
          Filter
          {activeFilters > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">
              {activeFilters}
            </span>
          )}
        </Button>
        {show && (
          <div className="w-full border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{filterFields}</div>
            {activeFilters > 0 && (
              <button
                onClick={onClearFilters}
                className="tap mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <X className="h-3.5 w-3.5" /> Clear all filters
              </button>
            )}
          </div>
        )}
      </div>
      <div className="-mx-3 flex snap-x items-start gap-3 overflow-x-auto px-3 pb-3 sm:-mx-5 sm:px-5">
        {COLUMNS.map((st) => (
          <BoardColumn key={st} status={st} filters={filters} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function BoardColumn({
  status,
  filters,
  onOpen,
}: {
  status: string;
  filters: Record<string, string>;
  onOpen: (id: string) => void;
}) {
  const [take, setTake] = useState(STEP);
  const info = SHIPMENT_STATUS[status];
  const qs = new URLSearchParams({ ...filters, status, take: String(take) });
  const { data, error, loading } = useList<ApiData<typeof ShipmentsGet>>(`/shipments?${qs}`, {
    refreshInterval: 60_000,
  });
  return (
    <section
      className="flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border border-slate-200 bg-slate-50 sm:w-[290px] dark:border-slate-800 dark:bg-slate-900/60"
      aria-label={info.label}
    >
      <header className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800">
        <span className={clsx("h-2.5 w-2.5 rounded-full", DOT[info.color] ?? "bg-slate-400")} />
        <h2 className="font-semibold">{info.label}</h2>
        <span className="ml-auto rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {data ? data.total : "…"}
        </span>
      </header>
      <OldRows on={loading} className="space-y-2.5 p-2.5">
        {!data && error ? (
          // Before, the gray bars stayed for ever and nobody knew why.
          <Skeleton />
        ) : !data ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800" />
          ))
        ) : data.shipments.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No items</p>
        ) : (
          data.shipments.map((s) => <BoardCard key={s.id} s={s} onOpen={onOpen} />)
        )}
      </OldRows>
      {data && data.total > data.shipments.length && (
        <button
          onClick={() => setTake(Math.min(100, take + STEP))}
          disabled={take >= 100}
          className="border-t border-slate-200 py-2.5 text-center text-sm text-slate-500 hover:text-slate-900 disabled:opacity-60 dark:border-slate-800 dark:hover:text-white"
        >
          {take >= 100
            ? `Showing 100 of ${data.total}. Use the list to see all.`
            : `Show more (${data.total - data.shipments.length} more)`}
        </button>
      )}
    </section>
  );
}

function BoardCard({
  s,
  onOpen,
}: {
  s: ApiData<typeof ShipmentsGet>["shipments"][number];
  onOpen: (id: string) => void;
}) {
  const { can, on, date, user } = useApp();
  // Each step is done at one branch. Before, a worker saw "Scan at branch" for an item in another city.
  const atOrigin = user.allBranches || user.branchId === s.originBranch.id;
  const atDest = user.allBranches || user.branchId === s.destBranch.id;
  const late = !!s.lateAlertAt && s.status !== "READY";
  const notPicked = !!s.notPickedUpAt && s.status === "READY";
  // The next step, and the screen where it is done. Only if this role may do it.
  const next =
    s.status === "SAVED" && atOrigin && can("batches.manage") && on("batches")
      ? { href: "/batches", label: "Add to a batch", icon: Plane }
      : (s.status === "IN_BATCH" || s.status === "AT_AIRPORT") &&
          s.batch &&
          (can("batches.view") || can("batches.manage")) &&
          on("batches")
        ? { href: `/batches/${s.batch.id}`, label: "Open the batch", icon: PackageCheck }
        : s.status === "ARRIVED" && atDest && can("scan.do") && on("scan")
          ? { href: "/scan", label: "Scan at branch", icon: ScanLine }
          : s.status === "READY" && atDest && can("pickup.do") && on("pickup")
            ? { href: `/pickup?code=${encodeURIComponent(s.code)}`, label: "Give out", icon: HandHelping }
            : null;
  return (
    <article className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-700/70 dark:bg-slate-900">
      <div className="flex items-center gap-2 px-3 pb-1.5 pt-2.5">
        <button
          onClick={() => onOpen(s.id)}
          className="-my-1.5 whitespace-nowrap py-1.5 font-mono text-sm font-semibold text-brand hover:underline"
        >
          {s.code}
        </button>
        {(late || notPicked) && (
          <Badge color="red">
            <Clock className="h-3 w-3" />
            {notPicked ? "Not picked up" : lateText(s.normalEndAt, true)}
          </Badge>
        )}
        <button
          onClick={() => onOpen(s.id)}
          className="ml-auto -my-1 rounded-md border border-slate-200 p-2 text-slate-500 hover:text-slate-900 dark:border-slate-700 dark:hover:text-white"
          aria-label={`Open ${s.code}`}
          title="Open"
        >
          <Eye className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="px-3 py-1.5" title={`${s.originBranch.name} → ${s.destBranch.name}`}>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-slate-400" />
          <span>{s.originBranch.city.code}</span>
          <span className="min-w-3 flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700" />
          <Plane className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="min-w-3 flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700" />
          <span>{s.destBranch.city.code}</span>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-brand" />
        </div>
        <div className="mt-0.5 flex justify-between gap-2 text-[11px] text-slate-500">
          <span className="min-w-0 break-words">{s.originBranch.name}</span>
          <span className="min-w-0 break-words text-right">{s.destBranch.name}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Sender
          </div>
          <div className="line-clamp-2 break-words" title={s.sender.name}>
            {s.sender.name}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Receiver
          </div>
          <div className="line-clamp-2 break-words" title={s.receiver.name}>
            {s.receiver.name}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs dark:border-slate-800">
        <span className="truncate text-slate-500" title={date(s.createdAt, true)}>
          {many(s._count.boxes, "box", "boxes")}
        </span>
        <span className="whitespace-nowrap font-semibold">
          {formatMoney(s.total, s.currency)}
          {!s.paid && <span className="ml-1 font-medium text-amber-700 dark:text-amber-400">not paid</span>}
        </span>
      </div>
      {s.batch && (
        <div className="flex items-center gap-1.5 border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-800">
          <PackageCheck className="h-3.5 w-3.5" />
          Batch {s.batch.code}
        </div>
      )}
      {next && (
        <div className="px-3 pb-3 pt-1">
          <Link
            href={next.href}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 text-xs font-semibold text-white transition hover:bg-emerald-800"
          >
            <next.icon className="h-3.5 w-3.5" />
            {next.label}
          </Link>
        </div>
      )}
    </article>
  );
}
