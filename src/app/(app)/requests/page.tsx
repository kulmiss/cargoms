"use client";
import { useState } from "react";
import useSWR from "swr";
import { Inbox } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { Badge, Button, Empty, Field, Modal, PageHeader, Select, Tabs, Textarea, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";

const TYPE: Record<string, { label: string; color: any }> = { REFUND: { label: "Refund", color: "amber" }, RETURN: { label: "Return", color: "purple" }, NOT_PICKED_UP: { label: "Not picked up", color: "red" } };

export default function RequestsPage() {
  const [tab, setTab] = useState<"WAITING" | "">("WAITING");
  const { data, mutate } = useSWR(`/requests?status=${tab}`, fetcher);
  const { date } = useApp();
  const [answer, setAnswer] = useState<any>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [type, setType] = useState("");
  return (
    <div>
      <PageHeader title="Refunds and returns" sub="The branch asks. The owner says yes or no, one case at a time. Items not picked up also come here." />
      <Tabs tabs={[{ key: "WAITING" as const, label: "Waiting for the owner" }, { key: "" as const, label: "All" }]} value={tab} onChange={setTab} />
      <DataTable
        id="requests"
        rows={data?.requests.filter((r: any) => !type || r.type === type)}
        search={{ placeholder: "Code, name, phone or branch" }}
        filters={<Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Kind"><option value="">All kinds</option>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>}
        activeFilters={type ? 1 : 0}
        onClearFilters={() => setType("")}
        empty={<Empty icon={<Inbox className="h-8 w-8" />} title="Nothing waiting" />}
        columns={[
          { key: "code", label: "Code", mobile: "title", canHide: false, sort: (r: any) => r.shipment.code, text: (r: any) => `${r.shipment.code} ${r.reason} ${r.branchName} ${r.askedByName} ${r.shipment.sender.name} ${r.shipment.sender.phone} ${r.shipment.receiver.name} ${r.shipment.receiver.phone}`, render: (r: any) => <button onClick={() => setOpenId(r.shipment.id)} className="whitespace-nowrap font-mono font-semibold text-brand hover:underline">{r.shipment.code}</button> },
          { key: "type", label: "Kind", mobile: "sub", sort: (r: any) => r.type, render: (r: any) => <Badge color={TYPE[r.type].color}>{TYPE[r.type].label}</Badge> },
          { key: "step", label: "Item step", render: (r: any) => <StatusBadge status={r.shipment.status} /> },
          { key: "amount", label: "Money", sort: (r: any) => r.amount, render: (r: any) => (r.amount != null ? <span className="whitespace-nowrap font-semibold">{formatMoney(r.amount, r.shipment.currency)}</span> : "—") },
          { key: "reason", label: "Reason", render: (r: any) => <span className="block min-w-48 whitespace-normal">{r.reason}</span> },
          { key: "who", label: "Asked by", sort: (r: any) => r.branchName, render: (r: any) => <span className="text-xs"><span className="block">{r.branchName}</span><span className="text-slate-500">{r.askedByName}</span></span> },
          { key: "people", label: "Sender and receiver", hidden: true, render: (r: any) => <span className="text-xs">{r.shipment.sender.name} {r.shipment.sender.phone}<br />{r.shipment.receiver.name} {r.shipment.receiver.phone}</span> },
          { key: "when", label: "Asked", sort: (r: any) => new Date(r.createdAt).getTime(), render: (r: any) => <span className="whitespace-nowrap">{date(r.createdAt, true)}</span> },
          { key: "answer", label: "Answer", sort: (r: any) => r.status, render: (r: any) => r.status === "WAITING" ? (data.canDecide ? <Button size="sm" onClick={() => setAnswer(r)}>Answer</Button> : <Badge dot>Waiting</Badge>) : (
            <span className="text-xs"><Badge color={r.status === "YES" ? "green" : "red"}>{r.type === "NOT_PICKED_UP" ? (r.decision === "RETURN" ? "Return it" : "Keep it") : r.status === "YES" ? "Yes" : "No"}</Badge> <span className="text-slate-500">by {r.answeredBy}{r.answerNote && ` — ${r.answerNote}`}</span></span>
          ) },
        ]}
      />
      {answer && <AnswerModal r={answer} onClose={() => setAnswer(null)} onDone={() => { setAnswer(null); mutate(); }} />}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function AnswerModal({ r, onClose, onDone }: { r: any; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const send = async (answer: "YES" | "NO", decision?: "RETURN" | "KEEP") => {
    setBusy(true);
    try { await api(`/requests/${r.id}`, { body: { answer, decision, note } }); toast.ok("Answer saved. The branch was told."); onDone(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={`${TYPE[r.type].label}: ${r.shipment.code}`} footer={r.type === "NOT_PICKED_UP" ? (
      <><Button variant="secondary" loading={busy} onClick={() => send("YES", "KEEP")}>Keep it at the branch</Button><Button loading={busy} onClick={() => send("YES", "RETURN")}>Return it</Button></>
    ) : (
      <><Button variant="danger" loading={busy} onClick={() => send("NO")}>No</Button><Button variant="success" loading={busy} onClick={() => send("YES")}>Yes</Button></>
    )}>
      <p className="text-sm">{r.reason}</p>
      {r.type === "REFUND" && <p className="mt-2 text-sm">If you say <b>Yes</b>, the branch gives back <b>{formatMoney(r.amount, r.shipment.currency)}</b>. It shows as minus in their money check.</p>}
      <Field label="Note to the branch (optional)" className="mt-3"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}
