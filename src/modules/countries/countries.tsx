"use client";
// Branches and places > Countries: the list, and the window to add or change a country.
import { useState } from "react";
import useSWR from "swr";
import { Pencil, Plus } from "lucide-react";
import { api, fetcher, errorText, onlyChanged } from "@/lib/client";
import { phoneSize } from "@/lib/phone";
import { Button, Empty, Field, Input, Modal, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as CountriesGet } from "@/app/api/v1/countries/route";

type Data = ApiData<typeof CountriesGet>;
type Country = Data["countries"][number];
type Known = Data["known"][number];

export function Countries() {
  const { data, mutate } = useSWR<Data>("/countries", fetcher);
  const [edit, setEdit] = useState<Country | "new" | null>(null);
  return (
    <>
      <DataTable
        id="countries"
        rows={data?.countries}
        search={{ placeholder: "Search countries" }}
        actions={
          <>
            <span className="text-sm text-slate-500 max-sm:order-last">Only the super admin can add countries.</span>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEdit("new")}>
              Add country
            </Button>
          </>
        }
        empty={<Empty title="No countries yet" text="Add the first country, for example Ethiopia." />}
        columns={[
          {
            key: "name",
            label: "Country",
            mobile: "title",
            canHide: false,
            sort: (x) => x.name,
            text: (x) => `${x.name} ${x.phoneCode} ${x.currencies.join(" ")} ${x.timeZone}`,
            render: (x) => x.name,
          },
          { key: "phone", label: "Phone", render: (x) => `${x.phoneCode} + ${phoneSize(x)} numbers` },
          { key: "money", label: "Money", render: (x) => x.currencies.join(", ") },
          { key: "tz", label: "Time zone", sort: (x) => x.timeZone, render: (x) => x.timeZone },
          { key: "cities", label: "Cities", sort: (x) => x.cities.length, render: (x) => x.cities.length },
          {
            key: "act",
            label: "",
            wide: true,
            className: "text-right",
            render: (x) => (
              <Button
                size="sm"
                variant="ghost"
                icon={<Pencil className="h-3.5 w-3.5" />}
                aria-label={`Change ${x.name}`}
                onClick={() => setEdit(x)}
              >
                Change
              </Button>
            ),
          },
        ]}
      />
      {edit && data && (
        <CountryForm
          country={edit === "new" ? null : edit}
          known={data.known.filter((k) => !data.countries.some((c) => c.code === k.code))}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            mutate();
          }}
        />
      )}
    </>
  );
}

const toForm = (c: Known | Country) => ({
  code: c.code,
  name: c.name,
  phoneCode: c.phoneCode,
  numbers: phoneSize(c).replace(" to ", "-"),
  currencies: c.currencies.join(", "),
  timeZone: c.timeZone,
});

function toBody(f: ReturnType<typeof toForm>) {
  const n = /^\s*(\d+)\s*(?:(?:-|–|to)\s*(\d+)\s*)?$/i.exec(f.numbers);
  if (!n) throw new Error("Numbers after the code: write one number, like 9. If it can change, write it like 10-11.");
  return {
    code: f.code,
    name: f.name,
    phoneCode: f.phoneCode.trim(),
    phoneLength: Number(n[1]),
    phoneLengthMax: n[2] ? Number(n[2]) : null,
    currencies: f.currencies
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    timeZone: f.timeZone.trim(),
  };
}

function CountryForm({
  country,
  known,
  onClose,
  onSaved,
}: {
  country: Country | null; // null = add a new one
  known: Known[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState(country && toForm(country));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    if (!f) return; // the Save button is off until a country is picked
    setBusy(true);
    try {
      const body = toBody(f);
      if (country)
        await api(`/countries/${country.id}`, {
          method: "PATCH",
          body: { ...onlyChanged(body, toBody(toForm(country))), code: undefined },
        });
      else await api("/countries", { body });
      toast.ok(country ? "Country saved." : "Country added.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const box = (key: "name" | "phoneCode" | "numbers" | "currencies" | "timeZone", field: string = key) => (
    <Input data-field={field} value={f?.[key] ?? ""} onChange={(e) => f && setF({ ...f, [key]: e.target.value })} />
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={country ? "Change country" : "Add country"}
      cancel
      footer={
        <Button loading={busy} onClick={save} disabled={!f}>
          Save
        </Button>
      }
    >
      <div className="space-y-3">
        {!f ? (
          <PickCountry known={known} onPick={(k) => setF(toForm(k))} />
        ) : (
          <>
            {!country && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{f.name}</span>
                <Button size="sm" variant="ghost" onClick={() => setF(null)}>
                  Pick another country
                </Button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {country && (
                <Field label="Country name" className="sm:col-span-2">
                  {box("name")}
                </Field>
              )}
              <Field label="Phone code">{box("phoneCode")}</Field>
              <Field label="Numbers after the code" hint="Like 9. If it can change: 10-11.">
                {box("numbers", "phoneLength")}
              </Field>
              <Field label="Money types" hint="Split with commas, like USD, SOS.">
                {box("currencies")}
              </Field>
              <Field label="Time zone" hint="A big country can have many. Use the one of your branch.">
                {box("timeZone")}
              </Field>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Small letters without marks, so "turkiye" finds "Türkiye" and "cote" finds "Côte". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** All countries, with a search box. */
function PickCountry({ known, onPick }: { known: Known[]; onPick: (k: Known) => void }) {
  const [q, setQ] = useState("");
  const words = plain(q).trim();
  const list = known.filter((k) => plain(`${k.name} ${k.code} ${k.phoneCode}`).includes(words));
  return (
    <>
      <Field label="Pick a country">
        <Input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Type a name or phone code"
        />
      </Field>
      <ul className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">
        {list.map((k) => (
          <li key={k.code}>
            <button
              type="button"
              className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              onClick={() => onPick(k)}
            >
              <span>{k.name}</span>
              <span className="text-slate-500">{k.phoneCode}</span>
            </button>
          </li>
        ))}
        {!list.length && (
          <li className="px-3 py-4 text-sm text-slate-500">
            No country found. It may be in your list already, or try another word.
          </li>
        )}
      </ul>
    </>
  );
}
