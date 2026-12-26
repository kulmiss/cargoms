"use client";
// The small windows of the shipment screen: cancel, take payment, ask for a discount or refund.
import { useFormKey } from "@/lib/use-form-key";
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { formatMoney } from "@/lib/money";
import { Alert, Button, Field, Modal, Select, Textarea, useToast } from "@/components/ui";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import type { ApiData } from "@/lib/api-types";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { POST as ShipmentsOneCancelPost } from "@/app/api/v1/shipments/[id]/cancel/route";
import type { Shipment, OnFail } from "@/modules/shipments/detail/shared";

export function CancelShipment({
  s,
  onFail,
  onClose,
  onDone,
}: {
  s: Shipment;
  onFail: OnFail;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancel ${s.code}?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            No, go back
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await api<ApiData<typeof ShipmentsOneCancelPost>>(`/shipments/${s.id}/cancel`, {
                  body: { reason },
                });
                toast.ok(r.refundAsked ? "Cancelled. Wait for a yes or no on the refund." : "Cancelled.");
                onDone();
              } catch (e) {
                toast.error(errorText(e));
                void onFail();
              } finally {
                setBusy(false);
              }
            }}
          >
            Yes, cancel
          </Button>
        </>
      }
    >
      {s.paidAmount > 0 && (
        <Alert kind="warn" className="mb-3">
          The sender paid {formatMoney(s.paidAmount, s.currency)}. Do not give money back yet. Wait for a yes or no on
          the refund.
        </Alert>
      )}
      <Field label="Why do you cancel?">
        <Textarea data-field="reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}

export function TakePayment({
  s,
  due,
  countryId,
  onFail,
  onClose,
  onDone,
}: {
  s: Shipment;
  due: number;
  /** The country of the branch that takes the money (not always the country of the person who presses). */
  countryId: string;
  onFail: OnFail;
  onClose: () => void;
  onDone: () => void;
}) {
  const photoGoes = usePhotoGoing();
  const { data } = useSWR<ApiData<typeof PaymentTypesGet>>("/payment-types", fetcher);
  const types = (data?.types ?? []).filter((t) => t.active && (!t.countryId || t.countryId === countryId));
  const [typeId, setTypeId] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const t = types.find((x) => x.id === (typeId || types[0]?.id));
  return (
    <Modal
      open
      onClose={onClose}
      title="Take payment"
      cancel
      footer={
        <Button
          loading={busy || photoGoes}
          onClick={async () => {
            if (photoGoing()) return toast.error(PHOTO_WAIT);
            setBusy(true);
            try {
              await api(`/shipments/${s.id}/pay`, { body: { paymentTypeId: t?.id, proofUrl: proof, expectDue: due } });
              toast.ok("Payment saved.");
              onDone();
            } catch (e) {
              toast.error(errorText(e));
              void onFail();
            } finally {
              setBusy(false);
            }
          }}
        >
          Save payment
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800">
          <div className="text-xs text-slate-500">Amount to take</div>
          <div className="text-2xl font-bold">{formatMoney(due, s.currency)}</div>
        </div>
        <Field label="How does the customer pay?">
          <Select
            value={t?.id ?? ""}
            onChange={(e) => {
              setTypeId(e.target.value);
              setProof(null);
            }}
          >
            {types.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        {t?.needsPhoto && (
          <PhotoPick label="Photo of payment proof (needed)" value={proof} onChange={setProof} folder="proof" />
        )}
      </div>
    </Modal>
  );
}

export function AskOwner({
  s,
  onFail,
  onClose,
  onDone,
}: {
  s: Shipment;
  onFail: OnFail;
  onClose: () => void;
  onDone: () => void;
}) {
  const once = useFormKey();
  const [type, setType] = useState<"REFUND" | "RETURN">(s.paidAmount > 0 ? "REFUND" : "RETURN");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Ask for a refund or return: ${s.code}`}
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/requests", { once, body: { type, shipmentId: s.id, reason } });
              toast.ok("Your question was sent.");
              onDone();
            } catch (e) {
              toast.error(errorText(e));
              void onFail();
            } finally {
              setBusy(false);
            }
          }}
        >
          Send question
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label="What do you ask?">
          <Select data-field="type" value={type} onChange={(e) => setType(e.target.value as never)}>
            <option value="REFUND">Give money back (refund)</option>
            <option value="RETURN">Send the item back (return)</option>
          </Select>
        </Field>
        <Field label="Why?">
          <Textarea data-field="reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
      </div>
    </Modal>
  );
}
