"use client";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import { Inbox } from "lucide-react";
import { api, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import {
  Badge,
  Button,
  Empty,
  Field,
  Modal,
  PageHeader,
  Select,
  Tabs,
  Textarea,
  useToast,
  type BadgeColor,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import { useAnswerLink } from "@/lib/use-answer-link";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import type { ApiData } from "@/lib/api-types";
import type { GET as RequestsGet } from "@/app/api/v1/requests/route";

type OwnerRequest = ApiData<typeof RequestsGet>["requests"][number];

const TYPE: Record<string, { label: string; color: BadgeColor }> = {
  REFUND: { label: "Refund", color: "amber" },
  RETURN: { label: "Return", color: "purple" },
  NOT_PICKED_UP: { label: "Not picked up", color: "red" },
};

export default function RequestsPage() {
  const [tab, setTab] = useAddress<"WAITING" | "ALL">("tab", "WAITING", ["WAITING", "ALL"]);
  const [type, setType] = useAddress("kind", "");
  const list = useServerTable<ApiData<typeof RequestsGet>>("requests", "/requests", {
    status: tab === "ALL" ? "" : tab,
    type,
  });
  const { data, mutate } = list;
  const { date, when } = useApp();
  const [answer, setAnswer] = useState<OwnerRequest | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  useAnswerLink<ApiData<typeof RequestsGet>, OwnerRequest>("/requests", (d) => d.requests, setAnswer);
  /** The button, or the answer. short = only yes or no (phones say who answered under it). */
  const answerCell = (r: OwnerRequest, short?: boolean) =>
    r.status === "WAITING" ? (
      data?.canDecide ? (
        <Button size="sm" onClick={() => setAnswer(r)}>
          Answer
        </Button>
      ) : (
        <Badge dot>Waiting</Badge>
      )
    ) : (
      <span className="text-xs">
        <Badge color={r.status === "YES" ? "green" : "red"}>
          {r.type === "NOT_PICKED_UP"
            ? r.decision === "RETURN"
              ? "Return it"
              : r.decision === "KEEP"
                ? "Keep it"
                : "Closed"
            : r.status === "YES"
              ? "Yes"
              : "No"}
        </Badge>{" "}
        {!short && (
          <span className="text-slate-500">
            by {r.answeredBy}
            {r.answerNote && ` — ${r.answerNote}`}
          </span>
        )}
      </span>
    );
  return (
    <div>
      <PageHeader
        title="Refunds and returns"
        sub="The branch asks. Each case gets a yes or no, one at a time. Items not picked up also come here."
      />
      <Tabs
        tabs={[
          { key: "WAITING" as const, label: "Waiting for an answer" },
          { key: "ALL" as const, label: "All" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable
        id="requests"
        rows={data?.requests}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Code, name, phone or branch" }}
        filters={
          <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Kind">
            <option value="">All kinds</option>
            {Object.entries(TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        activeFilters={type ? 1 : 0}
        onClearFilters={() => setType("")}
        empty={
          <Empty
            icon={<Inbox className="h-8 w-8" />}
            title={tab === "WAITING" ? "Nothing waiting" : "No refunds or returns"}
          />
        }
        short={(r) => ({
          right: answerCell(r, true),
          line: <span className="whitespace-normal">{r.reason}</span>,
          note: r.amount != null && <b>{formatMoney(r.amount, r.shipment.currency)}</b>,
          below: (
            <div className="mt-0.5 text-xs text-slate-500">
              {r.branchName} · {r.askedByName} · {when(r.createdAt)}
              {r.status !== "WAITING" && (
                <div>
                  Answer by {r.answeredBy}
                  {r.answerNote && ` — ${r.answerNote}`}
                </div>
              )}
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
            text: (r) =>
              `${r.shipment.code} ${r.reason} ${r.branchName} ${r.askedByName} ${r.shipment.sender.name} ${r.shipment.sender.phone} ${r.shipment.receiver.name} ${r.shipment.receiver.phone}`,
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
            key: "type",
            label: "Kind",
            mobile: "sub",
            sort: true,
            render: (r) => <Badge color={TYPE[r.type].color}>{TYPE[r.type].label}</Badge>,
          },
          { key: "step", label: "Item step", render: (r) => <StatusBadge status={r.shipment.status} /> },
          {
            key: "amount",
            label: "Money",
            sort: true,
            render: (r) =>
              r.amount != null ? (
                <span className="whitespace-nowrap font-semibold">{formatMoney(r.amount, r.shipment.currency)}</span>
              ) : (
                "—"
              ),
          },
          {
            key: "reason",
            label: "Reason",
            wide: true,
            render: (r) => (
              <span className="whitespace-normal @min-[920px]:block @min-[920px]:min-w-48">{r.reason}</span>
            ),
          },
          {
            key: "who",
            label: "Asked by",
            render: (r) => (
              <span className="text-xs">
                <span className="block">{r.branchName}</span>
                <span className="text-slate-500">{r.askedByName}</span>
              </span>
            ),
          },
          {
            key: "people",
            label: "Sender and receiver",
            hidden: true,
            render: (r) => (
              <span className="text-xs">
                {r.shipment.sender.name} {r.shipment.sender.phone}
                <br />
                {r.shipment.receiver.name} {r.shipment.receiver.phone}
              </span>
            ),
          },
          {
            key: "when",
            label: "Asked",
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
            render: (r) => answerCell(r),
          },
        ]}
      />
      {answer && (
        <AnswerModal
          r={answer}
          onClose={() => setAnswer(null)}
          onOld={() => void mutate()}
          onDone={() => {
            setAnswer(null);
            mutate();
          }}
        />
      )}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} onChanged={() => mutate()} />}
    </div>
  );
}

function AnswerModal({
  r,
  onClose,
  onDone,
  onOld,
}: {
  r: OwnerRequest;
  onClose: () => void;
  onDone: () => void;
  onOld: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(""); // the answer that is being saved
  const toast = useToast();
  const send = async (answer: "YES" | "NO", decision?: "RETURN" | "KEEP") => {
    setBusy(decision ?? answer);
    try {
      await api(`/requests/${r.id}`, { body: { answer, decision, note } });
      toast.ok("Answer saved. The branch was told.");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
      onOld(); // a coworker may have answered it already: show the list as it is now
    } finally {
      setBusy("");
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`${TYPE[r.type].label}: ${r.shipment.code}`}
      footer={
        r.type === "NOT_PICKED_UP" ? (
          <>
            <Button variant="secondary" loading={busy === "KEEP"} disabled={!!busy} onClick={() => send("YES", "KEEP")}>
              Keep it at the branch
            </Button>
            {!r.shipment.returnOfId && (
              <Button loading={busy === "RETURN"} disabled={!!busy} onClick={() => send("YES", "RETURN")}>
                Return it
              </Button>
            )}
          </>
        ) : (
          <>
            <Button variant="danger" loading={busy === "NO"} disabled={!!busy} onClick={() => send("NO")}>
              No
            </Button>
            <Button variant="success" loading={busy === "YES"} disabled={!!busy} onClick={() => send("YES")}>
              Yes
            </Button>
          </>
        )
      }
    >
      <p className="text-sm">{r.reason}</p>
      {r.type === "NOT_PICKED_UP" && r.shipment.returnOfId && (
        <p className="mt-2 text-sm" data-testid="trip-back-note">
          This item already came back to the sender&apos;s branch. It cannot be sent back again. Please ask the branch
          to call the sender.
        </p>
      )}
      {r.type === "REFUND" && (
        <p className="mt-2 text-sm">
          If you say <b>Yes</b>, the branch gives back <b>{formatMoney(r.amount, r.shipment.currency)}</b>. It shows as
          minus in their money check.
        </p>
      )}
      {r.type === "REFUND" && r.shipment.status === "PICKED_UP" && (
        <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-300">
          The customer already picked up this item.
        </p>
      )}
      <Field label="Note to the branch (optional)" className="mt-3">
        <Textarea data-field="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
