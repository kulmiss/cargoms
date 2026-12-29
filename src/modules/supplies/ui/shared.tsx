"use client";
// Used by more than one tab of the Supplies page.
import useSWR, { useSWRConfig } from "swr";
import { Plus, Trash2 } from "lucide-react";
import { fetcher } from "@/lib/client";
import { Button, Field, Input, Select, type BadgeColor } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as SuppliesAsksGet } from "@/app/api/v1/supplies/asks/route";
import type { GET as SuppliesItemsGet } from "@/app/api/v1/supplies/items/route";
import type { GET as SuppliesGet } from "@/app/api/v1/supplies/route";

export type CountBranch = ApiData<typeof SuppliesGet>["branches"][number];

export type CountItem = ApiData<typeof SuppliesGet>["items"][number];

export type Ask = ApiData<typeof SuppliesAsksGet>["asks"][number];

export type SupplyItem = ApiData<typeof SuppliesItemsGet>["items"][number];

export type Line = { itemId: string; qty: number; name?: string; unit?: string };

export const KIND: Record<string, { label: string; color: BadgeColor; help: string }> = {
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

/** Load every supplies list again (counts, sends, asks, history) after a change. */
export function useRefresh() {
  const { mutate } = useSWRConfig();
  return () => mutate((k: unknown) => typeof k === "string" && k.startsWith("/supplies"));
}

export const linesText = (lines: Line[]) => lines.map((l) => `${l.qty} ${l.name}`).join(", ");

export function LinesEditor({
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

/** "ready" is false while the list loads or when it did not load. That is not the same as an empty list. */
export function useActiveItems() {
  const { data } = useSWR<ApiData<typeof SuppliesItemsGet>>("/supplies/items", fetcher);
  return { items: (data?.items ?? []).filter((i) => i.active), ready: !!data };
}
