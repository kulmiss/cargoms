"use client";
// New shipment: the boxes, and the bags used to pack them.
import { Plus, Trash2, Package, ShoppingBag } from "lucide-react";
import { Button, Field, Input, Select } from "@/components/ui";
import { Later } from "@/modules/shipments/new/parts";
import { BoxRow } from "@/modules/shipments/new/box-row";
import { Section } from "@/modules/shipments/new/section";
import type { ReadyForm } from "@/modules/shipments/new/use-new-shipment";

/** All the boxes. */
export function BoxesPart({ f }: { f: ReadyForm }) {
  const { fd, boxes, setBoxes, currency, wrong, lines, addBox } = f;

  return (
    <Section
      icon={<Package className="h-4 w-4" />}
      title={`Boxes (${boxes.length})`}
      right={
        <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addBox}>
          Add box
        </Button>
      }
    >
      <div className="space-y-3">
        {boxes.map((b, i) => (
          <BoxRow
            key={b.key}
            n={i + 1}
            box={b}
            wrong={wrong?.field.startsWith(`boxes.${i}.`) ? wrong.text : null}
            categories={fd.categories}
            tags={fd.tags}
            line={lines[i]}
            currency={currency}
            photos={fd.photos}
            onChange={(nb) => setBoxes((all) => all.map((x) => (x.key === b.key ? { ...x, ...nb } : x)))}
            onRemove={boxes.length > 1 ? () => setBoxes((all) => all.filter((x) => x.key !== b.key)) : undefined}
          />
        ))}
      </div>
    </Section>
  );
}

/** Bags and other supplies used. */
export function SuppliesPart({ f, supplies }: { f: ReadyForm; supplies: NonNullable<ReadyForm["supplies"]> }) {
  const { packs, setPacks, packsOpen, setPacksOpen, keyRef } = f;
  // Phones show the bags in one line: "Small bag × 2, Tape × 1".
  const packText = (packs ?? [])
    .map((p) => `${supplies?.find((x) => x.id === p.itemId)?.name ?? ""} × ${p.qty || 0}`)
    .join(", ");

  return (
    <Section
      icon={<ShoppingBag className="h-4 w-4" />}
      title="Bags and supplies used"
      right={
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => {
            setPacksOpen(true);
            setPacks((p) => [...(p ?? []), { key: keyRef.current++, itemId: supplies[0].id, qty: "1" }]);
          }}
        >
          Add
        </Button>
      }
    >
      <Later label="Change" open={packsOpen} before={packText}>
        <div className="space-y-2">
          {(packs ?? []).length === 0 && (
            <p className="text-sm text-slate-500">No bags or supplies used. Press Add if you used some.</p>
          )}
          {(packs ?? []).map((p) => (
            <div
              key={p.key}
              className="grid grid-cols-[minmax(0,1fr)_90px_auto] items-end gap-2 max-[400px]:grid-cols-[minmax(0,1fr)_auto] max-[400px]:[&>:first-child]:col-span-2"
            >
              <Field label="What">
                <Select
                  value={p.itemId}
                  onChange={(e) =>
                    setPacks((all) => all!.map((x) => (x.key === p.key ? { ...x, itemId: e.target.value } : x)))
                  }
                >
                  {supplies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="How many">
                <Input
                  inputMode="numeric"
                  value={p.qty}
                  onChange={(e) =>
                    setPacks((all) =>
                      all!.map((x) => (x.key === p.key ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x)),
                    )
                  }
                />
              </Field>
              <Button
                variant="ghost"
                aria-label="Remove"
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => setPacks((all) => all!.filter((x) => x.key !== p.key))}
              />
            </div>
          ))}
          {(packs ?? []).length > 0 && (
            <p className="text-xs text-slate-500">
              These come off your branch count when you save. Next time they are filled in for you.
            </p>
          )}
        </div>
      </Later>
    </Section>
  );
}
