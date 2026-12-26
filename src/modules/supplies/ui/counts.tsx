"use client";
// Supplies, tab Counts: how many of each thing a branch has.
import { useFormKey } from "@/lib/use-form-key";
import { Fragment, useRef, useState } from "react";
import useSWR from "swr";
import { Boxes, ClipboardList } from "lucide-react";
import { api, fetcher, errorText, newKey, type FormKey } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Empty, Field, Input, Modal, clsx, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as SuppliesGet } from "@/app/api/v1/supplies/route";
import { many } from "@/lib/plural";
import { type CountBranch, type CountItem, KIND, useRefresh } from "@/modules/supplies/ui/shared";

export function Counts({ branchId, onPick }: { branchId: string; onPick: (id: string) => void }) {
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
