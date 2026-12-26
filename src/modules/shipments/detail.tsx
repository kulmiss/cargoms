"use client";
import { useFormKey } from "@/lib/use-form-key";
import { useResend } from "@/modules/messages/use-resend";
import { useState } from "react";
import useSWR from "swr";
import {
  Check,
  Copy,
  Printer,
  Pencil,
  XCircle,
  Wallet,
  Send,
  ArrowRight,
  AlertTriangle,
  Image as ImageIcon,
  Ellipsis,
  HandHelping,
} from "lucide-react";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useApp } from "@/components/app-context";
import { ContactButtons } from "@/components/contact-buttons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BAD_NUMBER, typedNumber, boxPrice, formatMoney, round2 } from "@/lib/money";
import { loyaltyDiscount } from "@/lib/loyalty";
import { SHIPMENT_STATUS, STEPS } from "@/lib/status";
import {
  Alert,
  Badge,
  Button,
  LinkButton,
  Field,
  Input,
  Modal,
  Select,
  SidePanel,
  Skeleton,
  Textarea,
  clsx,
  useToast,
} from "@/components/ui";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import { PhotoPick } from "./new-form";
import { ReportDamage, DamageOnShipment, DAMAGE_CLOSED } from "@/modules/damage/ui";
import { LostBox } from "@/modules/lost/ui";
import { messageNote } from "@/lib/message-note";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as RoutePricesGet } from "@/app/api/v1/prices/route-prices/route";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import type { POST as ShipmentsOneCancelPost } from "@/app/api/v1/shipments/[id]/cancel/route";
import type { PATCH as ShipmentsOnePatch } from "@/app/api/v1/shipments/[id]/route";

type Shipment = ApiData<typeof ShipmentsOneGet>["shipment"];

export function StatusBadge({ status, late, notPickedUp }: { status: string; late?: boolean; notPickedUp?: boolean }) {
  const s = SHIPMENT_STATUS[status] ?? { label: status, color: "gray" as const };
  if (notPickedUp && status === "READY")
    return (
      <Badge color="red" dot>
        Not picked up
      </Badge>
    );
  if (late && ["AT_AIRPORT", "FLYING", "ARRIVED", "IN_BATCH", "SAVED"].includes(status))
    return (
      <Badge color="red" dot>
        Late · {s.label}
      </Badge>
    );
  return (
    <Badge color={s.color} dot>
      {s.label}
    </Badge>
  );
}

/** Where is the item? One line with all steps: green = done, brand color = now, gray = still to come. */
function StepLine({ status }: { status: string }) {
  const now = (STEPS as readonly string[]).indexOf(status === "FLYING" ? "AT_AIRPORT" : status);
  if (now < 0) return null; // cancelled or returned: the item is not on its way any more
  const end = now === STEPS.length - 1;
  return (
    <ol className="flex" aria-label="Steps of this item" data-testid="step-line">
      {STEPS.map((k, i) => {
        const done = i < now || end;
        return (
          <li
            key={k}
            aria-current={i === now ? "step" : undefined}
            className={clsx(
              "relative min-w-0 flex-1 text-center text-[11px] leading-tight",
              i === now ? "font-semibold text-slate-900 dark:text-white" : "text-slate-500",
            )}
          >
            {i > 0 && (
              <span
                className={clsx(
                  "absolute right-1/2 top-2 h-1 w-full",
                  i <= now ? "bg-emerald-600" : "bg-slate-200 dark:bg-slate-700",
                )}
              />
            )}
            <span
              className={clsx(
                "relative z-10 mx-auto mb-1 grid h-5 w-5 place-items-center rounded-full text-white",
                done ? "bg-emerald-600" : i === now ? "bg-brand" : "bg-slate-200 dark:bg-slate-700",
                i === now && !end && "ring-4 ring-brand/20",
              )}
            >
              {done && <Check className="h-3.5 w-3.5" aria-label="Done:" />}
            </span>
            {SHIPMENT_STATUS[k].label}
          </li>
        );
      })}
    </ol>
  );
}

const STEP_LABEL: Record<string, string> = {
  AIRPORT_OUT: "Given to airline",
  AIRPORT_IN: "Collected at airport",
  BRANCH_IN: "Scanned in at pickup branch",
  PICKED_UP: "Picked up",
};
const MSG_LABEL: Record<string, string> = {
  SAVED_SENDER: "Saved → sender",
  SAVED_RECEIVER: "Saved → receiver",
  READY: "Ready → receiver",
  PICKED_UP: "Picked up → sender",
  RETURN: "Goes back → sender",
  REMINDER: "Reminder → receiver",
};

/** Phone: name and phone number on the left, Call and WhatsApp on the right. */
const PERSON = "max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-2";

export function ShipmentPanel({
  id,
  onClose,
  onChanged,
  actions,
}: {
  id: string;
  onClose: () => void;
  onChanged?: () => void;
  actions?: (s: Shipment, reload: () => void) => React.ReactNode;
}) {
  const { data, mutate } = useSWR<ApiData<typeof ShipmentsOneGet>>(`/shipments/${id}`, fetcher);
  const { can, on, date } = useApp();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [pay, setPay] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [damage, setDamage] = useState(false);
  const [more, setMore] = useState(false);
  const s = data?.shipment;
  const reload = () => {
    mutate();
    onChanged?.();
  };
  // A save did not work: a coworker may have changed this shipment. Show how it is now, and give it back.
  const refresh = async () => {
    onChanged?.();
    return (await mutate())?.shipment;
  };
  const editable = s && (s.status === "SAVED" || s.status === "IN_BATCH");
  const due = s ? Math.max(0, s.total - s.paidAmount) : 0;
  const { user } = useApp();
  // Same rule as the server: a branch takes money only in its own country's money type.
  const payBranch =
    s &&
    (user.branchId === s.destBranchId
      ? s.destBranch
      : user.branchId === s.originBranchId
        ? s.originBranch
        : s.payer === "RECEIVER"
          ? s.destBranch
          : s.originBranch);
  const payHere = !!s && !!payBranch?.city?.country?.currencies?.includes(s.currency);

  // Ready at my branch: go to the Pick up page with this item open. (Not when this panel is on that page already.)
  const path = usePathname();
  const giveOut =
    s?.status === "READY" &&
    s.decision !== "RETURN" &&
    can("pickup.do") &&
    on("pickup") &&
    (user.allBranches || user.branchId === s.destBranchId) &&
    path !== "/pickup";

  const [resend, sending] = useResend(() => void mutate());

  return (
    <SidePanel
      open
      onClose={onClose}
      width="max-w-2xl"
      title={
        s ? (
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg">{s.code}</span>
            <StatusBadge status={s.status} late={!!s.lateAlertAt} notPickedUp={!!s.notPickedUpAt} />
          </div>
        ) : (
          "Shipment"
        )
      }
      footer={
        s && (
          <>
            {actions?.(s, reload)}
            {giveOut && (
              <LinkButton
                href={`/pickup?code=${encodeURIComponent(s.code)}`}
                size="sm"
                icon={<HandHelping className="h-4 w-4" />}
              >
                Give out
              </LinkButton>
            )}
            {on("printing") && (
              <LinkButton
                file
                href={`/print/${s.id}?doc=receipt`}
                target="_blank"
                rel="noreferrer"
                variant="secondary"
                size="sm"
                icon={<Printer className="h-4 w-4" />}
              >
                Receipt
              </LinkButton>
            )}
            {on("printing") && (
              <LinkButton
                file
                href={`/print/${s.id}?doc=stickers`}
                target="_blank"
                rel="noreferrer"
                variant="secondary"
                size="sm"
                icon={<Printer className="h-4 w-4" />}
              >
                Stickers
              </LinkButton>
            )}
            {due > 0 &&
              can("payments.take") &&
              payHere &&
              s.decision !== "RETURN" &&
              !["CANCELLED", "RETURNED"].includes(s.status) && (
                <Button size="sm" icon={<Wallet className="h-4 w-4" />} onClick={() => setPay(true)}>
                  Take payment
                </Button>
              )}
            {/* Phone: the other buttons took a quarter of the screen. They wait behind "More". */}
            <Button
              variant="secondary"
              size="sm"
              className="sm:not-short:hidden"
              icon={<Ellipsis className="h-4 w-4" />}
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              {more ? "Less" : "More"}
            </Button>
            {/* Opened on a phone: one tidy list, one button on each line (three on a line when the phone is on its side). */}
            <div
              data-testid="more-actions"
              className={clsx(
                "contents",
                more
                  ? "max-sm:grid max-sm:w-full max-sm:gap-1.5 max-sm:*:min-h-10 max-sm:*:justify-start short:grid short:w-full short:grid-cols-3 short:gap-1.5"
                  : "max-sm:hidden short:hidden",
              )}
            >
              {editable && can("shipments.edit") && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="h-4 w-4" />}
                  onClick={() => setEdit(true)}
                >
                  Change
                </Button>
              )}
              {editable && !s.returnOfId && can("shipments.cancel") && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<XCircle className="h-4 w-4" />}
                  onClick={() => setCancel(true)}
                >
                  Cancel shipment
                </Button>
              )}
              {can("shipments.create") && !s.returnOfId && (user.allBranches || user.branchId === s.originBranchId) && (
                <LinkButton
                  href={`/shipments/new?copy=${s.id}`}
                  variant="secondary"
                  size="sm"
                  icon={<Copy className="h-4 w-4" />}
                >
                  Copy to a new shipment
                </LinkButton>
              )}
              {on("requests") &&
                can("requests.ask") &&
                !s.returnOfId &&
                !["CANCELLED", "RETURNED", "PICKED_UP"].includes(s.status) && (
                  <Button variant="secondary" size="sm" onClick={() => setAsk(true)}>
                    Ask for refund or return
                  </Button>
                )}
              {on("damage") && can("damage.report") && !DAMAGE_CLOSED.includes(s.status) && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<AlertTriangle className="h-4 w-4" />}
                  onClick={() => setDamage(true)}
                >
                  Report damage
                </Button>
              )}
            </div>
          </>
        )
      }
    >
      {!s ? (
        <Skeleton rows={6} />
      ) : (
        <div className="space-y-5 text-sm">
          {s.warnings?.length > 0 && (
            <Alert kind="warn">
              {s.warnings.map((w: string) => (
                <div key={w}>{w}</div>
              ))}
            </Alert>
          )}
          {s.returnOf && (
            <Alert kind="warn">
              This is the trip back of{" "}
              <Link href={`/shipments?open=${s.returnOf.id}`} className="font-mono font-semibold underline">
                {s.returnOf.code}
              </Link>
              . It goes back to the sender. It is free. The old sticker still works.
            </Alert>
          )}
          {s.returnTrip && (
            <Alert kind="warn">
              This item goes back to {s.originBranch.name}. Its new code is{" "}
              <Link href={`/shipments?open=${s.returnTrip.id}`} className="font-mono font-semibold underline">
                {s.returnTrip.code}
              </Link>{" "}
              ({(SHIPMENT_STATUS[s.returnTrip.status]?.label ?? s.returnTrip.status).toLowerCase()}).
            </Alert>
          )}
          {s.decision === "RETURN" && !["RETURNED", "PICKED_UP", "CANCELLED"].includes(s.status) && (
            <Alert kind="warn">
              This item must go back to the sender. When all its boxes are scanned in at {s.destBranch.name} (or marked
              as lost), the trip back starts by itself.
            </Alert>
          )}
          {s.status === "CANCELLED" && <Alert kind="danger">Cancelled: {s.cancelReason}</Alert>}
          {on("damage") && s.damages.some((r) => !r.lost) && (
            <Alert kind="danger">This item has a damage report. See &quot;Damage&quot; below.</Alert>
          )}
          <StepLine status={s.status} />
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/50">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-slate-500">From</div>
              <div className="font-medium [overflow-wrap:anywhere]">{s.originBranch.name}</div>
              <div className="text-xs text-slate-500">{s.originBranch.city.name}</div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1 text-right">
              <div className="text-xs text-slate-500">Pickup at</div>
              <div className="font-medium [overflow-wrap:anywhere]">{s.destBranch.name}</div>
              <div className="text-xs text-slate-500">{s.destBranch.city.name}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 *:min-w-0">
            {/* Phone: each person has a whole line, so Call and WhatsApp fit side by side. */}
            <Field label="Sender" className={clsx(on("contact_buttons") && "max-sm:col-span-2")}>
              <div className={PERSON}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-medium">
                    <span className="[overflow-wrap:anywhere]">{s.sender.name}</span>
                    {s.senderLoyalty && (
                      <LoyaltyBadge
                        count={s.senderLoyalty.count}
                        color={s.senderLoyalty.color}
                        level={s.senderLoyalty.level}
                      />
                    )}
                  </div>
                  <div className="text-slate-500">{s.sender.phone}</div>
                </div>
                <ContactButtons name={s.sender.name} phone={s.sender.phone} className="shrink-0 sm:mt-1.5" />
              </div>
            </Field>
            <Field label="Receiver" className={clsx(on("contact_buttons") && "max-sm:col-span-2")}>
              <div className={PERSON}>
                <div className="min-w-0">
                  <div className="font-medium [overflow-wrap:anywhere]">{s.receiver.name}</div>
                  <div className="text-slate-500">{s.receiver.phone}</div>
                </div>
                <ContactButtons name={s.receiver.name} phone={s.receiver.phone} className="shrink-0 sm:mt-1.5" />
              </div>
            </Field>
            <Field label="Saved">
              <div>{date(s.createdAt, true)}</div>
              <div className="text-slate-500">by {s.createdByName}</div>
            </Field>
            <Field label="Flight batch">
              {s.batch ? (
                <div>
                  {s.batch.code}
                  {s.batch.flightNumber && ` · ${s.batch.flightNumber}`}
                </div>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">Not in a batch</span>
              )}
            </Field>
          </div>
          {s.note && (
            <Field label="Note">
              <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{s.note}</div>
            </Field>
          )}

          <div>
            <h3 className="mb-2 font-semibold">Boxes ({s.boxes.length})</h3>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {s.boxes.map((b) => (
                <div key={b.id} className="flex items-center gap-3 p-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded bg-slate-100 text-xs font-bold dark:bg-slate-800">
                    {b.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="font-mono text-xs font-semibold"
                      title="Box code. It is on the sticker of this box."
                    >
                      {s.code}-{b.number}
                    </div>
                    <div className="[overflow-wrap:anywhere]">{b.description}</div>
                    <div className="text-xs text-slate-500">
                      {b.weightKg ? `${b.weightKg} kg · ` : ""}Value {b.declaredValue.toLocaleString("en-US")} ·{" "}
                      {[
                        b.airportOutAt && "given to airline",
                        b.airportInAt && "collected at airport",
                        b.branchInAt && "at branch",
                      ]
                        .filter(Boolean)
                        .join(" → ") || "not scanned yet"}
                    </div>
                  </div>
                  {b.photoUrl && (
                    <button
                      onClick={() => setPhoto(b.photoUrl)}
                      className="text-slate-400 hover:text-brand"
                      aria-label="See photo"
                    >
                      <ImageIcon className="h-4 w-4" />
                    </button>
                  )}
                  <LostBox s={s} box={b} onDone={reload} />
                  <span className="font-medium">{formatMoney(b.price, s.currency)}</span>
                </div>
              ))}
            </div>
          </div>

          {on("damage") && <DamageOnShipment s={s} onPhoto={setPhoto} />}

          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex justify-between">
              <span className="text-slate-500">Price</span>
              <span>{formatMoney(s.subtotal, s.currency)}</span>
            </div>
            {s.loyaltyDiscount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>
                  Loyalty ({s.loyaltyPercent}% off, shipment {s.loyaltyNo} of this sender)
                </span>
                <span>− {formatMoney(s.loyaltyDiscount, s.currency)}</span>
              </div>
            )}
            {s.loyaltyRemoved && (
              <div className="text-xs text-slate-500">
                Loyalty discount removed by {s.loyaltyRemovedBy}: {s.loyaltyRemoved}. The sender's next shipment gets
                it.
              </div>
            )}
            {s.discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Discount ({s.discountReason})</span>
                <span>− {formatMoney(s.discount, s.currency)}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between font-semibold">
              <span>Total</span>
              <span>{formatMoney(s.total, s.currency)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">{s.payer === "SENDER" ? "Sender pays" : "Receiver pays"}</span>
              {due > 0 ? (
                <Badge color="amber">
                  Still to pay: {formatMoney(due, s.currency)}
                  {!payHere && can("payments.take")
                    ? ` (at ${(s.payer === "SENDER" ? s.originBranch : s.destBranch).name})`
                    : ""}
                </Badge>
              ) : (
                <Badge color="green">Paid</Badge>
              )}
            </div>
            {s.payments.map((p) => (
              <div key={p.id} className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <span>
                  {date(p.at, true)} · {p.paymentType.name} · {p.userName}
                </span>
                {p.proofUrl && (
                  <button onClick={() => setPhoto(p.proofUrl)} className="tap text-brand hover:underline">
                    proof
                  </button>
                )}
                <span className="ml-auto">{formatMoney(p.amount, p.currency)}</span>
              </div>
            ))}
          </div>

          <div>
            <h3 className="mb-2 font-semibold">History</h3>
            <ol className="relative ml-2 border-l border-slate-200 dark:border-slate-700">
              <li className="mb-3 ml-4">
                <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full bg-slate-400" />
                <div>Saved at {s.originBranch.name}</div>
                <div className="text-xs text-slate-500">{date(s.createdAt, true)}</div>
              </li>
              {s.scans.map((sc) => (
                <li key={sc.id} className="mb-3 ml-4">
                  <span
                    className={clsx(
                      "absolute -left-1.5 mt-1 h-3 w-3 rounded-full",
                      sc.step === "PICKED_UP"
                        ? "bg-violet-500"
                        : sc.step === "BRANCH_IN"
                          ? "bg-emerald-500"
                          : "bg-blue-500",
                    )}
                  />
                  <div>
                    {STEP_LABEL[sc.step] ?? sc.step}
                    {sc.boxNumber ? ` (box ${s.code}-${sc.boxNumber})` : ""}
                  </div>
                  <div className="text-xs text-slate-500">
                    {date(sc.at, true)} · {sc.userName}
                  </div>
                </li>
              ))}
              {s.pickedUpAt && (
                <li className="ml-4">
                  <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full bg-violet-500" />
                  <div>Given to {s.pickedUpBy === "receiver" ? "the receiver" : s.pickedUpBy}</div>
                  <div className="text-xs text-slate-500">{date(s.pickedUpAt, true)}</div>
                </li>
              )}
            </ol>
          </div>

          {on("messages") && (
            <div>
              <h3 className="mb-2 font-semibold">Messages</h3>
              {s.messages.length === 0 ? (
                <p className="text-slate-500">No messages.</p>
              ) : (
                <div className="space-y-1">
                  {s.messages.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-700"
                    >
                      <span className="font-medium">{MSG_LABEL[m.kind] ?? m.kind}</span>
                      <Badge color={m.status === "SENT" ? "green" : m.status === "FAILED" ? "red" : "gray"}>
                        {m.status === "SENT"
                          ? `Sent (${m.channel === "WHATSAPP" ? "WhatsApp" : "SMS"})`
                          : m.status === "FAILED"
                            ? "Failed"
                            : m.status === "OFF"
                              ? "Not sent"
                              : "Waiting"}
                      </Badge>
                      {can("messages.resend") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-auto"
                          icon={<Send className="h-3 w-3" />}
                          loading={sending === m.id}
                          onClick={() => resend(m.id)}
                        >
                          Resend
                        </Button>
                      )}
                      {m.error && <p className="basis-full text-slate-500">{messageNote(m.error)}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {edit && s && (
        <EditShipment
          s={s}
          onFail={refresh}
          onClose={() => setEdit(false)}
          onSaved={() => {
            setEdit(false);
            reload();
          }}
        />
      )}
      {cancel && s && (
        <CancelShipment
          s={s}
          onFail={refresh}
          onClose={() => setCancel(false)}
          onDone={() => {
            setCancel(false);
            reload();
          }}
        />
      )}
      {pay && s && (
        <TakePayment
          s={s}
          due={due}
          countryId={payBranch!.city.countryId}
          onFail={refresh}
          onClose={() => setPay(false)}
          onDone={() => {
            setPay(false);
            reload();
          }}
        />
      )}
      {damage && s && (
        <ReportDamage
          s={s}
          onClose={() => setDamage(false)}
          onDone={() => {
            setDamage(false);
            reload();
          }}
        />
      )}
      {ask && s && (
        <AskOwner
          s={s}
          onFail={refresh}
          onClose={() => setAsk(false)}
          onDone={() => {
            setAsk(false);
            reload();
          }}
        />
      )}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo" wide>
        {photo && <img src={photo} alt="" className="mx-auto max-h-[70vh] rounded" />}
      </Modal>
    </SidePanel>
  );
}

type EditBox = {
  id: string;
  number: number;
  description: string;
  declaredValue: number | string; // a number at first, then text while the person types
  photoUrl: string | null;
  categoryId: string;
  weightKg: string;
};

/** After a save that did not work: load the shipment again. */
type OnFail = () => Promise<Shipment | undefined>;

const toEdit = (b: Shipment["boxes"][number]): EditBox => ({
  id: b.id,
  number: b.number,
  description: b.description,
  declaredValue: b.declaredValue,
  photoUrl: b.photoUrl,
  categoryId: b.categoryId,
  weightKg: b.weightKg == null ? "" : String(b.weightKg),
});

function EditShipment({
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
  const [receiver, setReceiver] = useState({ phone: s.receiver.phone, name: s.receiver.name });
  const [destBranchId, setDest] = useState(s.destBranchId);
  const [note, setNote] = useState(s.note);
  const [boxes, setBoxes] = useState<EditBox[]>(s.boxes.map(toEdit));
  const [typeId, setTypeId] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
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
  const total = round2(subtotal - loyaltyOff - s.discount);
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
              .map(({ id, description, declaredValue, photoUrl, categoryId, weightKg }) => ({
                id,
                description,
                declaredValue,
                photoUrl,
                categoryId,
                weightKg,
              })),
          },
          boxes: mine.map((b) => ({
            id: b.id,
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
            <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
              <Field label="What is inside">
                <Input
                  data-field="description"
                  aria-label={`Box ${b.number}: what is inside`}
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

function CancelShipment({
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

function AskOwner({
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
