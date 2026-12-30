"use client";
import { AddFirst } from "@/components/add-first";
import { useEffect, useMemo, useRef, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { ArrowRight, Copy, Percent, Plus, ArrowLeftRight } from "lucide-react";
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
import { useLeaveGuard } from "@/components/leave-guard";
import type { ApiData } from "@/lib/api-types";
import type { GET as CategoriesGet } from "@/app/api/v1/categories/route";
import type { GET as CitiesGet } from "@/app/api/v1/cities/route";
import type { GET as PricesGet } from "@/app/api/v1/prices/route";
import type { POST as PricesCopyPost } from "@/app/api/v1/prices/copy/route";
import type { POST as ChangeAllPost } from "@/app/api/v1/prices/change-all/route";
import { ROUND_STEPS } from "@/lib/price-change";
import { BAD_NUMBER, typedNumber, formatMoney } from "@/lib/money";
import type { PUT as PricesPut } from "@/app/api/v1/prices/route";
import { many } from "@/lib/plural";

/** Without from and to, the answer is the list of routes. With them, it is the prices of one route. */
type Prices = ApiData<typeof PricesGet>;
type City = ApiData<typeof CitiesGet>["cities"][number];
type Category = ApiData<typeof CategoriesGet>["categories"][number];

const MODE_LABEL: Record<string, string> = { ITEM: "Per box", KG: "Per kg", FIXED: "Fixed price" };

export default function PricesPage() {
  const { mutate: mutateAll } = useSWRConfig();
  const { data: cityData } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { data: catData, mutate: mutateCats } = useSWR<ApiData<typeof CategoriesGet>>("/categories", fetcher);
  const { data: overview, mutate: mutateOverview } = useSWR<Extract<Prices, { routes: unknown }>>("/prices", fetcher);
  const cities = cityData?.cities ?? [];
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [catOpen, setCatOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const [version, setVersion] = useState(0); // +1 after "change all" or "copy": the price table loads again
  useEffect(() => {
    if (cities.length >= 2 && !from) {
      setFrom(cities[0].id);
      setTo(cities[1].id);
    }
  }, [cities, from]);
  const guard = useLeaveGuard("The prices are not saved.");
  const table = useRef<HTMLDivElement>(null);
  const priceListsChanged = () => {
    // Forget all saved price answers, then load again. Else the table still shows the old prices.
    void mutateAll((k) => typeof k === "string" && k.startsWith("/prices"), undefined, { revalidate: true });
    setVersion((v) => v + 1);
  };
  const goRoute = (f: string, t: string) =>
    guard.check(() => {
      setFrom(f);
      setTo(t);
    });
  const fromCity = cities.find((c) => c.id === from);
  const toCity = cities.find((c) => c.id === to);
  const has = new Map<string, number>((overview?.routes ?? []).map((r) => [`${r.fromCityId}>${r.toCityId}`, r.count]));

  return (
    <div>
      {guard.dialog}
      <PageHeader
        title="Prices"
        sub="Only the owner and super admin can change prices. Prices can be different for each route."
        actions={
          <>
            <Button
              icon={<Percent className="h-4 w-4" />}
              onClick={() => guard.check(() => setAllOpen(true))}
              disabled={!has.size}
            >
              Change all prices
            </Button>
            <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setCatOpen(true)}>
              Categories
            </Button>
          </>
        }
      />
      {/* Not loaded is not "no cities". Before, no internet said "First add at least 2 cities". */}
      {!cityData ? (
        <div className="card">
          <Skeleton rows={8} />
        </div>
      ) : cities.length < 2 ? (
        <AddFirst text="First add at least 2 cities." link="Open Cities" href="/places?tab=cities" />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px]">
          <div ref={table} className="card min-w-0 scroll-mt-[calc(var(--head)+0.75rem)] p-4">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="From city" className="min-w-[min(100%,12rem)] flex-1">
                <Select value={from} onChange={(e) => goRoute(e.target.value, to)}>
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
                onClick={() => goRoute(to, from)}
                title="Swap"
                aria-label="Swap the two cities"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </Button>
              <Field label="To city" className="min-w-[min(100%,12rem)] flex-1">
                <Select value={to} onChange={(e) => goRoute(from, e.target.value)}>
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
                onClick={() => guard.check(() => setCopyOpen(true))}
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
              <div {...guard.watch}>
                <PriceTable
                  key={`${from}>${to}#${version}`}
                  from={fromCity}
                  to={toCity}
                  categories={catData.categories}
                  onSaved={() => {
                    guard.saved();
                    mutateOverview();
                  }}
                />
              </div>
            ) : (
              <Skeleton />
            )}
          </div>
          <div className="card p-4">
            <h2 className="mb-2 text-sm font-semibold">Routes with prices</h2>
            <div className="max-h-[60vh] space-y-1 overflow-y-auto">
              {!overview && <Skeleton rows={4} />}
              {overview && !has.size && <p className="text-sm text-slate-500">No prices yet.</p>}
              {[...has.entries()].map(([k, n]) => {
                const [f, t] = k.split(">");
                const fc = cities.find((c) => c.id === f),
                  tc = cities.find((c) => c.id === t);
                if (!fc || !tc) return null;
                return (
                  <button
                    key={k}
                    onClick={() =>
                      guard.check(() => {
                        setFrom(f);
                        setTo(t);
                        // On a phone the prices are above this list. Go there, so the person sees them.
                        table.current?.scrollIntoView({ block: "start" });
                      })
                    }
                    aria-current={from === f && to === t ? "true" : undefined}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 aria-[current]:bg-slate-100 aria-[current]:text-brand dark:hover:bg-slate-800 dark:aria-[current]:bg-slate-800 dark:aria-[current]:text-[color-mix(in_srgb,var(--brand)_55%,white)]"
                  >
                    <span className="font-medium">{fc.name}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-label="to" />
                    <span className="font-medium">{tc.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-slate-500">{many(n, "price")}</span>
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
      {allOpen && (
        <ChangeAll
          categories={catData?.categories ?? []}
          currencies={[...new Set(cities.flatMap((c) => c.country.currencies))].sort()}
          onClose={() => setAllOpen(false)}
          onDone={() => {
            setAllOpen(false);
            priceListsChanged();
          }}
        />
      )}
      {copyOpen && (
        <CopyRoute
          cities={cities}
          from={from}
          to={to}
          onClose={() => setCopyOpen(false)}
          onDone={() => {
            setCopyOpen(false);
            priceListsChanged();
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
  const typed = useRef(new Set<string>());
  const latest = useRef(vals);
  useEffect(() => {
    latest.current = vals;
  }, [vals]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!data) return;
    const v: Record<string, string> = {};
    for (const c of categories)
      for (const cur of currencies)
        v[`${c.id}|${cur}`] = data.prices[c.id]?.[cur] != null ? String(data.prices[c.id][cur]) : "";
    // A new category, or fresh prices from the server, must not wipe what is typed but not saved.
    setVals((old) => {
      for (const k of typed.current) if (k in v && k in old) v[k] = old[k];
      return v;
    });
  }, [data, categories, currencies]);
  const save = async () => {
    setBusy(true);
    try {
      // Only the boxes that were typed in. Before, all prices on the screen were sent, so a price that another
      // manager had changed in the meantime went back to the old one.
      const sent = [...typed.current].filter((k) => k in vals).map((k) => [k, vals[k]]);
      const items = sent.map(([k, v]) => {
        const [categoryId, currency] = k.split("|");
        return { categoryId, currency, amount: typedNumber(v) };
      });
      if (items.some((i) => i.amount != null && (isNaN(i.amount) || i.amount < 0)))
        throw new Error(`Prices must be numbers. ${BAD_NUMBER}`);
      const r = await api<ApiData<typeof PricesPut>>("/prices", {
        method: "PUT",
        body: { fromCityId: from.id, toCityId: to.id, items },
      });
      toast.ok(r.changed ? `${many(r.changed, "price")} saved.` : "Nothing changed.");
      // What was typed while it was being saved is not saved yet: it stays.
      for (const [k, v] of sent) if (latest.current[k] === v) typed.current.delete(k);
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
        If the sender pays: {from.country.currencies.join("/")}. If the receiver pays: {to.country.currencies.join("/")}
        . Leave empty if there is no price.
      </p>
      {/* Computer: a table. Phone: one block for each category, so every price box fits on the screen. */}
      <div className="overflow-x-auto">
        <table className="block w-full md:table">
          <thead className="hidden border-b border-slate-200 md:table-header-group dark:border-slate-800">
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
          <tbody className="block divide-y divide-slate-100 md:table-row-group dark:divide-slate-800">
            {active.map((c) => (
              <tr key={c.id} className="grid grid-cols-2 items-center gap-x-3 py-3 md:table-row">
                <td className="py-1 text-sm font-medium md:px-3">{c.name}</td>
                <td className="py-1 text-right text-sm md:px-3 md:text-left">
                  <Badge color={c.mode === "KG" ? "amber" : c.mode === "FIXED" ? "purple" : "gray"}>
                    {MODE_LABEL[c.mode]}
                  </Badge>
                </td>
                {currencies.map((cur) => (
                  <td key={cur} className="flex items-center gap-2 py-1 md:table-cell md:px-3">
                    <span className="w-9 shrink-0 text-xs text-slate-500 md:hidden">{cur}</span>
                    <Input
                      inputMode="decimal"
                      aria-label={`${c.name}, ${cur}`}
                      className="min-w-0 md:h-9 md:w-28"
                      value={vals[`${c.id}|${cur}`] ?? ""}
                      onChange={(e) => {
                        typed.current.add(`${c.id}|${cur}`);
                        setVals({ ...vals, [`${c.id}|${cur}`]: e.target.value });
                      }}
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
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try {
      await api("/categories", { body: { name, mode } });
      setName("");
      onChanged();
      toast.ok("Category added.");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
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
          data-field="name"
          className="min-w-[min(100%,12rem)] flex-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="New category: name"
          placeholder="New category, e.g. Passport"
        />
        <Select
          data-field="mode"
          aria-label="New category: price type"
          className="w-40"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="ITEM">Per box</option>
          <option value="KG">Per kg</option>
          <option value="FIXED">Fixed price</option>
        </Select>
        <Button loading={busy} onClick={add} disabled={name.trim().length < 2}>
          Add
        </Button>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {categories.map((c) => (
          <div key={c.id} data-now className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="min-w-[min(100%,8rem)] flex-1 font-medium">{c.name}</span>
            <Select
              aria-label={`${c.name}: price type`}
              className="h-9 w-40"
              value={c.mode}
              onChange={(e) => patch(c.id, { mode: e.target.value })}
            >
              <option value="ITEM">Per box</option>
              <option value="KG">Per kg</option>
              <option value="FIXED">Fixed price</option>
            </Select>
            <Toggle checked={c.active} onChange={(v) => patch(c.id, { active: v })} label={`${c.name}: in use`} />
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
  // Start with the way back. Before, it could start with the same route: "12 prices copied", and nothing changed.
  const [sf, setSf] = useState(to);
  const [st, setSt] = useState(from);
  const [back, setBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const n = (id: string) => cities.find((c) => c.id === id)?.name;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Copy prices to ${n(from)} → ${n(to)}`}
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api<ApiData<typeof PricesCopyPost>>("/prices/copy", {
                body: { fromCityId: from, toCityId: to, sourceFrom: sf, sourceTo: st, alsoBack: back },
              });
              toast.ok(`${many(r.count, "price")} copied.`);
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
          <Select aria-label="From city" value={sf} onChange={(e) => setSf(e.target.value)}>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select aria-label="To city" value={st} onChange={(e) => setSt(e.target.value)}>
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

/** Raise or lower many prices at once. First shows what will change, then saves. */
function ChangeAll({
  categories,
  currencies,
  onClose,
  onDone,
}: {
  categories: Category[];
  currencies: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [up, setUp] = useState(true);
  const [percent, setPercent] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [currency, setCurrency] = useState("");
  const [roundTo, setRoundTo] = useState(0.01);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  type Check = Extract<ApiData<typeof ChangeAllPost>, { stamp: string }>;
  const [check, setCheck] = useState<{ for: string; r: Check } | null>(null);
  // Why the last save did not work. The new prices are then looked up again and show under it. Before, they never
  // came, and the button stayed gray until something else was changed.
  const [notSaved, setNotSaved] = useState<{ for: string; text: string; n: number } | null>(null);
  const toast = useToast();
  const n = typedNumber(percent) ?? 0;
  const body = {
    percent: up ? n : -n,
    roundTo,
    categoryId: categoryId || null,
    currency: currency || null,
  };
  const key = JSON.stringify(body);
  const ok = n > 0;
  // Show the new prices a moment after the typing stops. An old answer never replaces a newer one.
  useEffect(() => {
    setError(null);
    if (!ok) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await api<ApiData<typeof ChangeAllPost>>("/prices/change-all", { body: JSON.parse(key) });
        if (live && "stamp" in r) setCheck({ for: key, r: r as Check });
      } catch (e) {
        if (live) setError(errorText(e));
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, ok, notSaved?.n]);
  const now = ok && check?.for === key ? check.r : null;
  const save = async () => {
    if (!now) return;
    setBusy(true);
    try {
      const r = await api<ApiData<typeof ChangeAllPost>>("/prices/change-all", { body: { ...body, stamp: now.stamp } });
      toast.ok(`${many(r.count, "price")} changed.`);
      onDone();
    } catch (e) {
      setCheck(null);
      setNotSaved((x) => ({ for: key, text: errorText(e), n: (x?.n ?? 0) + 1 }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Change all prices"
      wide
      cancel
      footer={
        <Button loading={busy} disabled={!now || !now.count} onClick={save}>
          {now ? `Change ${many(now.count, "price")}` : "Change prices"}
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Up or down?">
            <Select value={up ? "up" : "down"} onChange={(e) => setUp(e.target.value === "up")}>
              <option value="up">Raise prices (more money)</option>
              <option value="down">Lower prices (less money)</option>
            </Select>
          </Field>
          <Field label="By how many %?" hint="Example: 10 = a price of 100 becomes 110 (raise) or 90 (lower).">
            <Input
              inputMode="decimal"
              autoFocus
              value={percent}
              onChange={(e) => setPercent(e.target.value.replace(/[^\d.,]/g, ""))}
              placeholder="10"
            />
          </Field>
          <Field label="Which category?">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Which money type?">
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="">All money types</option>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field
            label="Round the new price to"
            hint="1 = whole numbers, like 105. Do not use 1 for dollars: the change is too big. If rounding would turn the change around, the price stays the same."
          >
            <Select value={roundTo} onChange={(e) => setRoundTo(Number(e.target.value))}>
              {ROUND_STEPS.map((x) => (
                <option key={x} value={x}>
                  {x === 0.01 ? "0.01 (no rounding)" : x}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {notSaved?.for === key && !error && <Alert kind="danger">{notSaved.text}</Alert>}
        {error && <Alert kind="danger">{error}</Alert>}
        {ok && !error && !now && <Skeleton rows={3} />}
        {now && !now.count && <Alert>No price changes with these choices.</Alert>}
        {now && now.count > 0 && (
          <>
            <Alert kind="warn">
              {many(now.count, "price")} on {many(now.routes, "route")} will change. Items that are already saved keep
              their old price.
            </Alert>
            <div className="overflow-x-auto">
              <table className="w-full" aria-label="Examples">
                <thead className="border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="th">Example</th>
                    <th className="th">Category</th>
                    <th className="th">Now</th>
                    <th className="th">New</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {now.examples.map((x) => (
                    <tr key={x.category + x.currency}>
                      <td className="td">{x.route}</td>
                      <td className="td">{x.category}</td>
                      <td className="td">{formatMoney(x.old, x.currency)}</td>
                      <td className="td font-semibold">{formatMoney(x.new, x.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
