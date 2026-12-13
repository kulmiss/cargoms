"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { PackagePlus, Package, ArrowRight } from "lucide-react";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { SHIPMENT_STATUS } from "@/lib/status";
import { Badge, Button, DataList, Empty, PageHeader, Select, Skeleton, SearchBox, Tabs, Input } from "@/components/ui";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";

type Dir = "all" | "out" | "in";

export default function ShipmentsPage() {
  const { user, can, date } = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  const [dir, setDir] = useState<Dir>(user.allBranches ? "all" : "out");
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [deb, setDeb] = useState(q);
  const [status, setStatus] = useState(sp.get("status") ?? "");
  const [branchId, setBranchId] = useState("");
  const [unpaid, setUnpaid] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(sp.get("open"));
  useEffect(() => setOpenId(sp.get("open")), [sp]);
  useEffect(() => { const t = setTimeout(() => { setDeb(q); setPage(1); }, 200); return () => clearTimeout(t); }, [q]);
  const { data: br } = useSWR(user.allBranches ? "/branches" : null, fetcher);
  const params = new URLSearchParams({ q: deb, status, page: String(page), ...(dir !== "all" ? { dir } : {}), ...(branchId ? { branchId } : {}), ...(unpaid ? { unpaid: "1" } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const { data, mutate } = useSWR(`/shipments?${params}`, fetcher, { keepPreviousData: true });

  const close = () => { setOpenId(null); if (sp.get("open")) router.replace("/shipments"); };

  return (
    <div>
      <PageHeader title="Shipments" sub={data ? `${data.total} shipment(s)` : " "} actions={can("shipments.create") && <Link href="/shipments/new"><Button icon={<PackagePlus className="h-4 w-4" />}>New shipment</Button></Link>} />
      <Tabs<Dir> tabs={[...(user.allBranches ? [{ key: "all" as Dir, label: "All" }] : []), { key: "out", label: "Sent from my branch" }, { key: "in", label: "Coming to my branch" }]} value={dir} onChange={(d) => { setDir(d); setPage(1); }} />
      <div className="card">
        <div className="grid gap-2 border-b border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800">
          <SearchBox value={q} onChange={setQ} placeholder="Code, phone or name" className="lg:col-span-2" />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="OPEN">Not finished</option>
            {Object.entries(SHIPMENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            <option value="NOT_PICKED_UP">Not picked up (too long)</option>
            <option value="LATE">Late (slower than normal)</option>
          </Select>
          {user.allBranches ? (
            <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setPage(1); }}>
              <option value="">All branches</option>
              {br?.branches?.map((b: any) => <option key={b.id} value={b.id}>{b.name}, {b.city.name}</option>)}
            </Select>
          ) : (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unpaid} onChange={(e) => setUnpaid(e.target.checked)} className="h-4 w-4" /> Not paid only</label>
          )}
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
        </div>
        {!data ? <Skeleton rows={8} /> : (
          <DataList
            rows={data.shipments}
            selectedId={openId}
            onRowClick={(s: any) => setOpenId(s.id)}
            empty={<Empty icon={<Package className="h-8 w-8" />} title="No shipments found" />}
            columns={[
              { key: "code", label: "Code", mobile: "title", render: (s: any) => <span className="whitespace-nowrap font-mono font-semibold">{s.code}</span> },
              { key: "route", label: "Route", render: (s: any) => <span className="inline-flex items-center gap-1">{s.originBranch.name}<ArrowRight className="h-3 w-3 text-slate-400" />{s.destBranch.name}</span> },
              { key: "sender", label: "Sender", render: (s: any) => s.sender.name },
              { key: "receiver", label: "Receiver", render: (s: any) => s.receiver.name },
              { key: "boxes", label: "Boxes", render: (s: any) => s._count.boxes },
              { key: "total", label: "Total", render: (s: any) => <span>{formatMoney(s.total, s.currency)} {!s.paid && <Badge color="amber">not paid</Badge>}</span> },
              { key: "date", label: "Saved", render: (s: any) => date(s.createdAt, true) },
              { key: "status", label: "Status", mobile: "sub", render: (s: any) => <StatusBadge status={s.status} late={!!s.lateAlertAt} notPickedUp={!!s.notPickedUpAt} /> },
            ]}
          />
        )}
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 p-3 text-sm dark:border-slate-800">
            <span className="text-slate-500">Page {data.page} of {data.pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Back</Button>
              <Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>
      {openId && <ShipmentPanel id={openId} onClose={close} onChanged={() => mutate()} />}
    </div>
  );
}
