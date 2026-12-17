"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { Boxes, Plus, Trash2, Send, HandHelping, PackageCheck } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Checkbox, Empty, Field, Input, Modal, PageHeader, Select, Tabs, Textarea, clsx, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";

type Tab = "counts" | "sends" | "asks" | "history" | "list";
type Line = { itemId: string; qty: number; got?: number; name?: string; unit?: string };

const MOVE: Record<string, { label: string; color: any }> = {
  GOT: { label: "Got from owner", color: "green" },
  USED: { label: "Used for shipment", color: "blue" },
  TAKEN_OUT: { label: "Taken out", color: "amber" },
  COUNTED: { label: "Counted again", color: "purple" },
};
const SEND: Record<string, { label: string; color: any }> = { ON_THE_WAY: { label: "On the way", color: "amber" }, GOT: { label: "Got them", color: "green" }, CANCELLED: { label: "Cancelled", color: "gray" } };
const ASK: Record<string, { label: string; color: any }> = { WAITING: { label: "Waiting for owner", color: "amber" }, SENT: { label: "Owner sent them", color: "green" }, NO: { label: "Owner said no", color: "red" } };

/** Load every supplies list again (counts, sends, asks, history) after a change. */
function useRefresh() {
  const { mutate } = useSWRConfig();
  return () => mutate((k: unknown) => typeof k === "string" && k.startsWith("/supplies"));
}

const linesText = (lines: Line[], field: "qty" | "got" = "qty") => lines.map((l) => `${l[field] ?? l.qty} ${l.name}`).join(", ");

export default function SuppliesPage() {
  const { user, can } = useApp();
  const sp = useSearchParams();
  const [tab, setTab] = useState<Tab>((sp.get("tab") as Tab) || "counts");
  // People who see all branches pick one branch, or "" = all branches.
  const [branchId, setBranchId] = useState(user.allBranches ? "" : user.branchId ?? "");
  const [give, setGive] = useState<null | { branchId?: string; askId?: string; lines?: Line[] }>(null);
  const [ask, setAsk] = useState(false);
  const tabs: { key: Tab; label: string }[] = [
    { key: "counts", label: "How many we have" },
    { key: "sends", label: "Sent by the owner" },
    ...(can("supplies.ask") || can("supplies.send") ? [{ key: "asks" as Tab, label: "Asks" }] : []),
    { key: "history", label: "History" },
    ...(can("supplies.items") ? [{ key: "list" as Tab, label: "Supply list" }] : []),
  ];
  const { data: br } = useSWR(user.allBranches ? "/branches" : null, fetcher);
  return (
    <div>
      <PageHeader
        title="Branch supplies"
        sub="Bags, tape and other things each branch needs. The owner gives them. The branch says when they come. Shipments use them."
        actions={<div className="flex flex-wrap gap-2">
          {can("supplies.send") && <Button icon={<Send className="h-4 w-4" />} onClick={() => setGive({ branchId: branchId || undefined })}>Give supplies to a branch</Button>}
          {can("supplies.ask") && !!user.branchId && <Button variant="secondary" icon={<HandHelping className="h-4 w-4" />} onClick={() => setAsk(true)}>Ask the owner for supplies</Button>}
        </div>}
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {user.allBranches && tab !== "list" && (
        <div className="mb-3 max-w-xs">
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {(br?.branches ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        </div>
      )}
      {tab === "counts" && <Counts branchId={branchId} onPick={setBranchId} />}
      {tab === "sends" && <Sends branchId={branchId} />}
      {tab === "asks" && <Asks branchId={branchId} onGive={(a) => setGive({ branchId: a.branchId, askId: a.id, lines: a.lines })} />}
      {tab === "history" && <History branchId={branchId} />}
      {tab === "list" && <SupplyList />}
      {give && <GiveModal start={give} onClose={() => setGive(null)} />}
      {ask && <AskModal onClose={() => setAsk(false)} />}
    </div>
  );
}

// ---------- How many we have ----------

function Counts({ branchId, onPick }: { branchId: string; onPick: (id: string) => void }) {
  const { user, can } = useApp();
  const { data } = useSWR(`/supplies${branchId ? `?branchId=${branchId}` : ""}`, fetcher);
  const mutate = useRefresh();
  const [change, setChange] = useState<null | { item: any; kind: "COUNTED" | "TAKEN_OUT"; count: number }>(null);
  const items: any[] = data?.items ?? [];
  const tone = (n: number, low: number) => (n < 0 ? "text-red-600 font-bold" : n < low ? "text-amber-600 font-semibold" : "");
  const empty = <Empty icon={<Boxes className="h-8 w-8" />} title="No supplies yet" text={can("supplies.items") ? "Open the Supply list tab and add bags, tape and other things." : "The owner has not made the supply list yet."} />;
  if (data && !items.length) return empty;
  const waiting = data && (data.waitingSends > 0 || data.waitingAsks > 0) && (
    <Alert kind="info" className="mb-3">
      {data.waitingSends > 0 && <span>{data.waitingSends} delivery(ies) on the way. Open "Sent by the owner" and press "We got them" when they come. </span>}
      {data.waitingAsks > 0 && <span>{data.waitingAsks} ask(s) waiting for the owner.</span>}
    </Alert>
  );

  // All branches: one row per branch, one column per supply.
  if (user.allBranches && !branchId) {
    return (
      <>
        {waiting}
        <DataTable
          id="supplies-all"
          rows={data?.branches}
          search={{ placeholder: "Branch or city" }}
          empty={empty}
          columns={[
            { key: "branch", label: "Branch", mobile: "title", canHide: false, sort: (r: any) => r.name, text: (r: any) => `${r.name} ${r.cityName}`, render: (r: any) => <button className="text-left font-semibold text-brand hover:underline" onClick={() => onPick(r.id)}>{r.name}<span className="block text-xs font-normal text-slate-500">{r.cityName}</span></button> },
            ...items.map((i) => ({ key: i.id, label: i.name, sort: (r: any) => r.counts[i.id], render: (r: any) => <span className={tone(r.counts[i.id], i.lowAt)}>{r.counts[i.id]}</span> })),
          ]}
        />
        <p className="mt-2 text-xs text-slate-500">Orange = low (under the alert number). Red = below 0, please count again. Click a branch to see more.</p>
      </>
    );
  }

  const b = data?.branches?.[0];
  const rows = b ? items.map((i) => ({ ...i, count: b.counts[i.id] })) : undefined;
  return (
    <>
      {waiting}
      <DataTable
        id="supplies-branch"
        rows={rows}
        search={{ placeholder: "Supply name" }}
        empty={empty}
        columns={[
          { key: "name", label: "Supply", mobile: "title", canHide: false, sort: (r: any) => r.name, text: (r: any) => r.name, render: (r: any) => <span className="font-semibold">{r.name}</span> },
          { key: "count", label: "We have", mobile: "sub", sort: (r: any) => r.count, render: (r: any) => <span className={clsx("text-lg", tone(r.count, r.lowAt))}>{r.count} <span className="text-xs font-normal text-slate-500">{r.unit}</span></span> },
          { key: "low", label: "Alert under", sort: (r: any) => r.lowAt, render: (r: any) => r.lowAt },
          { key: "state", label: "State", render: (r: any) => r.count < 0 ? <Badge color="red">Wrong count</Badge> : r.count < r.lowAt ? <Badge color="amber">Low</Badge> : <Badge color="green">OK</Badge> },
          ...(can("supplies.change") ? [{ key: "do", label: "", render: (r: any) => (
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setChange({ item: r, kind: "COUNTED", count: r.count })}>Count again</Button>
              <Button size="sm" variant="secondary" onClick={() => setChange({ item: r, kind: "TAKEN_OUT", count: r.count })}>Take out</Button>
            </div>
          ) }] : []),
        ]}
      />
      {change && b && <ChangeModal branchId={b.id} branchName={b.name} {...change} onClose={() => setChange(null)} onDone={() => { setChange(null); mutate(); }} />}
    </>
  );
}

function ChangeModal({ branchId, branchName, item, kind, count, onClose, onDone }: { branchId: string; branchName: string; item: any; kind: "COUNTED" | "TAKEN_OUT"; count: number; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState(kind === "COUNTED" ? String(Math.max(0, count)) : "");
  const [reason, setReason] = useState(kind === "COUNTED" ? "We counted them" : "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/change", { body: { branchId, itemId: item.id, kind, qty: Number(qty), reason } });
      toast.ok("Saved.");
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`${kind === "COUNTED" ? "Count again" : "Take out"}: ${item.name}`} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save} disabled={qty === ""}>Save</Button></>}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{branchName} has <b>{count}</b> now (the system count).</p>
      <div className="grid gap-3">
        <Field label={kind === "COUNTED" ? "How many do you really have?" : "How many do you take out?"}><Input inputMode="numeric" autoFocus value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} /></Field>
        <Field label="Reason" hint={kind === "TAKEN_OUT" ? "For example: broken, lost, used for something else." : undefined}><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

// ---------- Sent by the owner ----------

function Sends({ branchId }: { branchId: string }) {
  const { date } = useApp();
  const { data } = useSWR(`/supplies/sends${branchId ? `?branchId=${branchId}` : ""}`, fetcher);
  const mutate = useRefresh();
  const [got, setGot] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const cancel = async (id: string) => {
    setBusy(true);
    try { await api(`/supplies/sends/${id}/cancel`, { body: {} }); toast.ok("Cancelled."); mutate(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <DataTable
        id="supplies-sends"
        rows={data?.sends}
        search={{ placeholder: "Branch, supply or person" }}
        empty={<Empty icon={<Send className="h-8 w-8" />} title="Nothing sent yet" />}
        columns={[
          { key: "when", label: "Sent", mobile: "sub", sort: (r: any) => r.sentAt, render: (r: any) => <span className="whitespace-nowrap">{date(r.sentAt, true)}</span> },
          { key: "branch", label: "To branch", mobile: "title", canHide: false, sort: (r: any) => r.branchName, text: (r: any) => `${r.branchName} ${linesText(r.lines)} ${r.sentByName} ${r.gotByName ?? ""}`, render: (r: any) => <span className="font-semibold">{r.branchName}</span> },
          { key: "what", label: "What", render: (r: any) => <span className="block min-w-48 whitespace-normal">{linesText(r.lines)}</span> },
          { key: "state", label: "State", sort: (r: any) => r.status, render: (r: any) => <Badge color={SEND[r.status]?.color}>{SEND[r.status]?.label ?? r.status}</Badge> },
          { key: "who", label: "Who", render: (r: any) => <span className="text-xs">By {r.sentByName}{r.gotByName && <><br />Got by {r.gotByName}, {date(r.gotAt, true)}</>}{r.note && <><br /><span className="text-slate-500">{r.note}</span></>}{r.gotNote && <><br /><span className="text-amber-600">{r.gotNote}</span></>}</span> },
          { key: "do", label: "", render: (r: any) => r.status !== "ON_THE_WAY" ? (r.status === "GOT" && r.lines.some((l: Line) => l.got !== l.qty) ? <span className="text-xs text-amber-600">Got: {linesText(r.lines, "got")}</span> : null) : (
            <div className="flex justify-end gap-2">
              {data.canReceive && <Button size="sm" variant="success" icon={<PackageCheck className="h-4 w-4" />} onClick={() => setGot(r)}>We got them</Button>}
              {data.canSend && <Button size="sm" variant="secondary" loading={busy} onClick={() => cancel(r.id)}>Cancel</Button>}
            </div>
          ) },
        ]}
      />
      {got && <GotModal send={got} onClose={() => setGot(null)} onDone={() => { setGot(null); mutate(); }} />}
    </>
  );
}

function GotModal({ send, onClose, onDone }: { send: any; onClose: () => void; onDone: () => void }) {
  const [got, setGot] = useState<Record<string, string>>(Object.fromEntries(send.lines.map((l: Line) => [l.itemId, String(l.qty)])));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const different = send.lines.some((l: Line) => Number(got[l.itemId] || 0) !== l.qty);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/supplies/sends/${send.id}/got`, { body: { got: send.lines.map((l: Line) => ({ itemId: l.itemId, qty: Number(got[l.itemId] || 0) })), note } });
      toast.ok("Saved. Your counts went up.");
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="We got the supplies" footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button variant="success" loading={busy} onClick={save}>Save</Button></>}>
      <p className="mb-3 text-sm">Count what came. If a number is different, change it and write why.</p>
      <div className="space-y-2">
        {send.lines.map((l: Line) => (
          <div key={l.itemId} className="grid grid-cols-[1fr_100px] items-center gap-2">
            <span className="text-sm">{l.name} <span className="text-xs text-slate-500">(sent {l.qty})</span></span>
            <Input aria-label={`${l.name} we got`} inputMode="numeric" value={got[l.itemId]} onChange={(e) => setGot({ ...got, [l.itemId]: e.target.value.replace(/\D/g, "") })} />
          </div>
        ))}
      </div>
      <Field label={different ? "Why are the numbers different? (needed)" : "Note (optional)"} className="mt-3"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

// ---------- Asks ----------

function Asks({ branchId, onGive }: { branchId: string; onGive: (a: any) => void }) {
  const { date } = useApp();
  const [status, setStatus] = useState("WAITING");
  const mutate = useRefresh();
  const { data } = useSWR(`/supplies/asks?${new URLSearchParams({ ...(branchId ? { branchId } : {}), ...(status ? { status } : {}) })}`, fetcher);
  const [no, setNo] = useState<any>(null);
  return (
    <>
      <DataTable
        id="supplies-asks"
        rows={data?.asks}
        search={{ placeholder: "Branch, supply or person" }}
        filters={<Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="State"><option value="">All</option>{Object.entries(ASK).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}
        activeFilters={status ? 1 : 0}
        onClearFilters={() => setStatus("")}
        empty={<Empty icon={<HandHelping className="h-8 w-8" />} title="No asks" />}
        columns={[
          { key: "when", label: "Asked", mobile: "sub", sort: (r: any) => r.createdAt, render: (r: any) => <span className="whitespace-nowrap">{date(r.createdAt, true)}</span> },
          { key: "branch", label: "Branch", mobile: "title", canHide: false, sort: (r: any) => r.branchName, text: (r: any) => `${r.branchName} ${linesText(r.lines)} ${r.askedByName} ${r.note}`, render: (r: any) => <span className="font-semibold">{r.branchName}<span className="block text-xs font-normal text-slate-500">{r.askedByName}</span></span> },
          { key: "what", label: "What", render: (r: any) => <span className="block min-w-48 whitespace-normal">{linesText(r.lines)}{r.note && <span className="block text-xs text-slate-500">{r.note}</span>}</span> },
          { key: "state", label: "State", sort: (r: any) => r.status, render: (r: any) => <span className="text-xs"><Badge color={ASK[r.status]?.color}>{ASK[r.status]?.label ?? r.status}</Badge>{r.answerNote && <span className="block text-slate-500">{r.answerNote}</span>}</span> },
          { key: "do", label: "", render: (r: any) => r.status === "WAITING" && data.canAnswer ? (
            <div className="flex justify-end gap-2">
              <Button size="sm" onClick={() => onGive(r)}>Give these</Button>
              <Button size="sm" variant="secondary" onClick={() => setNo(r)}>Say no</Button>
            </div>
          ) : null },
        ]}
      />
      {no && <NoModal ask={no} onClose={() => setNo(null)} onDone={() => { setNo(null); mutate(); }} />}
    </>
  );
}

function NoModal({ ask, onClose, onDone }: { ask: any; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try { await api(`/supplies/asks/${ask.id}`, { body: { note } }); toast.ok("Saved. The branch was told."); onDone(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`Say no to ${ask.branchName}`} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button variant="danger" loading={busy} onClick={save}>Say no</Button></>}>
      <p className="mb-3 text-sm">They asked for: {linesText(ask.lines)}</p>
      <Field label="Why not? (the branch sees this)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

// ---------- Give and ask (a list of supplies and numbers) ----------

function LinesEditor({ lines, onChange, items }: { lines: { itemId: string; qty: string }[]; onChange: (l: { itemId: string; qty: string }[]) => void; items: any[] }) {
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div key={i} className="grid grid-cols-[1fr_100px_auto] items-end gap-2">
          <Field label={i === 0 ? "Supply" : undefined}><Select aria-label="Supply" value={l.itemId} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, itemId: e.target.value } : x)))}>
            {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>)}
          </Select></Field>
          <Field label={i === 0 ? "How many" : undefined}><Input aria-label="How many" inputMode="numeric" value={l.qty} onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)))} /></Field>
          <Button variant="ghost" aria-label="Remove" icon={<Trash2 className="h-4 w-4" />} disabled={lines.length < 2} onClick={() => onChange(lines.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => onChange([...lines, { itemId: items[0]?.id ?? "", qty: "" }])}>Add another</Button>
    </div>
  );
}

function useActiveItems() {
  const { data } = useSWR("/supplies/items", fetcher);
  return (data?.items ?? []).filter((i: any) => i.active);
}

function GiveModal({ start, onClose }: { start: { branchId?: string; askId?: string; lines?: Line[] }; onClose: () => void }) {
  const items = useActiveItems();
  const { data: br } = useSWR("/branches", fetcher);
  const [branchId, setBranchId] = useState(start.branchId ?? "");
  const [lines, setLines] = useState<{ itemId: string; qty: string }[]>(start.lines?.map((l) => ({ itemId: l.itemId, qty: String(l.qty) })) ?? []);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const mutate = useRefresh();
  useEffect(() => { if (!lines.length && items.length) setLines([{ itemId: items[0].id, qty: "" }]); }, [items, lines.length]);
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/sends", { body: { branchId, askId: start.askId, note, lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })) } });
      toast.ok("Saved. The branch will press \"We got them\" when they come.");
      await mutate();
      onClose();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={start.askId ? "Give what the branch asked for" : "Give supplies to a branch"} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save} disabled={!branchId}>Send</Button></>}>
      {!items.length ? <Alert kind="warn">The supply list is empty. Add supplies first (Supply list tab).</Alert> : (
        <div className="space-y-3">
          <Field label="To branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} disabled={!!start.askId}>
              <option value="">— Pick branch —</option>
              {(br?.branches ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <LinesEditor lines={lines} onChange={setLines} items={items} />
          <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <p className="text-xs text-slate-500">The branch count goes up only when the branch says &quot;We got them&quot;.</p>
        </div>
      )}
    </Modal>
  );
}

function AskModal({ onClose }: { onClose: () => void }) {
  const items = useActiveItems();
  const [lines, setLines] = useState<{ itemId: string; qty: string }[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const mutate = useRefresh();
  useEffect(() => { if (!lines.length && items.length) setLines([{ itemId: items[0].id, qty: "" }]); }, [items, lines.length]);
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/asks", { body: { note, lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })) } });
      toast.ok("Sent to the owner.");
      await mutate();
      onClose();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Ask the owner for supplies" footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save}>Send to the owner</Button></>}>
      {!items.length ? <Alert kind="warn">The owner has not made the supply list yet.</Alert> : (
        <div className="space-y-3">
          <LinesEditor lines={lines} onChange={setLines} items={items} />
          <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
      )}
    </Modal>
  );
}

// ---------- History ----------

function History({ branchId }: { branchId: string }) {
  const { date } = useApp();
  const { data } = useSWR(`/supplies/moves${branchId ? `?branchId=${branchId}` : ""}`, fetcher);
  return (
    <DataTable
      id="supplies-history"
      rows={data?.moves}
      search={{ placeholder: "Supply, branch, person or code" }}
      empty={<Empty icon={<Boxes className="h-8 w-8" />} title="No changes yet" />}
      columns={[
        { key: "when", label: "When", mobile: "sub", sort: (r: any) => r.at, render: (r: any) => <span className="whitespace-nowrap">{date(r.at, true)}</span> },
        { key: "item", label: "Supply", mobile: "title", canHide: false, sort: (r: any) => r.item.name, text: (r: any) => `${r.item.name} ${r.branchName} ${r.userName} ${r.reason} ${r.shipmentCode ?? ""}`, render: (r: any) => <span className="font-semibold">{r.item.name}</span> },
        { key: "branch", label: "Branch", sort: (r: any) => r.branchName, render: (r: any) => r.branchName },
        { key: "kind", label: "What happened", render: (r: any) => <Badge color={MOVE[r.kind]?.color}>{MOVE[r.kind]?.label ?? r.kind}</Badge> },
        { key: "qty", label: "Change", sort: (r: any) => r.qty, render: (r: any) => <span className={clsx("font-semibold", r.qty < 0 ? "text-red-600" : "text-emerald-600")}>{r.qty > 0 ? `+${r.qty}` : r.qty}</span> },
        { key: "after", label: "Count after", render: (r: any) => r.countAfter },
        { key: "why", label: "Why", render: (r: any) => <span className="text-xs">{r.shipmentCode ? <span className="font-mono">{r.shipmentCode}</span> : r.reason}</span> },
        { key: "who", label: "Who", render: (r: any) => <span className="text-xs">{r.userName}</span> },
      ]}
    />
  );
}

// ---------- Supply list (owner) ----------

function SupplyList() {
  const { data } = useSWR("/supplies/items", fetcher);
  const mutate = useRefresh();
  const [edit, setEdit] = useState<any>(null);
  return (
    <>
      <DataTable
        id="supplies-list"
        rows={data?.items}
        search={{ placeholder: "Supply name" }}
        actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({})}>Add supply</Button>}
        empty={<Empty icon={<Boxes className="h-8 w-8" />} title="No supplies yet" text="Add the things each branch needs, like big bags, small bags, tape." action={<Button onClick={() => setEdit({})}>Add supply</Button>} />}
        columns={[
          { key: "name", label: "Name", mobile: "title", canHide: false, sort: (r: any) => r.name, text: (r: any) => r.name, render: (r: any) => <span className="font-semibold">{r.name}</span> },
          { key: "unit", label: "Unit", render: (r: any) => r.unit },
          { key: "low", label: "Alert when under", sort: (r: any) => r.lowAt, render: (r: any) => r.lowAt },
          { key: "active", label: "In use", render: (r: any) => (r.active ? <Badge color="green">Yes</Badge> : <Badge>No</Badge>) },
          { key: "do", label: "", render: (r: any) => <Button size="sm" variant="secondary" onClick={() => setEdit(r)}>Change</Button> },
        ]}
      />
      {edit && <ItemModal item={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); mutate(); }} />}
    </>
  );
}

function ItemModal({ item, onClose, onDone }: { item: any; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(item.name ?? "");
  const [unit, setUnit] = useState(item.unit ?? "piece");
  const [lowAt, setLowAt] = useState(String(item.lowAt ?? 20));
  const [active, setActive] = useState(item.active ?? true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      const body = { name, unit, lowAt: Number(lowAt), active };
      if (item.id) await api(`/supplies/items/${item.id}`, { method: "PATCH", body });
      else await api("/supplies/items", { body });
      toast.ok("Saved.");
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={item.id ? `Change ${item.name}` : "Add supply"} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save}>Save</Button></>}>
      <div className="grid gap-3">
        <Field label="Name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Big bag" /></Field>
        <Field label="Unit" hint="How you count it: piece, roll, pack..."><Input value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
        <Field label="Alert when a branch has less than" hint="The branch manager and the owner get an alert."><Input inputMode="numeric" value={lowAt} onChange={(e) => setLowAt(e.target.value.replace(/\D/g, ""))} /></Field>
        {item.id && <Checkbox checked={active} onChange={setActive} label="In use (turn off to hide it from lists; the history stays)" />}
      </div>
    </Modal>
  );
}
