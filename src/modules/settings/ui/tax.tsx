"use client";
// Settings, tab TIN and VAT: the tax numbers and the VAT percent, for each country.
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/client";
import { Alert, Button, Empty, Field, Input, Skeleton, Toggle, useToast } from "@/components/ui";
import { addVat, TAX_LIMITS as TL, type CountryTax } from "@/lib/tax";
import { formatMoney, typedNumber } from "@/lib/money";
import type { ApiData } from "@/lib/api-types";
import type { GET as TaxGet, PUT as TaxPut } from "@/app/api/v1/settings/tax/route";

type Country = ApiData<typeof TaxGet>["countries"][number];

export function Tax({ onSaved }: { onSaved: () => void }) {
  // Countries with something typed that is not saved yet. Saving one country must not forget the others.
  const open = useRef(new Set<string>());
  const { data, mutate } = useSWR<ApiData<typeof TaxGet>>("/settings/tax", fetcher, { revalidateOnFocus: false });
  if (!data) return <Skeleton />;
  return (
    <div className="max-w-3xl space-y-4">
      <Alert>
        Each country has its own numbers. An item uses the numbers of the country it is sent from. A change is only for
        new items: old items and receipts stay the same. Ask your accountant which numbers and percent are right.
      </Alert>
      {data.countries.map((c) => (
        <CountryCard
          key={c.id}
          c={c}
          onTyped={(typed) => {
            if (typed) open.current.add(c.id);
            else open.current.delete(c.id);
          }}
          onSaved={() => {
            open.current.delete(c.id);
            if (!open.current.size) onSaved();
            void mutate();
          }}
        />
      ))}
      {!data.countries.length && (
        <div className="card">
          <Empty title="No countries yet" text="Add a country on the Branches page first." />
        </div>
      )}
    </div>
  );
}

function CountryCard({ c, onTyped, onSaved }: { c: Country; onTyped: (typed: boolean) => void; onSaved: () => void }) {
  const [was, setWas] = useState<CountryTax>(c.tax); // what is saved, as this window knows it
  const [tin, setTin] = useState(c.tax.tin);
  const [vatNo, setVatNo] = useState(c.tax.vatNo);
  const [vatOn, setVatOn] = useState(c.tax.vatOn);
  const [percent, setPercent] = useState(c.tax.vatPercent ? String(c.tax.vatPercent) : "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const p = typedNumber(percent);
  const good = p !== null && p > 0 && p <= TL.maxPercent; // not true for a number we cannot read
  const wrong = percent.trim() !== "" && !(p !== null && p >= 0 && p <= TL.maxPercent);
  const problem = wrong
    ? `Please type a number from 0 to ${TL.maxPercent}, like 15.`
    : vatOn && !good
      ? "Please type the VAT percent."
      : null;
  const money = c.currencies[0] ?? "";
  const example = good ? addVat(1000, p) : null;

  // Only what this person changed is sent (see the server).
  const now: CountryTax = { tin: tin.trim(), vatNo: vatNo.trim(), vatOn, vatPercent: p ?? 0 };
  const changes = Object.fromEntries(
    Object.entries(now).filter(([k, v]) => v !== was[k as keyof CountryTax]),
  ) as Partial<CountryTax>;
  const typed = Object.keys(changes).length > 0;
  useEffect(() => {
    onTyped(typed);
  });

  const save = async () => {
    setBusy(true);
    try {
      const { tax } = await api<ApiData<typeof TaxPut>>("/settings/tax", {
        method: "PUT",
        body: { countryId: c.id, ...changes },
      });
      // Show what is saved now, also what somebody else changed. But a box where the person typed more in the
      // meantime (slow internet) stays as it is: that is not saved yet.
      const show =
        <T,>(sent: T, saved: T) =>
        (box: T) =>
          box === sent ? saved : box;
      setWas(tax);
      setTin(show(tin, tax.tin));
      setVatNo(show(vatNo, tax.vatNo));
      setVatOn(show(vatOn, tax.vatOn));
      setPercent(show(percent, tax.vatPercent ? String(tax.vatPercent) : ""));
      toast.ok("Saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card space-y-4 p-5" aria-label={c.name}>
      <h2 className="font-semibold">{c.name}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="TIN number"
          hint="The tax number of the company. It shows on each new receipt. Empty = not shown."
        >
          <Input data-field="tin" value={tin} maxLength={TL.maxNumber} onChange={(e) => setTin(e.target.value)} />
        </Field>
        <Field label="VAT number" hint="It shows on the receipt when VAT is on.">
          <Input data-field="vatNo" value={vatNo} maxLength={TL.maxNumber} onChange={(e) => setVatNo(e.target.value)} />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <div>
          <div className="font-medium">Add VAT to the price</div>
          <div className="text-sm text-slate-500">
            VAT is a tax that the customer pays. It comes on top of the price, after discounts.
          </div>
        </div>
        <Toggle checked={vatOn} onChange={setVatOn} label={`Add VAT to the price in ${c.name}`} />
      </div>
      <Field label="VAT percent" error={problem}>
        <Input
          data-field="vatPercent"
          inputMode="decimal"
          className="w-32"
          value={percent}
          placeholder="0"
          onChange={(e) => setPercent(e.target.value)}
        />
      </Field>
      {vatOn && example && (
        <p className="text-sm text-slate-500">
          Example: price {formatMoney(1000, money)} + VAT {formatMoney(example.vat, money)} = the customer pays{" "}
          <b>{formatMoney(example.total, money)}</b>.
        </p>
      )}
      {vatOn && !vatNo.trim() && <Alert kind="warn">VAT is on, but there is no VAT number for the receipt.</Alert>}
      <div className="flex justify-end">
        <Button loading={busy} disabled={!!problem} onClick={save}>
          Save {c.name}
        </Button>
      </div>
    </section>
  );
}
