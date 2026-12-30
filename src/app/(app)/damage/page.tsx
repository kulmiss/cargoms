"use client";
import { DateBox } from "@/components/date-box";
import { typedNumber, BAD_NUMBER } from "@/lib/money";
import { datesProblem } from "@/lib/dates";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { AlertTriangle } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Tabs,
  Textarea,
  clsx,
  useToast,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import { useAnswerLink } from "@/lib/use-answer-link";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import { DECISION, DecisionBadge, LostBadge } from "@/modules/damage/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as DamageGet } from "@/app/api/v1/damage/route";

type Report = ApiData<typeof DamageGet>["reports"][number];

// All damage reports. Workers see their branch. The owner sees all and decides.
export default function DamagePage() {
  const { user, date, when } = useApp();
  const [tab, setTab] = useAddress<"WAITING" | "ALL">("tab", "WAITING", ["WAITING", "ALL"]);
  const [branchId, setBranchId] = useAddress("branchId", "");
  const [decision, setDecision] = useAddress("answer", "");
  const [from, setFrom] = useAddress("from", "");
  const [to, setTo] = useAddress("to", "");
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  const list = useServerTable<ApiData<typeof DamageGet>>("damage", "/damage", {
    status: tab === "ALL" ? "" : tab,
    branchId,
    decision,
    from,
    to,
  });
  const { data, mutate } = list;
  const [answer, setAnswer] = useState<Report | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  useAnswerLink<ApiData<typeof DamageGet>, Report>("/damage", (d) => d.reports, setAnswer);
  const [photo, setPhoto] = useState<string | null>(null);
  const photos = (r: Report) => (
    <div className="flex shrink-0 gap-1">
      {r.photos.map((u: string, i: number) => (
        <button key={u} onClick={() => setPhoto(u)} aria-label={`See photo ${i + 1} of ${r.shipment.code}`}>
          <img src={u} alt="" loading="lazy" decoding="async" className="h-10 w-10 rounded object-cover" />
        </button>
      ))}
    </div>
  );
  return (
    <div>
      <PageHeader
        title="Damage"
        sub={`Boxes that are damaged or lost. Each report gets an answer: pay the customer, fix it, or no action.${user.allBranches ? "" : " You see your branch only."}`}
      />
      <Tabs
        tabs={[
          { key: "WAITING" as const, label: `Waiting for an answer${data?.waiting ? ` (${data.waiting})` : ""}` },
          { key: "ALL" as const, label: "All" },
        ]}
        value={tab}
        onChange={(v) => {
          setTab(v);
          if (v === "WAITING") setDecision("");
        }}
      />
      <DataTable
        id="damage"
        rows={data?.reports}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Code, name, phone, branch or text" }}
        filters={
          <>
            {user.allBranches && (
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
                <option value="">All branches</option>
                {br?.branches?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}, {b.city.name}
                  </option>
                ))}
              </Select>
            )}
            {tab === "ALL" && (
              <Select value={decision} onChange={(e) => setDecision(e.target.value)} aria-label="Answer">
                <option value="">All answers</option>
                {Object.entries(DECISION).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            )}
            <Field label="From date">
              <DateBox value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To date" error={datesProblem(from, to)}>
              <DateBox value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </>
        }
        activeFilters={(branchId ? 1 : 0) + (decision ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
        onClearFilters={() => {
          setBranchId("");
          setDecision("");
          setFrom("");
          setTo("");
        }}
        empty={
          <Empty
            icon={<AlertTriangle className="h-8 w-8" />}
            title={tab === "WAITING" ? "Nothing waiting" : "No damage reports"}
          />
        }
        short={(r) => ({
          right:
            r.status === "WAITING" && data?.canDecide ? (
              <Button size="sm" onClick={() => setAnswer(r)}>
                Decide
              </Button>
            ) : (
              <DecisionBadge r={r} />
            ),
          line: <span className="whitespace-normal">{r.note}</span>,
          below: (
            <div className="mt-1 flex items-center gap-3">
              {photos(r)}
              <div className="min-w-0 text-xs text-slate-500">
                {r.branchName} · {r.reportedByName} · {when(r.createdAt)}
                {r.status === "DONE" && (
                  <div>
                    Answer by {r.answeredBy}
                    {r.answerNote && ` — ${r.answerNote}`}
                  </div>
                )}
              </div>
            </div>
          ),
        })}
        columns={[
          {
            key: "code",
            label: "Code",
            mobile: "title",
            canHide: false,
            sort: true,
            text: (r) => `${r.shipment.code} ${r.note} ${r.branchName} ${r.reportedByName}`,
            render: (r) => (
              <button
                onClick={() => setOpenId(r.shipment.id)}
                className="tap whitespace-nowrap font-mono font-semibold text-brand hover:underline"
              >
                {r.shipment.code}
              </button>
            ),
          },
          {
            key: "boxes",
            label: "Boxes",
            mobile: "sub",
            render: (r) => (
              <span className="whitespace-nowrap text-sm">
                {r.boxNumbers.length === 1 ? "Box" : "Boxes"} {r.boxNumbers.join(", ")}
                {r.lost && <LostBadge />}
              </span>
            ),
          },
          {
            key: "note",
            label: "What is wrong",
            render: (r) => <span className="whitespace-normal @min-[920px]:block @min-[920px]:min-w-48">{r.note}</span>,
          },
          {
            key: "photos",
            label: "Photos",
            render: photos,
          },
          {
            key: "step",
            label: "Item step now",
            hidden: true,
            render: (r) => <StatusBadge status={r.shipment.status} />,
          },
          {
            key: "branch",
            label: "Reported by",
            render: (r) => (
              <span className="text-xs">
                <span className="block">{r.branchName}</span>
                <span className="text-slate-500">{r.reportedByName}</span>
              </span>
            ),
          },
          {
            key: "when",
            label: "When",
            sort: true,
            render: (r) => (
              <span className="whitespace-nowrap" title={date(r.createdAt, true)}>
                {when(r.createdAt)}
              </span>
            ),
          },
          {
            key: "answer",
            label: "Answer",
            sort: true,
            render: (r) =>
              r.status === "WAITING" && data?.canDecide ? (
                <Button size="sm" onClick={() => setAnswer(r)}>
                  Decide
                </Button>
              ) : (
                <span className="text-xs">
                  <DecisionBadge r={r} />
                  {r.status === "DONE" && (
                    <span className="block text-slate-500">
                      by {r.answeredBy}
                      {r.answerNote && ` — ${r.answerNote}`}
                    </span>
                  )}
                </span>
              ),
          },
        ]}
      />
      {answer && (
        <DecideModal
          r={answer}
          onPhoto={setPhoto}
          onClose={() => setAnswer(null)}
          onOld={() => void mutate()}
          onDone={() => {
            setAnswer(null);
            mutate();
          }}
        />
      )}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} onChanged={() => mutate()} />}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Damage photo" wide>
        {photo && <img src={photo} alt="" className="mx-auto max-h-[70vh] rounded" />}
      </Modal>
    </div>
  );
}

function DecideModal({
  r,
  onClose,
  onDone,
  onOld,
  onPhoto,
}: {
  r: Report;
  onClose: () => void;
  onDone: () => void;
  onOld: () => void;
  onPhoto: (u: string) => void;
}) {
  // A lost box cannot be fixed.
  const answers = Object.entries(DECISION).filter(([k]) => !(r.lost && k === "FIX"));
  const [decision, setDecision] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    if (!decision) return toast.error("Please choose what to do.");
    const money = typedNumber(amount);
    if (decision === "PAY" && Number.isNaN(money)) return toast.error(BAD_NUMBER);
    if (decision === "PAY" && !(Number(money) > 0))
      return toast.error("Please type how much money to give the customer.");
    setBusy(true);
    try {
      await api(`/damage/${r.id}`, {
        body: { decision, amount: decision === "PAY" ? money : undefined, note },
      });
      toast.ok("Answer saved. The branch was told.");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
      onOld(); // a coworker may have answered it already: show the list as it is now
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${r.lost ? "Lost box" : "Damage"}: ${r.shipment.code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save}>
            Save answer
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div>
          <div className="font-mono text-xs font-semibold">
            Box {r.boxNumbers.map((n: number) => `${r.shipment.code}-${n}`).join(", ")}
          </div>
          <p className="mt-1 whitespace-pre-wrap">{r.note}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {r.photos.map((u: string, i: number) => (
              <button key={u} onClick={() => onPhoto(u)} aria-label={`See photo ${i + 1}`}>
                <img src={u} alt="" loading="lazy" decoding="async" className="h-16 w-16 rounded object-cover" />
              </button>
            ))}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {r.branchName} · {r.reportedByName}
          </div>
        </div>
        <div role="radiogroup" aria-label="What do we do?">
          <span className="label">What do we do?</span>
          <div className="grid gap-2 sm:grid-cols-3">
            {answers.map(([k, v]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={decision === k}
                onClick={() => setDecision(k)}
                className={clsx(
                  "rounded-lg border p-3 text-left font-medium",
                  decision === k
                    ? "border-brand bg-brand/10 ring-2 ring-brand"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
        {decision === "PAY" && (
          <Field
            label={`How much money to give the customer? (${r.shipment.currency})`}
            error={Number.isNaN(typedNumber(amount)) ? BAD_NUMBER : null}
            hint="This is only written down. It does not change the daily money check."
          >
            <Input
              data-field="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </Field>
        )}
        <Field label="Note to the branch (optional)">
          <Textarea data-field="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </div>
    </Modal>
  );
}
