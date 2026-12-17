"use client";
import { use, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft, Printer, Plane, PackageCheck, Plus, X, Check, AlertTriangle } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { BATCH_STATUS } from "@/lib/status";
import { Alert, Badge, Button, Checkbox, Confirm, Field, Input, Modal, PageHeader, Select, Skeleton, clsx, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import { PickDriver } from "@/modules/drivers/pick";

const STEPS = ["AT_BRANCH", "AT_AIRPORT", "ARRIVED", "DONE"];

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, mutate } = useSWR(`/batches/${id}`, fetcher);
  const { date, on } = useApp();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [move, setMove] = useState<null | "AT_AIRPORT">(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editCost, setEditCost] = useState(false);
  const [pick, setPick] = useState<null | "OUT" | "IN">(null);
  if (!data) return <Skeleton rows={8} />;
  const { batch: b, shipments, canManage, canSeeCost } = data;
  const stepIdx = STEPS.indexOf(b.status);
  const boxes = shipments.flatMap((s: any) => s.boxes);
  const outN = boxes.filter((x: any) => x.airportOutAt).length;
  const inN = boxes.filter((x: any) => x.branchInAt).length;
  const missing = b.status === "ARRIVED" || b.status === "DONE" ? shipments.flatMap((s: any) => s.boxes.filter((x: any) => !x.branchInAt).map((x: any) => ({ code: s.code, n: x.number, d: x.description, branch: s.destBranch.name }))) : [];

  const doMove = async () => {
    setBusy(true);
    try { await api(`/batches/${id}/status`, { body: { to: move } }); toast.ok("Batch step changed."); setMove(null); mutate(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const remove = async (sid: string) => {
    try { const r = await api<{ message?: string }>(`/batches/${id}/items`, { body: { remove: [sid] } }); if (r.message) toast.error(r.message); mutate(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div>
      <Link href="/batches" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand"><ArrowLeft className="h-4 w-4" /> Flight batches</Link>
      <PageHeader
        title={<span className="flex items-center gap-2"><span className="font-mono">{b.code}</span><Badge color={BATCH_STATUS[b.status].color}>{BATCH_STATUS[b.status].label}</Badge></span>}
        sub={`${b.branch.name} → ${b.toCity.name} · made by ${b.createdByName} · ${date(b.createdAt, true)}`}
        actions={<>
          <a href={`/print/batch/${b.id}`} target="_blank" rel="noreferrer"><Button variant="secondary" icon={<Printer className="h-4 w-4" />}>Print item list</Button></a>
          {canManage && b.status === "AT_BRANCH" && <Button icon={<PackageCheck className="h-4 w-4" />} onClick={() => setMove("AT_AIRPORT")}>Given to airline</Button>}
        </>}
      />

      {/* Steps */}
      <div className="card mb-4 p-4">
        <div className="flex items-center">
          {STEPS.map((s, i) => (
            <div key={s} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span className={clsx("grid h-8 w-8 place-items-center rounded-full text-xs font-bold", i <= stepIdx ? "bg-brand text-white" : "bg-slate-200 text-slate-500 dark:bg-slate-700")}>{i < stepIdx || b.status === "DONE" ? <Check className="h-4 w-4" /> : i + 1}</span>
                <span className={clsx("whitespace-nowrap text-[11px]", i <= stepIdx ? "font-medium" : "text-slate-500")}>{BATCH_STATUS[s].label}</span>
              </div>
              {i < STEPS.length - 1 && <div className={clsx("mx-1 mb-5 h-0.5 flex-1", i < stepIdx ? "bg-brand" : "bg-slate-200 dark:bg-slate-700")} />}
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div><div className="text-xs text-slate-500">Flight</div><div className="font-medium">{b.flightNumber || "—"}</div></div>
          <div><div className="text-xs text-slate-500">Air waybill</div><div className="font-medium">{b.awbNumber || "—"}</div></div>
          {canSeeCost && <div><div className="text-xs text-slate-500">Airline cost</div><div className="font-medium">{b.airlineCost != null ? `${b.airlineCost} ${b.costCurrency ?? ""}` : "—"} {canManage && <button onClick={() => setEditCost(true)} className="ml-1 text-xs text-brand hover:underline">change</button>}</div></div>}
          <div><div className="text-xs text-slate-500">Boxes</div><div className="font-medium">{boxes.length} · out {outN} · in {inN}</div></div>
        </div>
        {on("drivers") && (
          <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-4 dark:border-slate-800">
            <div><div className="text-xs text-slate-500">Driver to the airport</div><div className="font-medium">{b.driverOutName ?? "—"} {canManage && b.status === "AT_BRANCH" && <button onClick={() => setPick("OUT")} className="ml-1 text-xs text-brand hover:underline">change</button>}</div></div>
            <div><div className="text-xs text-slate-500">Driver from the airport</div><div className="font-medium">{b.driverInName ?? "—"} {data.canPickInDriver && b.status !== "DONE" && <button onClick={() => setPick("IN")} className="ml-1 text-xs text-brand hover:underline">change</button>}</div></div>
            {b.awbPhotoUrl && <div><div className="text-xs text-slate-500">Waybill photo</div><a href={b.awbPhotoUrl} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">Open photo</a></div>}
          </div>
        )}
      </div>

      {missing.length > 0 && (
        <Alert kind="warn" className="mb-4">
          <div className="font-medium">{missing.length} box(es) not scanned in at the pickup branch yet:</div>
          <div className="mt-1 flex flex-wrap gap-1">{missing.slice(0, 30).map((m: any) => <Badge key={m.code + m.n} color="amber"><span className="font-mono">{m.code}-{m.n}</span></Badge>)}</div>
        </Alert>
      )}

      <DataTable
        id="batch-items"
        rows={shipments}
        search={{ placeholder: "Search items" }}
        top={<div className="border-b border-slate-200 px-3 pt-3 font-semibold dark:border-slate-800">Items ({shipments.length})<div className="h-3" /></div>}
        actions={canManage && b.status === "AT_BRANCH" && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>Add items ({data.available.length} waiting)</Button>}
        onRowClick={(s: any) => setOpenId(s.id)}
        empty={<div className="p-8 text-center text-sm text-slate-500">No items yet. Press &quot;Add items&quot;.</div>}
        columns={[
          { key: "code", label: "Code", mobile: "title", canHide: false, sort: (s: any) => s.code, text: (s: any) => `${s.code} ${s.destBranch.name}`, render: (s: any) => <span className="whitespace-nowrap font-mono font-semibold text-brand">{s.code}</span> },
          { key: "dest", label: "Pickup branch", sort: (s: any) => s.destBranch.name, render: (s: any) => s.destBranch.name },
          { key: "boxes", label: "Boxes", sort: (s: any) => s.boxes.length, render: (s: any) => s.boxes.length },
          { key: "scans", label: "Scans (out / airport / branch)", render: (s: any) => (
            <div className="flex gap-1">{s.boxes.map((x: any) => (
              <span key={x.number} title={`Box ${s.code}-${x.number}: given to airline, collected at airport, at branch (green = done)`} className="flex gap-0.5 rounded border border-slate-200 px-1 py-0.5 dark:border-slate-700">
                {[x.airportOutAt, x.airportInAt, x.branchInAt].map((t, i) => <span key={i} className={clsx("h-2 w-2 rounded-full", t ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600")} />)}
              </span>
            ))}</div>
          ) },
          { key: "status", label: "Status", mobile: "sub", sort: (s: any) => s.status, render: (s: any) => <StatusBadge status={s.status} /> },
          { key: "act", label: "", className: "text-right", render: (s: any) => canManage && b.status === "AT_BRANCH" && <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); remove(s.id); }} icon={<X className="h-3.5 w-3.5" />}>Take out</Button> },
        ]}
      />
      {pick && <PickDriver batchId={b.id} side={pick} cityId={pick === "OUT" ? b.branch.cityId : b.toCityId} current={pick === "OUT" ? b.driverOutId : b.driverInId} onClose={() => setPick(null)} onSaved={() => { setPick(null); mutate(); }} />}
      {adding && <AddItems batchId={id} available={data.available} onClose={() => setAdding(false)} onDone={() => { setAdding(false); mutate(); }} />}
      <Confirm open={!!move} title="Given to the airline?" text={`All ${shipments.length} items will show "At airport". The pickup branch will see them coming. ${outN < boxes.length ? `Only ${outN} of ${boxes.length} boxes were scanned. The rest will be marked as given too.` : ""}`} yes="Yes" loading={busy} onNo={() => setMove(null)} onYes={doMove} />
      {editCost && <CostModal b={b} onClose={() => setEditCost(false)} onSaved={() => { setEditCost(false); mutate(); }} />}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} onChanged={() => mutate()} />}
    </div>
  );
}

function AddItems({ batchId, available, onClose, onDone }: { batchId: string; available: any[]; onClose: () => void; onDone: () => void }) {
  const [sel, setSel] = useState<Set<string>>(new Set(available.map((a) => a.id)));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { date } = useApp();
  return (
    <Modal open onClose={onClose} title="Add items to the batch" wide footer={<Button loading={busy} disabled={!sel.size} onClick={async () => { setBusy(true); try { const r = await api(`/batches/${batchId}/items`, { body: { add: [...sel] } }); toast.ok(`${r.added} item(s) added.`); onDone(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); } }}>Add {sel.size} item(s)</Button>}>
      {available.length === 0 ? <p className="text-sm text-slate-500">No saved items are waiting for this city.</p> : (
        <div className="space-y-1">
          <Checkbox label={<b>All ({available.length})</b>} checked={sel.size === available.length} onChange={(v) => setSel(new Set(v ? available.map((a) => a.id) : []))} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {available.map((a) => (
              <div key={a.id} className="py-2">
                <Checkbox checked={sel.has(a.id)} onChange={(v) => { const s = new Set(sel); if (v) s.add(a.id); else s.delete(a.id); setSel(s); }} label={<span className="flex gap-3"><span className="font-mono font-semibold">{a.code}</span><span>{a.destBranch.name}</span><span className="text-slate-500">{a._count.boxes} box(es) · {date(a.createdAt, true)}</span></span>} />
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function CostModal({ b, onClose, onSaved }: { b: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ flightNumber: b.flightNumber, awbNumber: b.awbNumber, airlineCost: b.airlineCost ?? "", costCurrency: b.costCurrency ?? b.branch.city.country.currencies[0] });
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title="Flight details and airline cost" footer={<Button onClick={async () => { try { await api(`/batches/${b.id}`, { method: "PATCH", body: { ...f, airlineCost: f.airlineCost === "" ? null : Number(f.airlineCost) } }); toast.ok("Saved."); onSaved(); } catch (e: any) { toast.error(e.message); } }}>Save</Button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Flight number"><Input value={f.flightNumber} onChange={(e) => setF({ ...f, flightNumber: e.target.value.toUpperCase() })} /></Field>
        <Field label="Air waybill number"><Input value={f.awbNumber} onChange={(e) => setF({ ...f, awbNumber: e.target.value })} /></Field>
        <Field label="What the airline charged" hint="Used to see profit per route."><Input inputMode="decimal" value={f.airlineCost} onChange={(e) => setF({ ...f, airlineCost: e.target.value })} /></Field>
        <Field label="Money type"><Select value={f.costCurrency} onChange={(e) => setF({ ...f, costCurrency: e.target.value })}>{b.branch.city.country.currencies.map((c: string) => <option key={c}>{c}</option>)}</Select></Field>
      </div>
    </Modal>
  );
}
