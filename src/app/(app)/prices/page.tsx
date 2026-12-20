"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ArrowRight, Copy, Plus, ArrowLeftRight } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Toggle,
  useToast,
} from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as CategoriesGet } from "@/app/api/v1/categories/route";
import type { GET as CitiesGet } from "@/app/api/v1/cities/route";
import type { GET as PricesGet } from "@/app/api/v1/prices/route";
import type { POST as PricesCopyPost } from "@/app/api/v1/prices/copy/route";
import type { PUT as PricesPut } from "@/app/api/v1/prices/route";

/** Without from and to, the answer is the list of routes. With them, it is the prices of one route. */
type Prices = ApiData<typeof PricesGet>;
type City = ApiData<typeof CitiesGet>["cities"][number];
type Category = ApiData<typeof CategoriesGet>["categories"][number];

const MODE_LABEL: Record<string, string> = { ITEM: "Per box", KG: "Per kg", FIXED: "Fixed price" };

export default function PricesPage() {
  const { data: cityData } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { data: catData, mutate: mutateCats } = useSWR<ApiData<typeof CategoriesGet>>("/categories", fetcher);
  const { data: overview, mutate: mutateOverview } = useSWR<Extract<Prices, { routes: unknown }>>("/prices", fetcher);
  const cities = cityData?.cities ?? [];
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [catOpen, setCatOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  useEffect(() => {
    if (cities.length >= 2 && !from) {
      setFrom(cities[0].id);
      setTo(cities[1].id);
    }
  }, [cities, from]);
  const fromCity = cities.find((c) => c.id === from);
  const toCity = cities.find((c) => c.id === to);
  const has = new Map<string, number>((overview?.routes ?? []).map((r) => [`${r.fromCityId}>${r.toCityId}`, r.count]));

  return (
    <div>
      <PageHeader
        title="Prices"
        sub="Only the owner and super admin can change prices. Prices can be different for each route."
        actions={
          <>
            <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCatOpen(true)}>
              Categories
            </Button>
          </>
        }
      />
      {cities.length < 2 ? (
        <Alert>First add at least 2 cities on the Branches page.</Alert>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="card p-4">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="From city" className="min-w-40 flex-1">
                <Select value={from} onChange={(e) => setFrom(e.target.value)}>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                variant="ghost"
                className="mb-0.5"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
                title="Swap"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </Button>
              <Field label="To city" className="min-w-40 flex-1">
                <Select value={to} onChange={(e) => setTo(e.target.value)}>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                variant="secondary"
                icon={<Copy className="h-4 w-4" />}
                onClick={() => setCopyOpen(true)}
                disabled={from === to}
              >
                Copy from route
              </Button>
            </div>
            {from === to ? (
              <Alert className="mt-4" kind="warn">
                Pick two different cities.
              </Alert>
            ) : catData && fromCity && toCity ? (
              <PriceTable
                key={`${from}>${to}`}
                from={fromCity}
                to={toCity}
                categories={catData.categories}
                onSaved={mutateOverview}
              />
            ) : (
              <Skeleton />
            )}
          </div>
          <div className="card p-4">
            <h3 className="mb-2 text-sm font-semibold">Routes with prices</h3>
            <div className="max-h-[60vh] space-y-1 overflow-y-auto">
              {[...has.entries()].length === 0 && <p className="text-sm text-slate-500">No prices yet.</p>}
              {[...has.entries()].map(([k, n]) => {
                const [f, t] = k.split(">");
                const fc = cities.find((c) => c.id === f),
                  tc = cities.find((c) => c.id === t);
                if (!fc || !tc) return null;
                return (
                  <button
                    key={k}
                    onClick={() => {
                      setFrom(f);
                      setTo(t);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="font-medium">{fc.code}</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-medium">{tc.code}</span>
                    <span className="ml-auto text-xs text-slate-500">{n} prices</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {catOpen && (
        <Categories categories={catData?.categories ?? []} onClose={() => setCatOpen(false)} onChanged={mutateCats} />
      )}
      {copyOpen && (
        <CopyRoute
          cities={cities}
          from={from}
          to={to}
          onClose={() => setCopyOpen(false)}
          onDone={() => {
            setCopyOpen(false);
            mutateOverview();
            setFrom(from + "");
          }}
        />
      )}
    </div>
  );
}

function PriceTable({
  from,
  to,
  categories,
  onSaved,
}: {
  from: City;
  to: City;
  categories: Category[];
  onSaved: () => void;
}) {
  const { data, mutate } = useSWR<Extract<Prices, { prices: unknown }>>(`/prices?from=${from.id}&to=${to.id}`, fetcher);
  const currencies = useMemo(() => [...new Set([...from.country.currencies, ...to.country.currencies])], [from, to]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!data) return;
    const v: Record<string, string> = {};
    for (const c of categories)
      for (const cur of currencies)
        v[`${c.id}|${cur}`] = data.prices[c.id]?.[cur] != null ? String(data.prices[c.id][cur]) : "";
    setVals(v);
  }, [data, categories, currencies]);
  const save = async () => {
    setBusy(true);
    try {
      const items = Object.entries(vals).map(([k, v]) => {
        const [categoryId, currency] = k.split("|");
        return { categoryId, currency, amount: v.trim() === "" ? null : Number(v) };
      });
      if (items.some((i) => i.amount != null && (isNaN(i.amount) || i.amount < 0)))
        throw new Error("Prices must be numbers.");
      const r = await api<ApiData<typeof PricesPut>>("/prices", {
        method: "PUT",
        body: { fromCityId: from.id, toCityId: to.id, items },
      });
      toast.ok(r.changed ? `${r.changed} price(s) saved.` : "Nothing changed.");
      mutate();
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const active = categories.filter((c) => c.active);
  if (!data) return <Skeleton />;
  if (!active.length)
    return (
      <Alert className="mt-4">
        First add categories (for example: Small box, Large box per kg, Passport). Press "Categories".
      </Alert>
    );
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs text-slate-500">
        Sender pays → {from.country.currencies.join("/")}. Receiver pays → {to.country.currencies.join("/")}. Leave
        empty if there is no price.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="th">Category</th>
              <th className="th">Type</th>
              {currencies.map((c) => (
                <th key={c} className="th">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {active.map((c) => (
              <tr key={c.id}>
                <td className="td font-medium">{c.name}</td>
                <td className="td">
                  <Badge color={c.mode === "KG" ? "amber" : c.mode === "FIXED" ? "purple" : "gray"}>
                    {MODE_LABEL[c.mode]}
                  </Badge>
                </td>
                {currencies.map((cur) => (
                  <td key={cur} className="td">
                    <Input
                      inputMode="decimal"
                      className="h-9 w-28"
                      value={vals[`${c.id}|${cur}`] ?? ""}
                      onChange={(e) => setVals({ ...vals, [`${c.id}|${cur}`]: e.target.value })}
                      placeholder="—"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-end">
        <Button loading={busy} onClick={save}>
          Save prices
        </Button>
      </div>
    </div>
  );
}

function Categories({
  categories,
  onClose,
  onChanged,
}: {
  categories: Category[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState("");
  const [mode, setMode] = useState("ITEM");
  const toast = useToast();
  const add = async () => {
    try {
      await api("/categories", { body: { name, mode } });
      setName("");
      onChanged();
      toast.ok("Category added.");
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const patch = async (id: string, body: { mode?: string; active?: boolean }) => {
    try {
      await api(`/categories/${id}`, { method: "PATCH", body });
      onChanged();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <Modal open onClose={onClose} title="Categories" wide>
      <Alert className="mb-3">
        <b>Per box</b>: one price for each box. <b>Per kg</b>: price × weight (for big or heavy items).{" "}
        <b>Fixed price</b>: one price for special items, like a passport or a laptop.
      </Alert>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          className="min-w-48 flex-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New category, e.g. Passport"
        />
        <Select className="w-40" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="ITEM">Per box</option>
          <option value="KG">Per kg</option>
          <option value="FIXED">Fixed price</option>
        </Select>
        <Button onClick={add} disabled={name.trim().length < 2}>
          Add
        </Button>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {categories.map((c) => (
          <div key={c.id} className="flex items-center gap-3 py-2">
            <span className="flex-1 font-medium">{c.name}</span>
            <Select className="h-9 w-36" value={c.mode} onChange={(e) => patch(c.id, { mode: e.target.value })}>
              <option value="ITEM">Per box</option>
              <option value="KG">Per kg</option>
              <option value="FIXED">Fixed price</option>
            </Select>
            <Toggle checked={c.active} onChange={(v) => patch(c.id, { active: v })} label="In use" />
          </div>
        ))}
      </div>
    </Modal>
  );
}

function CopyRoute({
  cities,
  from,
  to,
  onClose,
  onDone,
}: {
  cities: City[];
  from: string;
  to: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [sf, setSf] = useState(cities[0]?.id);
  const [st, setSt] = useState(cities[1]?.id);
  const [back, setBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const n = (id: string) => cities.find((c) => c.id === id)?.name;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Copy prices to ${n(from)} → ${n(to)}`}
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api<ApiData<typeof PricesCopyPost>>("/prices/copy", {
                body: { fromCityId: from, toCityId: to, sourceFrom: sf, sourceTo: st, alsoBack: back },
              });
              toast.ok(`${r.count} price(s) copied.`);
              onDone();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Copy
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-500">Take all prices from this route:</p>
        <div className="flex gap-2">
          <Select value={sf} onChange={(e) => setSf(e.target.value)}>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select value={st} onChange={(e) => setSt(e.target.value)}>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <Checkbox label={`Also copy to the way back (${n(to)} → ${n(from)})`} checked={back} onChange={setBack} />
      </div>
    </Modal>
  );
}
