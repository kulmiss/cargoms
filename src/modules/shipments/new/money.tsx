"use client";
// New shipment: who pays and how, and the live price with the Save button.
import { Printer, Wallet } from "lucide-react";
import { typedNumber, formatMoney } from "@/lib/money";
import { Alert, Button, Field, Input, Select, Textarea, clsx } from "@/components/ui";
import { TOO_MUCH } from "@/modules/shipments/new/shared";
import { Later } from "@/modules/shipments/new/parts";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import { Section } from "@/modules/shipments/new/section";
import type { ReadyForm } from "@/modules/shipments/new/use-new-shipment";

/** Who pays, how, the discount and the note. */
export function PaymentPart({ f }: { f: ReadyForm }) {
  const {
    takesMoney,
    fd,

    payer,
    setPayer,
    currency,
    setCurrency,
    paymentTypeId,
    setPaymentTypeId,
    proofUrl,
    setProofUrl,
    discount,
    setDiscount,
    discountReason,
    setDiscountReason,
    note,
    setNote,

    wrongAt,
    currencies,
    payTypes,
    payType,
    tooMuch,
  } = f;

  return (
    <Section icon={<Wallet className="h-4 w-4" />} title="Payment">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(["SENDER", "RECEIVER"] as const).map((p) => (
            <button
              key={p}
              disabled={p === "SENDER" && !takesMoney}
              onClick={() => setPayer(p)}
              aria-pressed={payer === p}
              className={clsx(
                "rounded-lg border-2 p-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50",
                payer === p ? "border-brand bg-brand-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700",
              )}
            >
              <div className="font-semibold">{p === "SENDER" ? "Sender pays now" : "Receiver pays at pickup"}</div>
              <div className="text-xs text-slate-500">
                {p === "SENDER"
                  ? takesMoney
                    ? "Take the money now."
                    : "You cannot take money."
                  : "Money is taken at the pickup branch."}
              </div>
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Money type">
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={currencies.length < 2}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          {payer === "SENDER" && (
            <Field label="How does the sender pay?">
              <Select
                value={paymentTypeId}
                onChange={(e) => {
                  setPaymentTypeId(e.target.value);
                  setProofUrl(null);
                }}
              >
                {payTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        {payer === "SENDER" && payType?.needsPhoto && (
          <PhotoPick label="Photo of payment proof (needed)" value={proofUrl} onChange={setProofUrl} folder="proof" />
        )}
        {fd.discounts && (
          <Later label="Add a discount" open={!!discount || !!wrongAt("discount")}>
            <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
              <Field label="Discount" error={wrongAt("discount") ?? (tooMuch ? TOO_MUCH : null)}>
                <Input
                  data-field="discount"
                  inputMode="decimal"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0"
                />
              </Field>
              <Field label="Reason for discount" error={wrongAt("discountReason")}>
                <Input
                  data-field="discountReason"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  disabled={!typedNumber(discount)}
                  placeholder="Why?"
                />
              </Field>
            </div>
          </Later>
        )}
        <Later label="Add a note" open={!!note}>
          <Field label="Note (optional)">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </Later>
      </div>
    </Section>
  );
}

/** The live price and Save. On a phone it stays at the bottom. */
export function Summary({ f }: { f: ReadyForm }) {
  const {
    on,

    destId,
    boxes,
    payer,
    currency,
    busy,
    error,
    printing,
    photoGoes,
    lines,
    loyNow,
    loyOff,
    disc,
    net,
    vat,
    vatPercent,
    total,
    warnings,
    save,
  } = f;

  return (
    <aside className="lg:sticky lg:top-[calc(var(--head,3.5rem)+1.5rem)] lg:self-start">
      <div className="card p-4">
        <div className="text-sm font-semibold">Price</div>
        <div className="mt-3 space-y-1.5 text-sm">
          {boxes.map((b, i) => (
            <div key={b.key} className="flex justify-between gap-2">
              <span className="truncate text-slate-500">
                Box {i + 1} · {lines[i].cat?.name ?? "—"}
              </span>
              <span className={clsx(lines[i].price == null && "text-slate-400")}>
                {lines[i].price == null ? "—" : formatMoney(lines[i].price, currency)}
              </span>
            </div>
          ))}
          {loyOff > 0 && (
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <span>Loyalty ({loyNow!.percent}% off)</span>
              <span>− {formatMoney(loyOff, currency)}</span>
            </div>
          )}
          {disc > 0 && (
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <span>Discount</span>
              <span>− {formatMoney(disc, currency)}</span>
            </div>
          )}
          {vat > 0 && (
            <>
              <div className="flex justify-between">
                <span className="text-slate-500">Price before VAT</span>
                <span>{formatMoney(net, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">VAT ({vatPercent}%)</span>
                <span>+ {formatMoney(vat, currency)}</span>
              </div>
            </>
          )}
        </div>
        {warnings.length > 0 && (
          <Alert kind="warn" className="mt-3">
            {warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
            <div className="mt-1 text-xs">You can still save.</div>
          </Alert>
        )}
        {/* Phones and tablets: this part stays at the bottom of the screen, so the price and Save are always there. */}
        <div
          data-own-bar
          className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:m-0 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-3 max-lg:bg-white max-lg:px-3 max-lg:py-2.5 max-lg:shadow-[0_-4px_14px_rgb(0_0_0/0.08)] max-lg:sm:px-5 max-lg:dark:bg-slate-900"
        >
          <div>
            <div className="flex items-end justify-between max-lg:flex-wrap max-lg:justify-start max-lg:gap-x-2">
              <span className="text-sm text-slate-500">Total</span>
              <span className="whitespace-nowrap text-2xl font-bold tracking-tight max-lg:text-xl">
                {formatMoney(total, currency)}
              </span>
            </div>
            <div className="mt-1 text-right text-xs text-slate-500 max-lg:mt-0 max-lg:text-left">
              {payer === "SENDER" ? "Sender pays now" : "Receiver pays at pickup"}
              {vat > 0 && " · with VAT"}
            </div>
          </div>
          {error && (
            <Alert
              kind="danger"
              className="mt-3 max-lg:order-first max-lg:col-span-full max-lg:mb-2 max-lg:mt-0 max-lg:max-h-28 max-lg:overflow-y-auto"
            >
              {error}
            </Alert>
          )}
          <Button
            size="lg"
            className="mt-4 w-full max-lg:mt-0 max-lg:w-auto"
            loading={(busy && !printing) || photoGoes}
            onClick={() => void save()}
            disabled={!destId || busy}
          >
            Save shipment
          </Button>
          {/* Not on phones and tablets: there the print page is a new tab, and the browser stops it after the wait. */}
          {on("printing") && (
            <Button
              size="lg"
              variant="secondary"
              className="mt-2 w-full max-lg:hidden pointer-coarse:hidden"
              icon={<Printer className="h-5 w-5" />}
              loading={busy && printing}
              onClick={() => void save(true)}
              disabled={!destId || busy || photoGoes}
            >
              Save and print
            </Button>
          )}
          {!destId && (
            <p className="mt-2 text-center text-xs text-slate-500 max-lg:col-span-full max-lg:mt-1 max-lg:text-left">
              Pick the pickup branch first.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
