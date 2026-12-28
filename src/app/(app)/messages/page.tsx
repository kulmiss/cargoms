"use client";
import { useResend } from "@/modules/messages/use-resend";
import { useList } from "@/lib/use-list";
import { useAddress, useAddressPage, useAddressSearch } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { Send, MessageSquare, CheckCircle2, XCircle } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Alert,
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Stat,
  type BadgeColor,
  SideScroll,
  Skeleton,
} from "@/components/ui";
import { DataTable, useTableState } from "@/components/data-table";
import { messageNote } from "@/lib/message-note";
import { ShipmentPanel } from "@/modules/shipments/detail";
import type { ApiData } from "@/lib/api-types";
import type { GET as MessagesGet } from "@/app/api/v1/messages/route";
import type { GET as MessagesStatsGet } from "@/app/api/v1/messages/stats/route";
import type { POST as MessagesTestPost } from "@/app/api/v1/messages/test/route";

const KIND: Record<string, string> = {
  SAVED_SENDER: "Saved → sender",
  SAVED_RECEIVER: "Saved → receiver",
  READY: "Ready → receiver",
  PICKED_UP: "Picked up → sender",
  RETURN: "Goes back → sender",
  REMINDER: "Reminder → receiver",
  TEST: "Test",
};
/** 1955 → "1,955", like the numbers on the other pages. */
const count = (n: number) => n.toLocaleString("en-US");
const via = (channel: string | null) => (channel === "WHATSAPP" ? "WhatsApp" : channel === "SMS" ? "SMS" : "—");
const STATUS: Record<string, { label: string; color: BadgeColor }> = {
  SENT: { label: "Sent", color: "green" },
  FAILED: { label: "Failed", color: "red" },
  WAITING: { label: "Waiting", color: "gray" },
  SENDING: { label: "Sending", color: "blue" },
  OFF: { label: "Not sent", color: "gray" },
};

export default function MessagesPage() {
  const { can, date, when, dayText } = useApp();
  const [status, setStatus] = useAddress("status", "");
  const [kind, setKind] = useAddress("kind", "");
  const [page, setPage] = useAddressPage();
  const search = useAddressSearch("q", 250, () => setPage(1));
  const table = useTableState("messages");
  const [openId, setOpenId] = useState<string | null>(null);
  const [test, setTest] = useState(false);
  const { data: stats, error: statsError } = useSWR<ApiData<typeof MessagesStatsGet>>("/messages/stats", fetcher);
  const { data, loading, mutate } = useList<ApiData<typeof MessagesGet>>(
    `/messages?${new URLSearchParams({ status, kind, page: String(page), take: String(table.size), q: search.ready.trim() })}`,
  );
  const now = stats?.months?.[0];
  const [resend, sending] = useResend(() => void mutate());
  const codeButton = (s: { id: string; code: string }) => (
    <button
      className="tap -my-1.5 whitespace-nowrap py-1.5 font-mono text-brand hover:underline"
      onClick={() => setOpenId(s.id)}
    >
      {s.code}
    </button>
  );
  const resendButton = (m: { id: string }) => (
    <Button size="sm" variant="ghost" loading={sending === m.id} onClick={() => resend(m.id)}>
      Resend
    </Button>
  );
  return (
    <div>
      <PageHeader
        title="Messages"
        sub="WhatsApp first. If WhatsApp fails, SMS is sent. Failed messages are tried again 3 times."
        actions={
          can("settings.manage") && (
            <Button variant="secondary" icon={<Send className="h-4 w-4" />} onClick={() => setTest(true)}>
              Send a test
            </Button>
          )
        }
      />
      {stats && !stats.ready.WHATSAPP && !stats.ready.SMS && (
        <Alert kind="warn" className="mb-4">
          Twilio is not set up yet, so no messages are sent. The system still works. The super admin can add the Twilio
          keys in Settings, under "Messages (Twilio)".
        </Alert>
      )}
      {stats && (
        <div className="mb-4 grid grid-cols-2 gap-3 max-[13rem]:grid-cols-1 lg:grid-cols-5">
          <Stat label="This month: WhatsApp" value={count(now?.whatsapp ?? 0)} />
          <Stat label="This month: SMS" value={count(now?.sms ?? 0)} />
          <Stat label="This month: failed" value={count(now?.failed ?? 0)} />
          <Stat label="This month: cost" value={`$${(now?.cost ?? 0).toFixed(2)}`} sub="US dollars (Twilio price)" />
          <div className="card p-4 text-sm">
            <div className="text-xs font-medium text-slate-500">Twilio</div>
            <div className="mt-1 flex items-center gap-1">
              {stats.ready.WHATSAPP ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-slate-400" />
              )}{" "}
              WhatsApp
            </div>
            <div className="flex items-center gap-1">
              {stats.ready.SMS ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-slate-400" />
              )}{" "}
              SMS
            </div>
          </div>
        </div>
      )}
      {!!stats?.months.length && (
        <SideScroll className="card mb-4">
          <table className="w-full">
            <thead className="border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="th">Month</th>
                <th className="th">WhatsApp</th>
                <th className="th">SMS</th>
                <th className="th">Failed</th>
                <th className="th">Not sent (off)</th>
                <th className="th">Cost (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.months.map((m) => (
                <tr key={m.month}>
                  <td className="td whitespace-nowrap font-medium">{dayText(m.month)}</td>
                  <td className="td">{count(m.whatsapp)}</td>
                  <td className="td">{count(m.sms)}</td>
                  <td className="td">{count(m.failed)}</td>
                  <td className="td">{count(m.off)}</td>
                  <td className="td">${m.cost.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SideScroll>
      )}
      {/* Wait for the numbers above (they are asked at the same moment). Else the list shows first and then jumps down. */}
      {!stats && !statsError ? (
        <div className="card">
          <Skeleton rows={8} />
        </div>
      ) : (
        <DataTable
          id="messages"
          state={table}
          rows={data?.messages}
          server={{ total: data?.total ?? 0, page, onPage: setPage, loading }}
          search={{
            value: search.text,
            onChange: search.setText,
            placeholder: "Phone or item code",
          }}
          filters={
            <>
              <Select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                aria-label="Status"
              >
                <option value="">All statuses</option>
                {Object.entries(STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
              <Select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setPage(1);
                }}
                aria-label="Message"
              >
                <option value="">All messages</option>
                {Object.entries(KIND).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </>
          }
          activeFilters={(status ? 1 : 0) + (kind ? 1 : 0)}
          onClearFilters={() => {
            setStatus("");
            setKind("");
            setPage(1);
          }}
          empty={<Empty icon={<MessageSquare className="h-8 w-8" />} title="No messages" />}
          short={(m) => ({
            right: can("messages.resend") && m.kind !== "TEST" && resendButton(m),
            line: (
              <>
                {m.shipment && <>{codeButton(m.shipment)} · </>}
                {m.to}
              </>
            ),
            note: when(m.createdAt),
            below: messageNote(m.error) && (
              <div className="mt-0.5 text-xs text-slate-500">
                {m.channel && `Sent with ${via(m.channel)}. `}
                {messageNote(m.error)}
              </div>
            ),
          })}
          columns={[
            {
              key: "when",
              label: "When",
              render: (m) => (
                <span className="whitespace-nowrap" title={date(m.createdAt, true)}>
                  {when(m.createdAt)}
                </span>
              ),
            },
            { key: "kind", label: "Message", mobile: "title", canHide: false, render: (m) => KIND[m.kind] ?? m.kind },
            {
              key: "code",
              label: "Code",
              render: ({ shipment: s }) => (s ? codeButton(s) : "—"),
            },
            { key: "to", label: "To", render: (m) => m.to },
            {
              key: "via",
              label: "Via",
              render: (m) => via(m.channel),
            },
            {
              key: "st",
              label: "Status",
              mobile: "sub",
              render: (m) => (
                <span title={messageNote(m.error)}>
                  <Badge color={STATUS[m.status]?.color ?? "gray"} dot>
                    {STATUS[m.status]?.label ?? m.status}
                  </Badge>
                </span>
              ),
            },
            {
              key: "err",
              label: "Note",
              wide: true,
              render: (m) => <span className="text-xs text-slate-500">{messageNote(m.error)}</span>,
            },
            {
              key: "act",
              label: "",
              render: (m) => can("messages.resend") && m.kind !== "TEST" && resendButton(m),
            },
          ]}
        />
      )}
      {test && <TestModal onClose={() => setTest(false)} />}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function TestModal({ onClose }: { onClose: () => void }) {
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ApiData<typeof MessagesTestPost> | { ok: false; error: string } | null>(null);
  return (
    <Modal
      open
      onClose={onClose}
      title="Send a test message"
      cancel="Close"
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setRes(null);
            try {
              setRes(await api<ApiData<typeof MessagesTestPost>>("/messages/test", { body: { to } }));
            } catch (e) {
              setRes({ ok: false, error: errorText(e) });
            } finally {
              setBusy(false);
            }
          }}
        >
          Send
        </Button>
      }
    >
      <Field label="Phone with country code">
        <Input
          data-field="to"
          type="tel"
          inputMode="tel"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="+251911223344"
        />
      </Field>
      {res && (
        <Alert className="mt-3" kind={res.ok ? "ok" : "danger"}>
          {res.ok
            ? `Sent by ${res.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}.${res.error ? ` (${messageNote(res.error)})` : ""}`
            : messageNote(res.error)}
        </Alert>
      )}
    </Modal>
  );
}
