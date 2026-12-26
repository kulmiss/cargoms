"use client";
// New shipment: small parts of the form.
import { useState } from "react";
import { Plus, Gift } from "lucide-react";
import { Button, Checkbox, Field, Input, clsx } from "@/components/ui";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import type { LoyaltyInfo } from "@/modules/loyalty/service";

/**
 * Phones: a part that is not needed each time is closed behind a button, so the form is shorter.
 * Bigger screens always show it. open = something is in it, so it opens by itself (and then it stays open).
 */
export function Later({
  label,
  open,
  before,
  children,
}: {
  label: string;
  open: boolean;
  /** What is in it now, in one line. Empty = nothing to change yet: no button. */
  before?: string;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  if (open && !pressed) setPressed(true);
  const shown = open || pressed;
  const summary = before !== undefined;
  return (
    <>
      {!shown && summary && (
        <div className="flex items-center justify-between gap-2 text-sm sm:hidden">
          <span className="min-w-0 text-slate-500">{before || "None. Press Add if you used some."}</span>
          {before && (
            <Button size="sm" variant="ghost" onClick={() => setPressed(true)}>
              {label}
            </Button>
          )}
        </div>
      )}
      {!shown && !summary && (
        <Button
          variant="ghost"
          className="-ml-3 flex! text-brand! sm:hidden! dark:text-slate-200!"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setPressed(true)}
        >
          {label}
        </Button>
      )}
      <div className={clsx(!shown && "max-sm:hidden")}>{children}</div>
    </>
  );
}

/** One tap picks the city. Real radio buttons are under the look, so the arrow keys and screen readers work too. */
export function CityButtons({
  cities,
  value,
  onPick,
}: {
  cities: { id: string; name: string; code: string }[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="label">Pickup city</legend>
      <div className="flex flex-wrap gap-2">
        {cities.map((c) => (
          <label
            key={c.id}
            className={clsx(
              "relative flex min-h-10 cursor-pointer items-center rounded-lg border px-3 py-1.5 text-sm font-medium transition has-focus-visible:ring-2 has-focus-visible:ring-brand/40",
              value === c.id
                ? "border-brand bg-brand text-white"
                : "border-slate-300 bg-white hover:border-brand dark:border-slate-700 dark:bg-slate-800/70",
            )}
          >
            <input
              type="radio"
              name="pickup-city"
              value={c.id}
              checked={value === c.id}
              onChange={() => onPick(c.id)}
              aria-label={`${c.name} (${c.code})`}
              className="absolute inset-0 cursor-pointer appearance-none opacity-0"
            />
            {c.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// The loyalty message under the sender: how many shipments, and the discount when it is ready.
export function LoyaltyBox({
  info,
  canRemove,
  remove,
  setRemove,
  reason,
  setReason,
}: {
  info: LoyaltyInfo;
  canRemove: boolean;
  remove: boolean;
  setRemove: (v: boolean) => void;
  reason: string;
  setReason: (v: string) => void;
}) {
  const sent = `This customer has sent ${info.count} shipment${info.count === 1 ? "" : "s"}. This is number ${info.no}.`;
  if (info.ready) {
    return (
      <div
        className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/40"
        role="status"
      >
        <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
          <Gift className="h-4 w-4" aria-hidden /> Loyalty discount: {info.percent}% off
        </div>
        <p className="mt-1 text-emerald-900 dark:text-emerald-200">
          {sent}{" "}
          {remove ? "The discount is removed. The next shipment gets it." : `This customer gets ${info.percent}% off.`}
        </p>
        {canRemove && (
          <div className="mt-2">
            <Checkbox label="Remove the loyalty discount (set it to 0)" checked={remove} onChange={setRemove} />
          </div>
        )}
        {remove && (
          <Field label="Why do you remove it?" className="mt-2">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Short reason"
              maxLength={200}
            />
          </Field>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60" role="status">
      <LoyaltyBadge count={info.count} color={info.level?.color} level={info.level?.name} className="mt-0.5" />
      <div>
        <p>{sent}</p>
        {info.moreAfterThis != null && (
          <p className="text-slate-600 dark:text-slate-300">
            After this one, {info.moreAfterThis} more shipment{info.moreAfterThis === 1 ? "" : "s"} to get{" "}
            {info.morePercent}% off.
          </p>
        )}
      </div>
    </div>
  );
}
