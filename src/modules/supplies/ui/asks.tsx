"use client";
// Supplies, tab Asks: a branch asks for more, and the answer.
import { useFormKey } from "@/lib/use-form-key";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { HandHelping } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Alert,
  Badge,
  Button,
  Empty,
  Field,
  Modal,
  Select,
  Skeleton,
  Textarea,
  useToast,
  type BadgeColor,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as SuppliesAsksGet } from "@/app/api/v1/supplies/asks/route";
import { type Ask, useRefresh, linesText, LinesEditor, useActiveItems } from "@/modules/supplies/ui/shared";

const ASK: Record<string, { label: string; color: BadgeColor }> = {
  WAITING: { label: "Waiting for an answer", color: "amber" },
  SENT: { label: "Sent", color: "green" },
  NO: { label: "Answer is no", color: "red" },
};

export function Asks({ branchId, onGive }: { branchId: string; onGive: (a: Ask) => void }) {
  const { date, when } = useApp();
  const [status, setStatus] = useState("WAITING");
  const mutate = useRefresh();
  const { data } = useSWR<ApiData<typeof SuppliesAsksGet>>(
    `/supplies/asks?${new URLSearchParams({ ...(branchId ? { branchId } : {}), ...(status ? { status } : {}) })}`,
    fetcher,
  );
  const [no, setNo] = useState<Ask | null>(null);
  const answerButtons = (r: Ask) =>
    r.status === "WAITING" && data?.canAnswer ? (
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={() => onGive(r)}>
          Send these
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setNo(r)}>
          Say no
        </Button>
      </div>
    ) : null;
  return (
    <>
      <DataTable
        id="supplies-asks"
        rows={data?.asks}
        search={{ placeholder: "Branch, supply or person" }}
        filters={
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="State">
            <option value="">All</option>
            {Object.entries(ASK).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        // "Waiting" is how this list starts, so it does not count as a filter that the person set.
        activeFilters={status && status !== "WAITING" ? 1 : 0}
        onClearFilters={() => setStatus("")}
        empty={
          status === "WAITING" ? (
            <Empty
              icon={<HandHelping className="h-8 w-8" />}
              title="No asks are waiting"
              text='To see old asks, press "Filter" and pick "All".'
            />
          ) : (
            <Empty icon={<HandHelping className="h-8 w-8" />} title="No asks" />
          )
        }
        short={(r) => ({
          right: <Badge color={ASK[r.status]?.color}>{ASK[r.status]?.label ?? r.status}</Badge>,
          line: <span className="whitespace-normal">{linesText(r.lines)}</span>,
          below: (
            <>
              {(r.note || r.answerNote) && (
                <div className="text-xs text-slate-500">
                  {r.note}
                  {r.answerNote && <div>Answer: {r.answerNote}</div>}
                </div>
              )}
              <div className="mt-1.5 empty:hidden">{answerButtons(r)}</div>
            </>
          ),
        })}
        columns={[
          {
            key: "when",
            label: "Asked",
            mobile: "sub",
            sort: (r) => r.createdAt,
            render: (r) => (
              <span className="whitespace-nowrap" title={date(r.createdAt, true)}>
                {when(r.createdAt)}
              </span>
            ),
          },
          {
            key: "branch",
            label: "Branch",
            mobile: "title",
            canHide: false,
            sort: (r) => r.branchName,
            text: (r) => `${r.branchName} ${linesText(r.lines)} ${r.askedByName} ${r.note}`,
            render: (r) => (
              <span className="font-semibold">
                {r.branchName}
                <span className="block text-xs font-normal text-slate-500">{r.askedByName}</span>
              </span>
            ),
          },
          {
            key: "what",
            label: "What",
            render: (r) => (
              <span className="block min-w-48 whitespace-normal">
                {linesText(r.lines)}
                {r.note && <span className="block text-xs text-slate-500">{r.note}</span>}
              </span>
            ),
          },
          {
            key: "state",
            label: "State",
            sort: (r) => r.status,
            render: (r) => (
              <span className="text-xs">
                <Badge color={ASK[r.status]?.color}>{ASK[r.status]?.label ?? r.status}</Badge>
                {r.answerNote && <span className="block text-slate-500">{r.answerNote}</span>}
              </span>
            ),
          },
          {
            key: "do",
            label: "",
            render: answerButtons,
          },
        ]}
      />
      {no && (
        <NoModal
          ask={no}
          onClose={() => setNo(null)}
          onDone={() => {
            setNo(null);
            mutate();
          }}
        />
      )}
    </>
  );
}

function NoModal({ ask, onClose, onDone }: { ask: Ask; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const mutate = useRefresh();
  const save = async () => {
    setBusy(true);
    try {
      await api(`/supplies/asks/${ask.id}`, { body: { note } });
      toast.ok("Saved. The branch was told.");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
      void mutate(); // a coworker may have answered it already: show the list as it is now
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Say no to ${ask.branchName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy} onClick={save}>
            Say no
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm">They asked for: {linesText(ask.lines)}</p>
      <Field label="Why not? (the branch sees this)">
        <Textarea data-field="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

// ---------- Give and ask (a list of supplies and numbers) ----------

export function AskModal({ onClose }: { onClose: () => void }) {
  const { items, ready } = useActiveItems();
  const [lines, setLines] = useState<{ itemId: string; qty: string }[]>([]);
  const [note, setNote] = useState("");
  const once = useFormKey();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const mutate = useRefresh();
  useEffect(() => {
    if (!lines.length && items.length) setLines([{ itemId: items[0].id, qty: "" }]);
  }, [items, lines.length]);
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/asks", {
        once,
        body: {
          note,
          lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })),
        },
      });
      toast.ok("Your ask was sent.");
      await mutate();
      onClose();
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
      title="Ask for supplies"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save}>
            Send ask
          </Button>
        </>
      }
    >
      {!ready ? (
        <Skeleton rows={3} />
      ) : !items.length ? (
        <Alert kind="warn">The supply list is not ready yet.</Alert>
      ) : (
        <div className="space-y-3">
          <LinesEditor lines={lines} onChange={setLines} items={items} />
          <Field label="Note (optional)">
            <Textarea data-field="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  );
}

// ---------- History ----------
