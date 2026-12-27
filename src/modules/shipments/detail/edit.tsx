"use client";
// The form to change a saved shipment.
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useApp } from "@/components/app-context";
import { BAD_NUMBER, typedNumber, boxPrice, formatMoney, round2 } from "@/lib/money";
import { sameTags } from "@/lib/item-tag";
import { addVat } from "@/lib/tax";
import { loyaltyDiscount } from "@/lib/loyalty";
import { Alert, Button, Field, Input, Modal, Select, Textarea, useToast } from "@/components/ui";
import { TagPick } from "@/modules/shipments/tag-pick";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as RoutePricesGet } from "@/app/api/v1/prices/route-prices/route";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { GET as ItemTagsGet } from "@/app/api/v1/item-tags/route";
import type { PATCH as ShipmentsOnePatch } from "@/app/api/v1/shipments/[id]/route";
import type { Shipment, OnFail } from "@/modules/shipments/detail/shared";

type EditBox = {
  id: string;
  number: number;
  tagIds: string[];
  description: string;
  declaredValue: number | string; // a number at first, then text while the person types
  photoUrl: string | null;
  categoryId: string;
  weightKg: string;
};

const toEdit = (b: Shipment["boxes"][number]): EditBox => ({
  id: b.id,
  number: b.number,
  tagIds: b.tagIds,
  description: b.description,
  declaredValue: b.declaredValue,
  photoUrl: b.photoUrl,
  categoryId: b.categoryId,
  weightKg: b.weightKg == null ? "" : String(b.weightKg),
});

export function EditShipment({
  s: start,
  onFail,
  onClose,
  onSaved,
}: {
  s: Shipment;
  onFail: OnFail;
  onClose: () => void;
  onSaved: () => void;
}) {
  // The shipment as this worker saw it. We save only what the worker changed, and the server checks that no
  // coworker changed the same thing in the meantime.
  const [s, setS] = useState(start);
  const photoGoes = usePhotoGoing();
  const { can } = useApp();
  // Category and weight change the price: only a branch manager (the same right as Cancel). The server checks too.
  const canPrice = can("shipments.cancel") && can("shipments.create") && !s.returnOfId;
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  const { data: rp, mutate: loadPrices } = useSWR<ApiData<typeof RoutePricesGet>>(
    canPrice ? `/prices/route-prices?from=${s.fromCityId}&to=${s.toCityId}` : null,
    fetcher,
  );
  const { data: pt } = useSWR<ApiData<typeof PaymentTypesGet>>(canPrice ? "/payment-types" : null, fetcher);
  const { data: it } = useSWR<ApiData<typeof ItemTagsGet>>("/item-tags", fetcher);
  const [receiver, setReceiver] = useState({ phone: s.receiver.phone, name: s.receiver.name });
  const [destBranchId, setDest] = useState(s.destBranchId);
  const [note, setNote] = useState(s.note);
  const [boxes, setBoxes] = useState<EditBox[]>(s.boxes.map(toEdit));
  const [typeId, setTypeId] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const tags = (it?.tags ?? []).filter((t) => t.active);
  const same = (br?.branches ?? []).filter((b) => b.cityId === s.toCityId && b.active);
  const setBox = (id: string, patch: Partial<EditBox>) =>
    setBoxes((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  // The new price, live. Same rules as the server (src/modules/shipments/reprice.ts), which checks it again.
  const weight = (b: EditBox) => {
    const w = typedNumber(b.weightKg);
    return w && w > 0 ? round2(w) : null;
  };
  const badNumber = boxes.some((b) => [b.weightKg, b.declaredValue].some((v) => Number.isNaN(typedNumber(v))));
  const changedBox = (b: EditBox) => {
    const old = s.boxes.find((x) => x.id === b.id)!;
    return b.categoryId !== old.categoryId || (weight(b) ?? 0) !== (old.weightKg ?? 0);
  };
  const priceChanged = canPrice && boxes.some(changedBox);
  const lines = boxes.map((b) => {
    if ([b.weightKg, b.declaredValue].some((v) => Number.isNaN(typedNumber(v))))
      return { price: null, problem: BAD_NUMBER };
    const old = s.boxes.find((x) => x.id === b.id)!;
    if (!changedBox(b)) return { price: old.price, problem: null };
    const cat = rp?.categories.find((c) => c.id === b.categoryId);
    if (!cat) return { price: null, problem: rp ? "This category is turned off. Please pick another one." : null };
    if (b.categoryId === old.categoryId && cat.mode !== "KG") return { price: old.price, problem: null };
    const amount = rp?.prices[b.categoryId]?.[s.currency] ?? null;
    const price = boxPrice({ categoryId: b.categoryId, mode: cat.mode, amount, weightKg: weight(b) });
    return {
      price,
      problem:
        amount == null
          ? `No price for "${cat.name}" on this route in ${s.currency}.`
          : price == null
            ? "Type the weight (price is per kg)."
            : null,
    };
  });
  const ready = lines.every((l) => l.price != null);
  const subtotal = round2(lines.reduce((t, l) => t + (l.price ?? 0), 0));
  const loyaltyOff = s.loyaltyUsed ? loyaltyDiscount(subtotal, s.loyaltyPercent ?? 0) : 0;
  const { vat, total } = addVat(round2(subtotal - loyaltyOff - s.discount), s.vatPercent);
  const newPrice = priceChanged && ready && total !== s.total;
  const more = newPrice && s.payer === "SENDER" ? round2(Math.max(0, total - s.paidAmount)) : 0;
  const back = newPrice ? round2(Math.max(0, s.paidAmount - total)) : 0;
  const types = (pt?.types ?? []).filter(
    (t) => t.active && (!t.countryId || t.countryId === s.originBranch.city.countryId),
  );
  const payType = types.find((t) => t.id === (typeId || types[0]?.id));

  const newReceiver = receiver.phone !== s.receiver.phone || receiver.name !== s.receiver.name;
  const touched = (b: EditBox) => {
    const old = s.boxes.find((x) => x.id === b.id)!;
    return (
      !sameTags(b.tagIds, old.tagIds) ||
      b.description !== old.description ||
      (typedNumber(b.declaredValue) ?? 0) !== old.declaredValue ||
      b.photoUrl !== old.photoUrl ||
      changedBox(b)
    );
  };
  // A coworker changed the shipment. What this worker typed stays, and all other boxes show the new values.
  const takeNew = (now: Shipment) => {
    if (!newReceiver) setReceiver({ phone: now.receiver.phone, name: now.receiver.name });
    if (destBranchId === s.destBranchId) setDest(now.destBranchId);
    if (note === s.note) setNote(now.note);
    setBoxes((all) =>
      all.map((b) => {
        const n = now.boxes.find((x) => x.id === b.id);
        return n && !touched(b) ? toEdit(n) : b;
      }),
    );
    setS(now);
  };

  const save = async () => {
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    setBusy(true);
    const mine = boxes.filter(touched);
    try {
      const r = await api<ApiData<typeof ShipmentsOnePatch>>(`/shipments/${s.id}`, {
        method: "PATCH",
        body: {
          receiver: newReceiver ? receiver : undefined,
          destBranchId: destBranchId === s.destBranchId ? undefined : destBranchId,
          note: note === s.note ? undefined : note,
          seen: {
            receiver: newReceiver ? { phone: s.receiver.phone, name: s.receiver.name } : undefined,
            destBranchId: destBranchId === s.destBranchId ? undefined : s.destBranchId,
            note: note === s.note ? undefined : s.note,
            boxes: s.boxes
              .filter((b) => mine.some((x) => x.id === b.id))
              .map(({ id, tagIds, description, declaredValue, photoUrl, categoryId, weightKg }) => ({
                id,
                tagIds,
                description,
                declaredValue,
                photoUrl,
                categoryId,
                weightKg,
              })),
          },
          boxes: mine.map((b) => ({
            id: b.id,
            tagIds: b.tagIds,
            description: b.description,
            declaredValue: typedNumber(b.declaredValue) ?? 0,
            photoUrl: b.photoUrl,
            ...(canPrice && changedBox(b) ? { categoryId: b.categoryId, weightKg: weight(b) } : {}),
          })),
          ...(priceChanged ? { expectTotal: total } : {}),
          ...(more > 0 ? { payment: { paymentTypeId: payType?.id ?? "", proofUrl: proof } } : {}),
        },
      });
      if (r?.warnings?.length) toast.error(`Saved. Please check: ${r.warnings.join(" ")}`);
      else if (r.price && r.price.total !== r.price.oldTotal)
        toast.ok("Changes saved. The price changed: please print the receipt again.");
      else toast.ok("Changes saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
      void loadPrices();
      const now = await onFail().catch(() => undefined);
      if (now && !["SAVED", "IN_BATCH"].includes(now.status))
        onClose(); // it can't be changed any more: the panel behind this window shows why
      else if (now) takeNew(now);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Change ${s.code}`}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy || photoGoes}
            onClick={save}
            disabled={
              badNumber || (priceChanged && (!ready || (more > 0 && (!payType || (payType.needsPhoto && !proof)))))
            }
          >
            Save changes
          </Button>
        </>
      }
    >
      <Alert className="mb-3">
        {canPrice
          ? 'To change the city: cancel this shipment. Then open it and press "Copy to a new shipment".'
          : "Only a branch manager can change the category or weight, because the price changes. To change the city, cancel this shipment and save a new one."}
      </Alert>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Receiver phone">
          <Input
            data-field="phone"
            type="tel"
            inputMode="tel"
            value={receiver.phone}
            onChange={(e) => setReceiver({ ...receiver, phone: e.target.value })}
          />
        </Field>
        <Field label="Receiver name">
          <Input
            data-field="name"
            value={receiver.name}
            onChange={(e) => setReceiver({ ...receiver, name: e.target.value })}
          />
        </Field>
        <Field label="Pickup branch (same city)" className="sm:col-span-2">
          <Select data-field="destBranchId" value={destBranchId} onChange={(e) => setDest(e.target.value)}>
            {/* The branch of this item is turned off now: show it, not the first one of the list. */}
            {br && !same.some((b) => b.id === destBranchId) && (
              <option value={destBranchId}>{s.destBranch.name} (turned off)</option>
            )}
            {same.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-4 space-y-3">
        {boxes.map((b, i) => (
          <div key={b.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="mb-2 flex justify-between text-xs font-semibold text-slate-500">
              <span>Box {b.number}</span>
              {canPrice && lines[i].price != null && <span>{formatMoney(lines[i].price, s.currency)}</span>}
            </div>
            <div className="mb-3">
              <div className="label">What is inside? Press all that fit.</div>
              {/* A saved tag that is turned off now still shows, so it can stay. */}
              <TagPick
                tags={[
                  ...s.boxes[i].tagIds
                    .map((id, n) => ({ id, name: s.boxes[i].tagNames[n] }))
                    .filter((x) => !tags.some((t) => t.id === x.id)),
                  ...tags,
                ]}
                value={b.tagIds}
                onChange={(tagIds) => setBox(b.id, { tagIds })}
                name={`Box ${b.number}: what is inside`}
                field="tagIds"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
              <Field label="More details">
                <Input
                  data-field="description"
                  aria-label={`Box ${b.number}: more details`}
                  value={b.description}
                  onChange={(e) => setBox(b.id, { description: e.target.value })}
                />
              </Field>
              <Field label="Value">
                <Input
                  data-field="declaredValue"
                  aria-label={`Box ${b.number}: value`}
                  inputMode="decimal"
                  value={b.declaredValue}
                  onChange={(e) => setBox(b.id, { declaredValue: e.target.value })}
                />
              </Field>
              {canPrice && (
                <>
                  <Field label="Category">
                    <Select
                      data-field="categoryId"
                      aria-label={`Box ${b.number}: category`}
                      value={b.categoryId}
                      onChange={(e) => setBox(b.id, { categoryId: e.target.value })}
                    >
                      {rp && !rp.categories.some((c) => c.id === b.categoryId) && (
                        <option value={b.categoryId}>(category turned off)</option>
                      )}
                      {rp?.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.mode === "KG" ? " (per kg)" : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Weight in kg">
                    <Input
                      data-field="weightKg"
                      aria-label={`Box ${b.number}: weight in kg`}
                      inputMode="decimal"
                      value={b.weightKg}
                      onChange={(e) => setBox(b.id, { weightKg: e.target.value })}
                    />
                  </Field>
                </>
              )}
            </div>
            {lines[i].problem && (
              <div className="mt-2 text-xs text-amber-700 dark:text-amber-400">{lines[i].problem}</div>
            )}
          </div>
        ))}
      </div>
      {newPrice && (
        <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60" data-testid="new-price">
          <div className="flex justify-between">
            <span>Old total</span>
            <span>{formatMoney(s.total, s.currency)}</span>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <span>New total</span>
            <span>{formatMoney(total, s.currency)}</span>
          </div>
          {vat > 0 && (
            <p className="text-slate-500">
              VAT ({s.vatPercent}%) is in the new total: {formatMoney(vat, s.currency)}.
            </p>
          )}
          {more > 0 && (
            <>
              <Alert kind="warn">Take {formatMoney(more, s.currency)} more from the sender now.</Alert>
              <Field label="How does the sender pay?">
                <Select
                  value={payType?.id ?? ""}
                  onChange={(e) => {
                    setTypeId(e.target.value);
                    setProof(null);
                  }}
                >
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {payType?.needsPhoto && (
                <PhotoPick label="Photo of payment proof (needed)" value={proof} onChange={setProof} folder="proof" />
              )}
            </>
          )}
          {back > 0 && (
            <Alert kind="warn">
              {formatMoney(back, s.currency)} was paid too much. When you save, we ask for a refund. Do not give money
              back yet. Wait for a yes or no.
            </Alert>
          )}
          {s.payer === "RECEIVER" && back === 0 && <p>The receiver pays the new price at pickup.</p>}
        </div>
      )}
      <Field label="Note" className="mt-3">
        <Textarea data-field="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
