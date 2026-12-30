"use client";
// Supplies, tab List: the things we count.
import { useState } from "react";
import useSWR from "swr";
import { Boxes, Plus } from "lucide-react";
import { api, fetcher, errorText, onlyChanged } from "@/lib/client";
import { Badge, Button, Checkbox, Empty, Field, Input, Modal, clsx, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as SuppliesItemsGet } from "@/app/api/v1/supplies/items/route";
import { type SupplyItem, KIND, useRefresh } from "@/modules/supplies/ui/shared";

export function SupplyList() {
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
      if (!lowAt) {
        toast.error("Please type the alert number. Type 0 for no alert.");
        return;
      }
      const body = { name, unit, kind, lowAt: Number(lowAt), active };
      // Only what this person changed, so a change that a coworker made at the same time stays.
      if (item.id)
        await api(`/supplies/items/${item.id}`, {
          method: "PATCH",
          body: onlyChanged<Partial<typeof body>>(body, item),
        });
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
