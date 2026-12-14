"use client";
import { useState } from "react";
import useSWR from "swr";
import { Inbox } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { Badge, Button, Empty, Field, Modal, PageHeader, Skeleton, Tabs, Textarea, useToast } from "@/components/ui";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";

const TYPE: Record<string, { label: string; color: any }> = { REFUND: { label: "Refund", color: "amber" }, RETURN: { label: "Return", color: "purple" }, NOT_PICKED_UP: { label: "Not picked up", color: "red" } };

export default function RequestsPage() {
  const [tab, setTab] = useState<"WAITING" | "">("WAITING");
  const { data, mutate } = useSWR(`/requests?status=${tab}`, fetcher);
  const { date } = useApp();
  const [answer, setAnswer] = useState<any>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Refunds and returns" sub="The branch asks. The owner says yes or no, one case at a time. Items not picked up also come here." />
      <Tabs tabs={[{ key: "WAITING" as const, label: "Waiting for the owner" }, { key: "" as const, label: "All" }]} value={tab} onChange={setTab} />
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        {!data ? <Skeleton /> : data.requests.length === 0 ? <Empty icon={<Inbox className="h-8 w-8" />} title="Nothing waiting" /> : data.requests.map((r: any) => (
          <div key={r.id} className="flex flex-wrap items-start gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge color={TYPE[r.type].color}>{TYPE[r.type].label}</Badge>
                <button onClick={() => setOpenId(r.shipment.id)} className="font-mono font-semibold hover:underline">{r.shipment.code}</button>
                <StatusBadge status={r.shipment.status} />
                {r.amount != null && <span className="text-sm font-semibold">{formatMoney(r.amount, r.shipment.currency)}</span>}
              </div>
              <div className="mt-1 text-sm">{r.reason}</div>
              <div className="mt-1 text-xs text-slate-500">{r.branchName} · asked by {r.askedByName} · {date(r.createdAt, true)} · Sender: {r.shipment.sender.name} {r.shipment.sender.phone} · Receiver: {r.shipment.receiver.name} {r.shipment.receiver.phone}</div>
              {r.status !== "WAITING" && <div className="mt-1 text-xs"><Badge color={r.status === "YES" ? "green" : "red"}>{r.type === "NOT_PICKED_UP" ? (r.decision === "RETURN" ? "Return it" : "Keep it") : r.status === "YES" ? "Yes" : "No"}</Badge> <span className="text-slate-500">by {r.answeredBy} {r.answerNote && `— ${r.answerNote}`}</span></div>}
            </div>
            {r.status === "WAITING" && data.canDecide && <Button size="sm" onClick={() => setAnswer(r)}>Answer</Button>}
            {r.status === "WAITING" && !data.canDecide && <Badge>Waiting</Badge>}
          </div>
        ))}
      </div>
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
