"use client";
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
import { fetcher } from "@/lib/client";
import { insideText } from "@/lib/item-tag";
import { useApp } from "@/components/app-context";
import { ContactButtons } from "@/components/contact-buttons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatMoney } from "@/lib/money";
import { NO_MORE_TO_PAY, SHIPMENT_STATUS, STEPS } from "@/lib/status";
import { Alert, Badge, Button, LinkButton, Field, Modal, SidePanel, Skeleton, clsx } from "@/components/ui";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import { ReportDamage, DamageOnShipment, DAMAGE_CLOSED } from "@/modules/damage/ui";
import { isAllLost } from "@/lib/lost";
import { LostBox } from "@/modules/lost/ui";
import { messageNote } from "@/lib/message-note";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import { type Shipment, StatusBadge, PERSON } from "@/modules/shipments/detail/shared";
import { EditShipment } from "@/modules/shipments/detail/edit";
import { CancelShipment, TakePayment, AskOwner } from "@/modules/shipments/detail/actions";

export { StatusBadge } from "@/modules/shipments/detail/shared";
export { TakePayment } from "@/modules/shipments/detail/actions";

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
  BRANCH_OUT: "Taken by the driver",
  AIRPORT_OUT: "Given to airline",
  AIRPORT_IN: "Collected at airport",
  BRANCH_GIVEN: "Driver says: given to the pickup branch",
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
  const { user } = useApp();
  const atOrigin = !!s && (user.allBranches || user.branchId === s.originBranchId);
  // Only the sending branch can change or cancel. Before, the pickup branch saw these buttons too, and at the end
  // the answer was "Shipment not found".
  const editable = s && atOrigin && (s.status === "SAVED" || s.status === "IN_BATCH");
  const due = s ? Math.max(0, s.total - s.paidAmount) : 0;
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="whitespace-nowrap font-mono text-lg">{s.code}</span>
            <StatusBadge
              status={s.status}
              late={!!s.lateAlertAt}
              normalEndAt={s.normalEndAt}
              long
              lost={isAllLost(s)}
              notPickedUp={!!s.notPickedUpAt}
            />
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
              !NO_MORE_TO_PAY.includes(s.status) && (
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
              {can("shipments.create") && !s.returnOfId && atOrigin && (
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
                    <div className="[overflow-wrap:anywhere]">{insideText(b)}</div>
                    <div className="text-xs text-slate-500">
                      {b.weightKg ? `${b.weightKg} kg · ` : ""}Value {b.declaredValue.toLocaleString("en-US")} ·{" "}
                      {[
                        b.takenAt && "taken by the driver",
                        b.airportOutAt && "given to airline",
                        b.airportInAt && "collected at airport",
                        b.givenAt && !b.branchInAt && "given to the branch by the driver, not scanned in yet",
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
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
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
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount ({s.discountReason})</span>
                <span>− {formatMoney(s.discount, s.currency)}</span>
              </div>
            )}
            {s.vat > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">VAT ({s.vatPercent}%)</span>
                <span>+ {formatMoney(s.vat, s.currency)}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between font-semibold">
              <span>Total</span>
              <span>{formatMoney(s.total, s.currency)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">{s.payer === "SENDER" ? "Sender pays" : "Receiver pays"}</span>
              {due > 0 && NO_MORE_TO_PAY.includes(s.status) ? (
                <Badge>Nothing to pay</Badge>
              ) : due > 0 ? (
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
