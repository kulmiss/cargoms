"use client";
import { DateBox } from "@/components/date-box";
import { useList } from "@/lib/use-list";
import { datesProblem } from "@/lib/dates";
import { setAddress } from "@/lib/address";
import { useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { PackagePlus, Package, ArrowRight, List, Columns3, Plane } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { NO_MORE_TO_PAY, SHIPMENT_STATUS } from "@/lib/status";
import { isAllLost } from "@/lib/lost";
import {
  Badge,
  Button,
  LinkButton,
  Empty,
  Field,
  Modal,
  PageHeader,
  Select,
  Tabs,
  clsx,
  useToast,
  type SortState,
} from "@/components/ui";
import { DataTable, useTableState } from "@/components/data-table";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import { ShipmentBoard } from "@/modules/shipments/board";
import type { ApiData } from "@/lib/api-types";
import type { GET as BatchesGet } from "@/app/api/v1/batches/route";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as ShipmentsGet } from "@/app/api/v1/shipments/route";
import { many } from "@/lib/plural";

type Dir = "all" | "out" | "in";
type View = "list" | "board";

/** The list that the address asks for. */
function readList(sp: URLSearchParams) {
  const get = (k: string) => sp.get(k) ?? "";
  const dir = get("dir");
  const day = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(get(k)) ? get(k) : "");
  return {
    view: (get("view") === "board" ? "board" : "list") as View,
    dir: (["all", "out", "in"].includes(dir) ? dir : null) as Dir | null,
    q: get("q"),
    status: get("status"),
    branchId: get("branchId"),
    unpaid: get("unpaid") === "1",
    from: day("from"),
    to: day("to"),
    sort: (get("sort") ? { key: get("sort"), dir: get("order") === "desc" ? "desc" : "asc" } : null) as SortState,
    page: Math.max(1, Math.floor(Number(get("page"))) || 1),
  };
}

export default function ShipmentsPage() {
  const { user, can, on, date, when } = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  // The search, filters, sort and page are in the address. So Back and a refresh bring the same list again.
  const start = readList(sp);
  const [view, setView] = useState<View>(start.view);
  const firstDir: Dir = user.allBranches ? "all" : "out";
  const [dir, setDir] = useState<Dir>(start.dir ?? firstDir);
  const [q, setQ] = useState(start.q);
  const [deb, setDeb] = useState(q);
  const [status, setStatus] = useState(start.status);
  const [branchId, setBranchId] = useState(start.branchId);
  const [unpaid, setUnpaid] = useState(start.unpaid);
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [page, setPage] = useState(start.page);
  const [sort, setSort] = useState<SortState>(start.sort);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [toBatch, setToBatch] = useState(false);
  const table = useTableState("shipments");
  const openParam = sp.get("open");
  const [openId, setOpenId] = useState<string | null>(openParam);
  useEffect(() => setOpenId(openParam), [openParam]);
  useEffect(() => {
    if (q === deb) return;
    const t = setTimeout(() => {
      setDeb(q);
      setPage(1);
    }, 200);
    return () => clearTimeout(t);
  }, [q, deb]);
  const listUrl = new URLSearchParams({
    ...(view === "board" ? { view } : {}),
    ...(deb ? { q: deb } : {}),
    ...(dir !== firstDir ? { dir } : {}),
    ...(status ? { status } : {}),
    ...(branchId ? { branchId } : {}),
    ...(unpaid ? { unpaid: "1" } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(sort ? { sort: sort.key, order: sort.dir } : {}),
    ...(page > 1 ? { page: String(page) } : {}),
  }).toString();
  const written = useRef(listUrl);
  useEffect(() => {
    if (written.current === listUrl) return;
    written.current = listUrl;
    setAddress((query) => {
      const open = query.get("open");
      for (const k of [...query.keys()]) query.delete(k);
      new URLSearchParams(listUrl).forEach((v, k) => query.set(k, v));
      if (open) query.set("open", open);
    });
  }, [listUrl]);
  // Someone pressed a link to another list while this page is open (the menu, or an alert like "Late items").
  useEffect(() => {
    const t = setTimeout(() => {
      const now = new URLSearchParams(location.search);
      const onlyOpen = now.has("open") && [...now.keys()].length === 1;
      now.delete("open");
      if (onlyOpen || now.toString() === written.current) return;
      const x = readList(now);
      setView(x.view);
      setDir(x.dir ?? firstDir);
      setQ(x.q);
      setDeb(x.q);
      setStatus(x.status);
      setBranchId(x.branchId);
      setUnpaid(x.unpaid);
      setFrom(x.from);
      setTo(x.to);
      setSort(x.sort);
      setPage(x.page);
    });
    return () => clearTimeout(t); // the same short wait as in useAddress
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  const filters = {
    q: deb,
    ...(dir !== "all" ? { dir } : {}),
    ...(branchId ? { branchId } : {}),
    ...(unpaid ? { unpaid: "1" } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const params = new URLSearchParams({
    ...filters,
    status,
    page: String(page),
    take: String(table.size),
    ...(sort ? { sort: sort.key, order: sort.dir } : {}),
  });
  const { data, loading, mutate } = useList<ApiData<typeof ShipmentsGet>>(
    view === "list" ? `/shipments?${params}` : null,
  );
  // Picked rows are for this list only. Clear them when the list changes.
  useEffect(() => setPicked(new Set()), [deb, dir, status, branchId, unpaid, from, to]);

  const close = () => {
    setOpenId(null);
    if (openParam) router.replace(listUrl ? `/shipments?${listUrl}` : "/shipments");
  };
  const reset = (fn: () => void) => {
    fn();
    setPage(1);
  };
  const canBatch = can("batches.manage") && on("batches");
  const activeFilters = (status ? 1 : 0) + (branchId ? 1 : 0) + (unpaid ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0);

  const filterFields = (
    <>
      {view === "list" && (
        <Field label="Status">
          <Select value={status} onChange={(e) => reset(() => setStatus(e.target.value))}>
            <option value="">All statuses</option>
            <option value="OPEN">Not finished</option>
            {Object.entries(SHIPMENT_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
            <option value="NOT_PICKED_UP">Not picked up (too long)</option>
            <option value="LATE">Late (slower than normal)</option>
          </Select>
        </Field>
      )}
      {user.allBranches && (
        <Field label="Branch">
          <Select value={branchId} onChange={(e) => reset(() => setBranchId(e.target.value))}>
            <option value="">All branches</option>
            {br?.branches?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}, {b.city.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="From date">
        <DateBox value={from} onChange={(e) => reset(() => setFrom(e.target.value))} />
      </Field>
      <Field label="To date" error={datesProblem(from, to)}>
        <DateBox value={to} onChange={(e) => reset(() => setTo(e.target.value))} />
      </Field>
      <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
        <input
          type="checkbox"
          checked={unpaid}
          onChange={(e) => reset(() => setUnpaid(e.target.checked))}
          className="h-4 w-4 accent-[var(--brand)]"
        />{" "}
        Not paid only
      </label>
    </>
  );
  const clearFilters = () =>
    reset(() => {
      setStatus("");
      setBranchId("");
      setUnpaid(false);
      setFrom("");
      setTo("");
    });

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            Shipments
            {data && view === "list" && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {data.total}
              </span>
            )}
          </span>
        }
        sub={
          <span className="max-sm:hidden">
            {view === "board" ? "Items that are not finished, by step." : "All items you can see, newest first."}
          </span>
        }
        actions={
          <>
            <div
              className="flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label="View"
            >
              {(
                [
                  ["list", "List", List],
                  ["board", "Board", Columns3],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  onClick={() => setView(k)}
                  aria-pressed={view === k}
                  className={clsx(
                    "flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition",
                    view === k
                      ? "bg-brand text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
            {can("shipments.create") && (
              <LinkButton
                href="/shipments/new"
                icon={<PackagePlus className="h-4 w-4" />}
                // Phones have "New" in the bar at the bottom.
                className="max-sm:not-short:hidden"
              >
                New shipment
              </LinkButton>
            )}
          </>
        }
      />
      <Tabs<Dir>
        tabs={[
          ...(user.allBranches ? [{ key: "all" as Dir, label: "All" }] : []),
          { key: "out", label: "Sent from my branch" },
          { key: "in", label: "Coming to my branch" },
        ]}
        value={dir}
        onChange={(d) => reset(() => setDir(d))}
      />
      {view === "board" ? (
        <ShipmentBoard
          filters={filters}
          search={q}
          onSearch={setQ}
          filterFields={filterFields}
          activeFilters={activeFilters - (status ? 1 : 0)}
          onClearFilters={clearFilters}
          onOpen={setOpenId}
        />
      ) : (
        <DataTable
          id="shipments"
          state={table}
          rows={data?.shipments}
          server={{
            total: data?.total ?? 0,
            page,
            loading,
            onPage: setPage,
            sort,
            onSort: (s) => {
              setSort(s);
              setPage(1);
            },
          }}
          search={{ value: q, onChange: setQ, placeholder: "Code, phone or name" }}
          filters={filterFields}
          activeFilters={activeFilters}
          onClearFilters={clearFilters}
          selectedId={openId}
          onRowClick={(s) => setOpenId(s.id)}
          selection={canBatch ? { ids: picked, onChange: setPicked } : undefined}
          bulkBar={
            canBatch && (
              <Button size="sm" icon={<Plane className="h-4 w-4" />} onClick={() => setToBatch(true)}>
                Add to a batch
              </Button>
            )
          }
          empty={<Empty icon={<Package className="h-8 w-8" />} title="No shipments found" />}
          short={(s) => ({
            right: formatMoney(s.total, s.currency),
            line: (
              <>
                {s.sender.name}
                <ArrowRight className="mx-1 inline h-3 w-3 text-slate-400" aria-label="to" />
                {s.receiver.name}
              </>
            ),
            note:
              s.paid || NO_MORE_TO_PAY.includes(s.status) ? (
                when(s.createdAt)
              ) : (
                <span className="text-amber-700 dark:text-amber-500">not paid</span>
              ),
          })}
          columns={[
            {
              key: "code",
              label: "Code",
              mobile: "title",
              canHide: false,
              sort: true,
              render: (s) => <span className="whitespace-nowrap font-mono font-semibold text-brand">{s.code}</span>,
            },
            {
              key: "route",
              label: "Route",
              wide: true,
              render: (s) => (
                // In the table: one very long name must not make this column (and so the rows) very thin and tall.
                <span className="@min-[920px]:inline-block @min-[920px]:min-w-40">
                  {s.originBranch.name}
                  <ArrowRight className="mx-1 inline h-3 w-3 text-slate-400" aria-label="to" />
                  {s.destBranch.name}
                </span>
              ),
            },
            { key: "sender", label: "Sender", sort: true, render: (s) => <PersonName name={s.sender.name} /> },
            { key: "receiver", label: "Receiver", sort: true, render: (s) => <PersonName name={s.receiver.name} /> },
            { key: "boxes", label: "Boxes", render: (s) => s._count.boxes },
            {
              key: "total",
              label: "Total",
              sort: true,
              render: (s) => (
                <span className="whitespace-nowrap font-medium">
                  {formatMoney(s.total, s.currency)}{" "}
                  {!s.paid && !NO_MORE_TO_PAY.includes(s.status) && <Badge color="amber">not paid</Badge>}
                </span>
              ),
            },
            { key: "batch", label: "Batch", hidden: true, render: (s) => s.batch?.code ?? "—" },
            {
              key: "createdAt",
              label: "Saved",
              sort: true,
              render: (s) => (
                <span className="whitespace-nowrap" title={date(s.createdAt, true)}>
                  {when(s.createdAt)}
                </span>
              ),
            },
            {
              key: "status",
              label: "Status",
              mobile: "sub",
              sort: true,
              render: (s) => (
                <StatusBadge
                  status={s.status}
                  late={!!s.lateAlertAt}
                  normalEndAt={s.normalEndAt}
                  lost={isAllLost(s)}
                  notPickedUp={!!s.notPickedUpAt}
                />
              ),
            },
          ]}
        />
      )}
      {openId && <ShipmentPanel id={openId} onClose={close} onChanged={() => mutate()} />}
      {toBatch && (
        <AddToBatch
          ids={[...picked]}
          onClose={() => setToBatch(false)}
          onDone={() => {
            setToBatch(false);
            setPicked(new Set());
            mutate();
          }}
        />
      )}
    </div>
  );
}

/** Put the picked items into a batch that is still at the branch. The server checks each item. */
function AddToBatch({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const { data } = useSWR<ApiData<typeof BatchesGet>>("/batches?status=AT_BRANCH", fetcher);
  const [batchId, setBatchId] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      const r = await api<{ added: number }>(`/batches/${batchId}/items`, { body: { add: ids } });
      const skipped = ids.length - r.added;
      if (r.added) toast.ok(`${many(r.added, "item")} added to the batch.`);
      if (skipped)
        toast.error(
          `${many(skipped, "item")} ${skipped === 1 ? "was" : "were"} not added. Only "Saved" items from the same branch, going to the batch city, can be added.`,
        );
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Add ${many(ids.length, "item")} to a batch`}
      cancel
      footer={
        <Button loading={busy} disabled={!batchId} onClick={save}>
          Add to batch
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Only items with the step &quot;Saved&quot;, from the same branch, going to the batch city, are added. Other
          items are skipped.
        </p>
        <Field label="Batch">
          <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            <option value="">
              {!data ? "Loading..." : data.batches.length ? "Pick a batch" : "No batch at the branch. Make one first."}
            </option>
            {data?.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.branch.name} → {b.toCity?.name}
                {b.flightNumber ? ` · ${b.flightNumber}` : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

/** In the table a very long word breaks, so the other columns keep their room. */
function PersonName({ name }: { name: string }) {
  return <span className="[overflow-wrap:anywhere] @min-[920px]:inline-block @min-[920px]:min-w-24">{name}</span>;
}
