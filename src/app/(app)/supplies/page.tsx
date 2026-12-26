"use client";
import { useFormKey } from "@/lib/use-form-key";
import { useAddress } from "@/lib/address";
import { Fragment, useEffect, useRef, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Boxes, ClipboardList, Plus, Trash2, Send, HandHelping } from "lucide-react";
import { api, fetcher, errorText, newKey, type FormKey } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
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
  type BadgeColor,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as SuppliesAsksGet } from "@/app/api/v1/supplies/asks/route";
import type { GET as SuppliesItemsGet } from "@/app/api/v1/supplies/items/route";
import type { GET as SuppliesGet } from "@/app/api/v1/supplies/route";
import type { GET as SuppliesMovesGet } from "@/app/api/v1/supplies/moves/route";
import { many } from "@/lib/plural";

type CountBranch = ApiData<typeof SuppliesGet>["branches"][number];
type CountItem = ApiData<typeof SuppliesGet>["items"][number];
type Ask = ApiData<typeof SuppliesAsksGet>["asks"][number];
type SupplyItem = ApiData<typeof SuppliesItemsGet>["items"][number];

type Tab = "counts" | "asks" | "history" | "list";
type Line = { itemId: string; qty: number; name?: string; unit?: string };

const MOVE: Record<string, { label: string; color: BadgeColor }> = {
  GOT: { label: "Received", color: "green" },
  USED: { label: "Used for shipment", color: "blue" },
  USED_HAND: { label: "Used", color: "amber" },
  TAKEN_OUT: { label: "Taken out", color: "amber" },
  COUNTED: { label: "Counted again", color: "purple" },
};
const KIND: Record<string, { label: string; color: BadgeColor; help: string }> = {
  SHIPMENT: {
    label: "Per shipment",
    color: "blue",
    help: "Like bags. The worker picks it when saving a shipment. The count goes down by itself.",
  },
  HAND: {
    label: "By hand",
    color: "purple",
    help: 'Like tape, stickers, pens. Not on the shipment form. The manager presses "Use 1" when opening a new one, or counts again.',
  },
};
const ASK: Record<string, { label: string; color: BadgeColor }> = {
  WAITING: { label: "Waiting for an answer", color: "amber" },
  SENT: { label: "Sent", color: "green" },
  NO: { label: "Answer is no", color: "red" },
};

/** Load every supplies list again (counts, sends, asks, history) after a change. */
function useRefresh() {
  const { mutate } = useSWRConfig();
  return () => mutate((k: unknown) => typeof k === "string" && k.startsWith("/supplies"));
}

const linesText = (lines: Line[]) => lines.map((l) => `${l.qty} ${l.name}`).join(", ");

export default function SuppliesPage() {
  const { user, can } = useApp();
  // People who see all branches pick one branch, or "" = all branches.
  const [pickedBranch, setBranchId] = useAddress("branchId", "");
  const branchId = user.allBranches ? pickedBranch : (user.branchId ?? "");
  const [give, setGive] = useState<null | { branchId?: string; askId?: string; lines?: Line[] }>(null);
  const [ask, setAsk] = useState(false);
  const tabs: { key: Tab; label: string }[] = [
    { key: "counts", label: "How many we have" },
    ...(can("supplies.ask") || can("supplies.send") ? [{ key: "asks" as Tab, label: "Asks" }] : []),
    { key: "history", label: "History" },
    ...(can("supplies.items") ? [{ key: "list" as Tab, label: "Supply list" }] : []),
  ];
  const [tab, setTab] = useAddress<Tab>(
    "tab",
    "counts",
    tabs.map((t) => t.key),
  );
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  return (
    <div>
      <PageHeader
        title="Branch supplies"
        sub="Bags, tape and other things each branch needs. They are sent to each branch. Bags go down by themselves with each shipment. Tape and pens go down when you press Use."
        actions={
          <div className="flex flex-wrap gap-2">
            {can("supplies.send") && (
              <Button icon={<Send className="h-4 w-4" />} onClick={() => setGive({ branchId: branchId || undefined })}>
                Send supplies to a branch
              </Button>
            )}
            {can("supplies.ask") && !!user.branchId && (
              <Button variant="secondary" icon={<HandHelping className="h-4 w-4" />} onClick={() => setAsk(true)}>
                Ask for supplies
              </Button>
            )}
          </div>
        }
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {user.allBranches && tab !== "list" && (
        <div className="mb-3 max-w-xs">
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {(br?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {tab === "counts" && <Counts branchId={branchId} onPick={setBranchId} />}
      {tab === "asks" && (
        <Asks branchId={branchId} onGive={(a) => setGive({ branchId: a.branchId, askId: a.id, lines: a.lines })} />
      )}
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
  const { data } = useSWR<ApiData<typeof SuppliesGet>>(`/supplies${branchId ? `?branchId=${branchId}` : ""}`, fetcher);
  const mutate = useRefresh();
  const [change, setChange] = useState<null | { item: CountItem; count: number }>(null);
  const [countAll, setCountAll] = useState(false);
  const [busy, setBusy] = useState("");
  const toast = useToast();
  // One key for each supply, so "Use" pressed again after a cut in the internet takes only one.
  const keys = useRef<Record<string, FormKey>>({});
  const useOne = async (r: CountItem & { count: number }) => {
    const branch = data?.branches[0];
    if (!branch) return; // the button shows only when the branch is loaded
    setBusy(r.id);
    try {
      await api("/supplies/change", {
        once: (keys.current[r.id] ??= { key: newKey() }),
        body: { branchId: branch.id, itemId: r.id, kind: "USE", qty: 1 },
      });
      toast.ok(`Saved. ${r.name}: ${r.count - 1} left.`);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  };
  const items = data?.items ?? [];
  const tone = (n: number, low: number) =>
    n < 0 ? "text-red-600 font-bold" : n < low ? "text-amber-700 dark:text-amber-400 font-semibold" : "";
  const empty = (
    <Empty
      icon={<Boxes className="h-8 w-8" />}
      title="No supplies yet"
      text={
        can("supplies.items")
          ? "Open the Supply list tab and add bags, tape and other things."
          : "The supply list is not ready yet."
      }
    />
  );
  if (data && !items.length) return empty;
  const asks = data?.waitingAsks ?? 0;
  const waiting = asks > 0 && (
    <Alert kind="info" className="mb-3">
      {many(asks, "ask")} waiting for an answer. See the Asks tab.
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
          short={(r) => {
            const low = items.filter((i) => r.counts[i.id] < i.lowAt);
            return {
              right: low.length ? <Badge color="amber">{low.length} low</Badge> : <Badge color="green">OK</Badge>,
              line: (
                <span className="whitespace-normal">
                  {items.map((i, n) => (
                    <Fragment key={i.id}>
                      {n > 0 && " · "}
                      {i.name} <span className={tone(r.counts[i.id], i.lowAt)}>{r.counts[i.id]}</span>
                    </Fragment>
                  ))}
                </span>
              ),
            };
          }}
          columns={[
            {
              key: "branch",
              label: "Branch",
              mobile: "title",
              canHide: false,
              sort: (r) => r.name,
              text: (r) => `${r.name} ${r.cityName}`,
              render: (r) => (
                <button className="tap text-left font-semibold text-brand hover:underline" onClick={() => onPick(r.id)}>
                  {r.name}
                  <span className="block text-xs font-normal text-slate-500">{r.cityName}</span>
                </button>
              ),
            },
            ...items.map((i) => ({
              key: i.id,
              label: i.name,
              sort: (r: CountBranch) => r.counts[i.id],
              render: (r: CountBranch) => <span className={tone(r.counts[i.id], i.lowAt)}>{r.counts[i.id]}</span>,
            })),
          ]}
        />
        <p className="mt-2 text-xs text-slate-500">
          Orange = low (under the alert number). Red = below 0, please count again. Press a branch to see more.
        </p>
      </>
    );
  }

  const b = data?.branches?.[0];
  const rows = b ? items.map((i) => ({ ...i, count: b.counts[i.id] })) : undefined;
  type Row = CountItem & { count: number };
  const stateBadge = (r: Row) =>
    r.count < 0 ? (
      <Badge color="red">Wrong count</Badge>
    ) : r.count < r.lowAt ? (
      <Badge color="amber">Low</Badge>
    ) : (
      <Badge color="green">OK</Badge>
    );
  const rowButtons = (r: Row) => (
    <div className="flex justify-end gap-2 *:whitespace-nowrap">
      {r.kind === "HAND" && (
        <Button size="sm" loading={busy === r.id} onClick={() => useOne(r)}>
          Use 1
        </Button>
      )}
      <Button size="sm" variant="secondary" onClick={() => setChange({ item: r, count: r.count })}>
        Count again
      </Button>
    </div>
  );
  return (
    <>
      {waiting}
      <DataTable
        id="supplies-branch"
        rows={rows}
        search={{ placeholder: "Supply name" }}
        actions={
          can("supplies.change") &&
          !!rows?.length && (
            <Button icon={<ClipboardList className="h-4 w-4" />} onClick={() => setCountAll(true)}>
              Count all
            </Button>
          )
        }
        empty={empty}
        short={(r) => ({
          right: stateBadge(r),
          line: `Alert under ${r.lowAt}`,
          note: can("supplies.change") && rowButtons(r),
        })}
        columns={[
          {
            key: "name",
            label: "Supply",
            mobile: "title",
            canHide: false,
            sort: (r) => r.name,
            text: (r) => r.name,
            render: (r) => <span className="font-semibold">{r.name}</span>,
          },
          {
            key: "count",
            label: "We have",
            mobile: "sub",
            sort: (r) => r.count,
            render: (r) => (
              <span className={clsx("text-lg", tone(r.count, r.lowAt))}>
                {r.count} <span className="text-xs font-normal text-slate-500">{r.unit}</span>
              </span>
            ),
          },
          {
            key: "kind",
            label: "Goes down",
            render: (r) => <Badge color={KIND[r.kind]?.color}>{KIND[r.kind]?.label}</Badge>,
          },
          { key: "low", label: "Alert under", sort: (r) => r.lowAt, render: (r) => r.lowAt },
          {
            key: "state",
            label: "State",
            render: stateBadge,
          },
          ...(can("supplies.change")
            ? [
                {
                  key: "do",
                  label: "",
                  render: rowButtons,
                },
              ]
            : []),
        ]}
      />
      {countAll && b && rows && (
        <CountAllModal
          branchId={b.id}
          branchName={b.name}
          items={rows}
          onClose={() => setCountAll(false)}
          onDone={() => {
            setCountAll(false);
            void mutate();
          }}
        />
      )}
      {change && b && (
        <ChangeModal
          branchId={b.id}
          branchName={b.name}
          {...change}
          onClose={() => setChange(null)}
          onDone={() => {
            setChange(null);
            mutate();
          }}
        />
      )}
    </>
  );
}

/** All supplies of one branch in one window. An empty box means "not counted": that supply does not change. */
function CountAllModal({
  branchId,
  branchName,
  items,
  onClose,
  onDone,
}: {
  branchId: string;
  branchName: string;
  items: (CountItem & { count: number })[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const once = useFormKey();
  const toast = useToast();
  const lines = items.filter((i) => typed[i.id]).map((i) => ({ itemId: i.id, qty: Number(typed[i.id]) }));
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/count", { once, body: { branchId, lines, reason } });
      toast.ok(`Saved. ${many(lines.length, "supply", "supplies")} counted.`);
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
      title="Count all supplies"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={!lines.length}>
            Save
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        Count the supplies of {branchName} and type the real numbers. Leave a box empty if you did not count it. Then it
        does not change.
      </p>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((i, n) => (
          <label key={i.id} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-medium [overflow-wrap:anywhere]">{i.name}</span>
              <span className="block text-xs text-slate-500">
                The system says {i.count} {i.unit}
              </span>
            </span>
            <Input
              className="w-28"
              inputMode="numeric"
              autoFocus={n === 0}
              aria-label={`${i.name}: how many do you really have?`}
              value={typed[i.id] ?? ""}
              onChange={(e) => setTyped({ ...typed, [i.id]: e.target.value.replace(/\D/g, "") })}
            />
          </label>
        ))}
      </div>
      <Field label="Note (optional)" hint="For example: weekly count, some were broken." className="mt-3">
        <Input data-field="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function ChangeModal({
  branchId,
  branchName,
  item,
  count,
  onClose,
  onDone,
}: {
  branchId: string;
  branchName: string;
  item: CountItem;
  count: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [qty, setQty] = useState(String(Math.max(0, count)));
  const once = useFormKey();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/change", {
        once,
        body: { branchId, itemId: item.id, kind: "COUNTED", qty: Number(qty), reason },
      });
      toast.ok("Saved.");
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
      title={`Count again: ${item.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={qty === ""}>
            Save
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        The system says {branchName} has <b>{count}</b>. Count them and type the real number.
      </p>
      <div className="grid gap-3">
        <Field label="How many do you really have?">
          <Input
            data-field="qty"
            inputMode="numeric"
            autoFocus
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <Field label="Note (optional)" hint="For example: weekly count, some were broken.">
          <Input data-field="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ---------- Asks ----------

function Asks({ branchId, onGive }: { branchId: string; onGive: (a: Ask) => void }) {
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
  const save = async () => {
    setBusy(true);
    try {
      await api(`/supplies/asks/${ask.id}`, { body: { note } });
      toast.ok("Saved. The branch was told.");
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

function LinesEditor({
  lines,
  onChange,
  items,
}: {
  lines: { itemId: string; qty: string }[];
  onChange: (l: { itemId: string; qty: string }[]) => void;
  items: { id: string; name: string; unit: string }[];
}) {
  return (
    <div className="space-y-2">
      {lines.map((l, i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_100px_auto] items-end gap-2 max-[400px]:grid-cols-[minmax(0,1fr)_auto] max-[400px]:[&>:first-child]:col-span-2"
        >
          <Field label={i === 0 ? "Supply" : undefined}>
            <Select
              data-field="itemId"
              aria-label="Supply"
              value={l.itemId}
              onChange={(e) => onChange(lines.map((x, j) => (j === i ? { ...x, itemId: e.target.value } : x)))}
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} ({it.unit})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={i === 0 ? "How many" : undefined}>
            <Input
              data-field="qty"
              aria-label="How many"
              inputMode="numeric"
              value={l.qty}
              onChange={(e) =>
                onChange(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)))
              }
            />
          </Field>
          <Button
            variant="ghost"
            aria-label="Remove"
            icon={<Trash2 className="h-4 w-4" />}
            disabled={lines.length < 2}
            onClick={() => onChange(lines.filter((_, j) => j !== i))}
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        icon={<Plus className="h-3.5 w-3.5" />}
        onClick={() => onChange([...lines, { itemId: items[0]?.id ?? "", qty: "" }])}
      >
        Add another
      </Button>
    </div>
  );
}

function useActiveItems() {
  const { data } = useSWR<ApiData<typeof SuppliesItemsGet>>("/supplies/items", fetcher);
  return (data?.items ?? []).filter((i) => i.active);
}

function GiveModal({
  start,
  onClose,
}: {
  start: { branchId?: string; askId?: string; lines?: Line[] };
  onClose: () => void;
}) {
  const items = useActiveItems();
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  const [branchId, setBranchId] = useState(start.branchId ?? "");
  const [typed, setLines] = useState<{ itemId: string; qty: string }[]>(
    start.lines?.map((l) => ({ itemId: l.itemId, qty: String(l.qty) })) ?? [],
  );
  // The branch asked for something that is not used any more. Before, the box showed another supply (the first one of
  // the list), and Send did not work.
  const gone = items.length ? (start.lines ?? []).filter((l) => !items.some((i) => i.id === l.itemId)) : [];
  const lines = typed.filter((l) => !gone.some((x) => x.itemId === l.itemId));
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
      await api("/supplies/sends", {
        once,
        body: {
          branchId,
          askId: start.askId,
          note,
          lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })),
        },
      });
      toast.ok("Sent. The branch count went up.");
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
      title={start.askId ? "Send what the branch asked for" : "Send supplies to a branch"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={!branchId}>
            Send
          </Button>
        </>
      }
    >
      {!items.length ? (
        <Alert kind="warn">The supply list is empty. Add supplies first (Supply list tab).</Alert>
      ) : (
        <div className="space-y-3">
          <Field label="To branch">
            <Select
              data-field="branchId"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              disabled={!!start.askId}
            >
              <option value="">— Pick branch —</option>
              {(br?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          {gone.length > 0 && (
            <Alert kind="warn">
              Not used any more, so it is not in this list: {linesText(gone)}. To send it, turn it on in the Supply list
              tab first.
            </Alert>
          )}
          <LinesEditor lines={lines} onChange={setLines} items={items} />
          <Field label="Note (optional)">
            <Textarea data-field="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-xs text-slate-500">The branch count goes up at once.</p>
        </div>
      )}
    </Modal>
  );
}

function AskModal({ onClose }: { onClose: () => void }) {
  const items = useActiveItems();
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
      {!items.length ? (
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

function History({ branchId }: { branchId: string }) {
  const { date, when } = useApp();
  const { data } = useSWR<ApiData<typeof SuppliesMovesGet>>(
    `/supplies/moves${branchId ? `?branchId=${branchId}` : ""}`,
    fetcher,
  );
  return (
    <DataTable
      id="supplies-history"
      rows={data?.moves}
      search={{ placeholder: "Supply, branch, person or code" }}
      empty={<Empty icon={<Boxes className="h-8 w-8" />} title="No changes yet" />}
      short={(r) => ({
        right: (
          <span className={r.qty < 0 ? "text-red-600" : "text-emerald-600"}>{r.qty > 0 ? `+${r.qty}` : r.qty}</span>
        ),
        line: [MOVE[r.kind]?.label ?? r.kind, r.shipmentCode ?? r.reason].filter(Boolean).join(" · "),
        note: `Count after: ${r.countAfter}`,
        below: (
          <div className="text-xs text-slate-500">
            {r.branchName} · {r.userName}
          </div>
        ),
      })}
      columns={[
        {
          key: "when",
          label: "When",
          mobile: "sub",
          sort: (r) => r.at,
          render: (r) => (
            <span className="whitespace-nowrap" title={date(r.at, true)}>
              {when(r.at)}
            </span>
          ),
        },
        {
          key: "item",
          label: "Supply",
          mobile: "title",
          canHide: false,
          sort: (r) => r.item.name,
          text: (r) => `${r.item.name} ${r.branchName} ${r.userName} ${r.reason} ${r.shipmentCode ?? ""}`,
          render: (r) => <span className="font-semibold">{r.item.name}</span>,
        },
        { key: "branch", label: "Branch", sort: (r) => r.branchName, render: (r) => r.branchName },
        {
          key: "kind",
          label: "What happened",
          render: (r) => <Badge color={MOVE[r.kind]?.color}>{MOVE[r.kind]?.label ?? r.kind}</Badge>,
        },
        {
          key: "qty",
          label: "Change",
          sort: (r) => r.qty,
          render: (r) => (
            <span className={clsx("font-semibold", r.qty < 0 ? "text-red-600" : "text-emerald-600")}>
              {r.qty > 0 ? `+${r.qty}` : r.qty}
            </span>
          ),
        },
        { key: "after", label: "Count after", render: (r) => r.countAfter },
        {
          key: "why",
          label: "Why",
          render: (r) => (
            <span className="text-xs">
              {r.shipmentCode ? <span className="font-mono">{r.shipmentCode}</span> : r.reason}
            </span>
          ),
        },
        { key: "who", label: "Who", render: (r) => <span className="text-xs">{r.userName}</span> },
      ]}
    />
  );
}

// ---------- Supply list (owner) ----------

function SupplyList() {
  const { data } = useSWR<ApiData<typeof SuppliesItemsGet>>("/supplies/items", fetcher);
  const mutate = useRefresh();
  const [edit, setEdit] = useState<Partial<SupplyItem> | null>(null);
  return (
    <>
      <DataTable
        id="supplies-list"
        rows={data?.items}
        search={{ placeholder: "Supply name" }}
        actions={
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({})}>
            Add supply
          </Button>
        }
        empty={
          <Empty
            icon={<Boxes className="h-8 w-8" />}
            title="No supplies yet"
            text="Add the things each branch needs, like big bags, small bags, tape."
            action={<Button onClick={() => setEdit({})}>Add supply</Button>}
          />
        }
        short={(r) => ({
          right: (
            <Button size="sm" variant="secondary" onClick={() => setEdit(r)}>
              Change
            </Button>
          ),
          line: `${KIND[r.kind]?.label} · alert under ${r.lowAt} (${r.unit})`,
          note: !r.active && <Badge>Not in use</Badge>,
        })}
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: (r) => r.name,
            text: (r) => r.name,
            render: (r) => <span className="font-semibold">{r.name}</span>,
          },
          {
            key: "kind",
            label: "Goes down",
            render: (r) => <Badge color={KIND[r.kind]?.color}>{KIND[r.kind]?.label}</Badge>,
          },
          { key: "unit", label: "Unit", render: (r) => r.unit },
          { key: "low", label: "Alert when under", sort: (r) => r.lowAt, render: (r) => r.lowAt },
          {
            key: "active",
            label: "In use",
            render: (r) => (r.active ? <Badge color="green">Yes</Badge> : <Badge>No</Badge>),
          },
          {
            key: "do",
            label: "",
            render: (r) => (
              <Button size="sm" variant="secondary" onClick={() => setEdit(r)}>
                Change
              </Button>
            ),
          },
        ]}
      />
      {edit && (
        <ItemModal
          item={edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            mutate();
          }}
        />
      )}
    </>
  );
}

function ItemModal({ item, onClose, onDone }: { item: Partial<SupplyItem>; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(item.name ?? "");
  const [unit, setUnit] = useState(item.unit ?? "piece");
  const [kind, setKind] = useState<string>(item.kind ?? "");
  const [lowAt, setLowAt] = useState(String(item.lowAt ?? 20));
  const [active, setActive] = useState(item.active ?? true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      if (!kind) {
        toast.error("Please pick how it goes down: per shipment or by hand.");
        return;
      }
      const body = { name, unit, kind, lowAt: Number(lowAt), active };
      if (item.id) await api(`/supplies/items/${item.id}`, { method: "PATCH", body });
      else await api("/supplies/items", { body });
      toast.ok("Saved.");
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
      title={item.id ? `Change ${item.name}` : "Add supply"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="Name">
          <Input
            data-field="name"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Big bag"
          />
        </Field>
        <div>
          <div className="mb-1 text-sm font-medium">How does it go down?</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(KIND).map(([k, v]) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={clsx(
                  "rounded-lg border-2 p-3 text-left text-sm transition",
                  kind === k ? "border-brand bg-brand-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700",
                )}
              >
                <div className="font-semibold">{v.label}</div>
                <div className="text-xs text-slate-500">{v.help}</div>
              </button>
            ))}
          </div>
        </div>
        <Field label="Unit" hint="How you count it: piece, roll, pack...">
          <Input data-field="unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
        </Field>
        <Field label="Alert when a branch has less than" hint="The branch manager and the owner get an alert.">
          <Input
            data-field="lowAt"
            inputMode="numeric"
            value={lowAt}
            onChange={(e) => setLowAt(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        {item.id && (
          <Checkbox
            checked={active}
            onChange={setActive}
            label="In use (turn off to hide it from lists; the history stays)"
          />
        )}
      </div>
    </Modal>
  );
}
