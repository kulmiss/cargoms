"use client";
import Link from "next/link";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { Plus, Building2, Pencil, Power } from "lucide-react";
import { api, fetcher, errorText, onlyChanged } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Tabs,
  useToast,
  Textarea,
  Alert,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { many } from "@/lib/plural";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as CitiesGet } from "@/app/api/v1/cities/route";
import type { GET as CountriesGet } from "@/app/api/v1/countries/route";

type Branch = ApiData<typeof BranchesGet>["branches"][number];
type City = ApiData<typeof CitiesGet>["cities"][number];

type Tab = "branches" | "cities" | "countries";

const Go = ({ tab, children }: { tab: Tab; children: string }) => {
  const { can } = useApp();
  return can("countries.manage") ? (
    <Link href={`/places?tab=${tab}`} className="font-medium text-brand underline">
      {children}
    </Link>
  ) : null;
};

export default function PlacesPage() {
  const { can } = useApp();
  const tabs = [
    { key: "branches" as Tab, label: "Branches" },
    ...(can("countries.manage")
      ? [
          { key: "cities" as Tab, label: "Cities" },
          { key: "countries" as Tab, label: "Countries" },
        ]
      : []),
  ];
  const [tab, setTab] = useAddress<Tab>(
    "tab",
    "branches",
    tabs.map((t) => t.key),
  );
  return (
    <div>
      <PageHeader title="Branches and places" sub="Countries, cities and branches of the company." />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "branches" && <Branches />}
      {tab === "cities" && <Cities />}
      {tab === "countries" && <Countries />}
    </div>
  );
}

function Branches() {
  const { data, mutate } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  const { data: cities } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { can } = useApp();
  const [edit, setEdit] = useState<Partial<Branch> | null>(null);
  const [off, setOff] = useState<Branch | null>(null);
  const [status, setStatus] = useState("");
  const toast = useToast();
  const list = data?.branches.filter((b) => !status || (status === "on") === b.active);

  const turnOn = async (b: Branch) => {
    try {
      await api(`/branches/${b.id}`, { method: "PATCH", body: { active: true } });
      toast.ok(`${b.name} is ON again.`);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  const rowButtons = (b: Branch) => (
    <div className="-ml-3 flex gap-1 @min-[920px]:ml-0 @min-[920px]:justify-end" onClick={(e) => e.stopPropagation()}>
      <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEdit(b)}>
        Change
      </Button>
      {b.active ? (
        <Button
          size="sm"
          variant="ghost"
          className="whitespace-nowrap"
          icon={<Power className="h-3.5 w-3.5" />}
          onClick={() => setOff(b)}
        >
          Turn off
        </Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => turnOn(b)}>
          Turn on
        </Button>
      )}
    </div>
  );

  return (
    <>
      <DataTable
        id="branches"
        rows={list}
        search={{ placeholder: "Search branches" }}
        filters={
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">ON and OFF</option>
            <option value="on">ON only</option>
            <option value="off">OFF only</option>
          </Select>
        }
        activeFilters={status ? 1 : 0}
        onClearFilters={() => setStatus("")}
        actions={
          can("branches.manage") && (
            <Button
              icon={<Plus className="h-4 w-4" />}
              aria-label="Add branch"
              onClick={() => setEdit({})}
              disabled={!cities?.cities?.length}
            >
              <span>
                Add<span className="max-sm:hidden"> branch</span>
              </span>
            </Button>
          )
        }
        empty={
          <Empty
            icon={<Building2 className="h-8 w-8" />}
            title="No branches yet"
            text={
              cities && !cities.cities.length ? (
                <>
                  First add a country and a city. <Go tab="countries">Open Countries</Go>
                </>
              ) : (
                "Add the first branch."
              )
            }
          />
        }
        short={(b) => ({
          line: [b.city.name, b.address].filter(Boolean).join(" · "),
          note: b.phone,
          below: (
            <div className="-mb-1 mt-0.5 flex items-center justify-between gap-2">
              {can("branches.manage") ? rowButtons(b) : <span />}
              <span className="text-xs text-slate-500">{many(b._count.users, "worker")}</span>
            </div>
          ),
        })}
        columns={[
          {
            key: "name",
            label: "Branch",
            mobile: "title",
            canHide: false,
            sort: (b) => b.name,
            text: (b) => `${b.name} ${b.city.name} ${b.city.code} ${b.address} ${b.phone ?? ""}`,
            render: (b) => <span className="font-medium">{b.name}</span>,
          },
          {
            key: "city",
            label: "City",
            sort: (b) => b.city.name,
            render: (b) => `${b.city.name} (${b.city.code}), ${b.city.country.name}`,
          },
          { key: "address", label: "Address", render: (b) => b.address || "—" },
          { key: "phone", label: "Phone", render: (b) => b.phone || "—" },
          { key: "workers", label: "Workers", sort: (b) => b._count.users, render: (b) => b._count.users },
          {
            key: "status",
            label: "Status",
            mobile: "sub",
            sort: (b) => (b.active ? 0 : 1),
            render: (b) =>
              b.active ? (
                <Badge color="green" dot>
                  ON
                </Badge>
              ) : (
                <Badge color="red" dot>
                  OFF
                </Badge>
              ),
          },
          ...(can("branches.manage")
            ? [
                {
                  key: "act",
                  label: "",
                  wide: true,
                  className: "text-right",
                  render: rowButtons,
                },
              ]
            : []),
        ]}
      />
      {edit && (
        <BranchForm
          branch={edit}
          cities={cities?.cities ?? []}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            mutate();
          }}
        />
      )}
      {off && (
        <TurnOff
          branch={off}
          onClose={() => setOff(null)}
          onDone={() => {
            setOff(null);
            mutate();
          }}
        />
      )}
    </>
  );
}

function BranchForm({
  branch,
  cities,
  onClose,
  onSaved,
}: {
  branch: Partial<Branch>;
  cities: City[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState<{
    name: string;
    cityId: string;
    address: string;
    phone: string;
    lat: number | string;
    lng: number | string;
  }>({
    name: branch.name ?? "",
    cityId: branch.cityId ?? "",
    address: branch.address ?? "",
    phone: branch.phone ?? "",
    lat: branch.lat ?? "",
    lng: branch.lng ?? "",
  });
  const [start] = useState(f);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      // "9,0108" is 9.0108. Anything else that is not a number must not be saved as empty.
      const spot = (v: number | string) => (String(v).trim() === "" ? null : Number(String(v).replace(",", ".")));
      const toBody = (x: typeof f) => ({ ...x, lat: spot(x.lat), lng: spot(x.lng) });
      const body = toBody(f);
      if (Number.isNaN(body.lat) || Number.isNaN(body.lng))
        throw new Error("Latitude and longitude must be numbers, like 9.0108.");
      if (branch.id)
        await api(`/branches/${branch.id}`, {
          method: "PATCH",
          body: { ...onlyChanged(body, toBody(start)), cityId: undefined },
        });
      else await api("/branches", { body });
      toast.ok("Branch saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={branch.id ? "Change branch" : "Add branch"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!f.cityId} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Branch name" className="sm:col-span-2">
          <Input
            data-field="name"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            autoFocus
            placeholder="Bole"
          />
        </Field>
        <Field label="City" className="sm:col-span-2">
          <Select
            data-field="cityId"
            value={f.cityId}
            onChange={(e) => setF({ ...f, cityId: e.target.value })}
            disabled={!!branch.id}
          >
            {!branch.id && <option value="">— Pick city —</option>}
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code}) — {c.country.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <Input
            data-field="address"
            value={f.address}
            onChange={(e) => setF({ ...f, address: e.target.value })}
            placeholder="Near the big hotel, Bole road"
          />
        </Field>
        <Field label="Branch phone" className="sm:col-span-2" hint="Shown to customers on the tracking page.">
          <Input
            data-field="phone"
            type="tel"
            inputMode="tel"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
            placeholder="+251 11 123 4567"
          />
        </Field>
        <Field label="Map: latitude" hint="For the map. You can leave it empty.">
          <Input
            data-field="lat"
            value={f.lat}
            onChange={(e) => setF({ ...f, lat: e.target.value })}
            placeholder="9.0108"
          />
        </Field>
        <Field label="Map: longitude">
          <Input
            data-field="lng"
            value={f.lng}
            onChange={(e) => setF({ ...f, lng: e.target.value })}
            placeholder="38.7613"
          />
        </Field>
      </div>
    </Modal>
  );
}

function TurnOff({ branch, onClose, onDone }: { branch: Branch; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const go = async () => {
    setBusy(true);
    try {
      await api(`/branches/${branch.id}`, { method: "PATCH", body: { active: false, offReason: reason } });
      toast.ok(`${branch.name} is OFF now.`);
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Turn off ${branch.name}?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            No, go back
          </Button>
          <Button variant="danger" loading={busy} onClick={go}>
            Yes, turn off
          </Button>
        </>
      }
    >
      <Alert kind="warn">
        While OFF, this branch cannot save new items, and it cannot be picked as a pickup branch. Items already on the
        way still arrive.
      </Alert>
      <Field label="Reason (optional)" className="mt-3">
        <Textarea
          data-field="offReason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Building repair"
        />
      </Field>
    </Modal>
  );
}

function Cities() {
  const { data, mutate } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { data: c } = useSWR<ApiData<typeof CountriesGet>>("/countries", fetcher);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: "", name: "", countryId: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api("/cities", { body: { ...f, countryId: f.countryId || c?.countries?.[0]?.id } });
      toast.ok("City added.");
      setOpen(false);
      setF({ code: "", name: "", countryId: "" });
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <DataTable
        id="cities"
        rows={data?.cities}
        search={{ placeholder: "Search cities" }}
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)} disabled={!c?.countries?.length}>
            Add city
          </Button>
        }
        empty={
          <Empty
            title="No cities yet"
            text={
              c && !c.countries.length ? (
                <>
                  First add a country. <Go tab="countries">Open Countries</Go>
                </>
              ) : (
                "Add the first city."
              )
            }
          />
        }
        columns={[
          {
            key: "code",
            label: "Code",
            sort: (x) => x.code,
            text: (x) => `${x.code} ${x.name} ${x.country.name}`,
            render: (x) => <Badge color="blue">{x.code}</Badge>,
          },
          { key: "name", label: "City", mobile: "title", canHide: false, sort: (x) => x.name, render: (x) => x.name },
          { key: "country", label: "Country", sort: (x) => x.country.name, render: (x) => x.country.name },
        ]}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add city"
        cancel
        footer={
          <Button loading={busy} onClick={save}>
            Save
          </Button>
        }
      >
        <div className="space-y-3">
          <Field label="City name">
            <Input
              data-field="name"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="Addis Ababa"
              autoFocus
            />
          </Field>
          <Field
            label="City code (3 letters)"
            hint="Used at the start of each tracking code, like ADD-48213. Cannot be changed later."
          >
            <Input
              data-field="code"
              value={f.code}
              maxLength={3}
              onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })}
              placeholder="ADD"
            />
          </Field>
          <Field label="Country">
            <Select
              data-field="countryId"
              value={f.countryId}
              onChange={(e) => setF({ ...f, countryId: e.target.value })}
            >
              {c?.countries?.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </>
  );
}

function Countries() {
  const { data, mutate } = useSWR<ApiData<typeof CountriesGet>>("/countries", fetcher);
  const [open, setOpen] = useState(false);
  // phoneLength is a number from the list, then text while the person types. currencies is text, like "USD, SOS".
  const [f, setF] = useState<{
    code: string;
    name: string;
    phoneCode: string;
    phoneLength: number | string;
    currencies: string;
    timeZone: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const added = new Set((data?.countries ?? []).map((c) => c.code));
  const pick = (code: string) => {
    const k = data?.known.find((x) => x.code === code);
    setF(k ? { ...k, currencies: k.currencies.join(", ") } : null);
  };
  const save = async () => {
    if (!f) return; // the Save button is off until a country is picked
    setBusy(true);
    try {
      await api("/countries", {
        body: {
          ...f,
          phoneLength: Number(f.phoneLength),
          currencies: String(f.currencies)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      toast.ok("Country added.");
      setOpen(false);
      setF(null);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <DataTable
        id="countries"
        rows={data?.countries}
        search={{ placeholder: "Search countries" }}
        actions={
          <>
            <span className="text-sm text-slate-500 max-sm:order-last">Only the super admin can add countries.</span>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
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
          { key: "phone", label: "Phone", render: (x) => `${x.phoneCode} + ${x.phoneLength} numbers` },
          { key: "money", label: "Money", render: (x) => x.currencies.join(", ") },
          { key: "tz", label: "Time zone", sort: (x) => x.timeZone, render: (x) => x.timeZone },
          { key: "cities", label: "Cities", sort: (x) => x.cities.length, render: (x) => x.cities.length },
        ]}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add country"
        cancel
        footer={
          <Button loading={busy} onClick={save} disabled={!f}>
            Save
          </Button>
        }
      >
        <div className="space-y-3">
          <Field label="Pick a country">
            <Select value={f?.code ?? ""} onChange={(e) => pick(e.target.value)}>
              <option value="">— Pick —</option>
              {data?.known
                .filter((k) => !added.has(k.code))
                .map((k) => (
                  <option key={k.code} value={k.code}>
                    {k.name}
                  </option>
                ))}
            </Select>
          </Field>
          {f && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone code">
                <Input
                  data-field="phoneCode"
                  value={f.phoneCode}
                  onChange={(e) => setF({ ...f, phoneCode: e.target.value })}
                />
              </Field>
              <Field label="Numbers after the code">
                <Input
                  data-field="phoneLength"
                  type="number"
                  value={f.phoneLength}
                  onChange={(e) => setF({ ...f, phoneLength: e.target.value })}
                />
              </Field>
              <Field label="Money types" hint="Split with commas, like USD, SOS.">
                <Input
                  data-field="currencies"
                  value={f.currencies}
                  onChange={(e) => setF({ ...f, currencies: e.target.value })}
                />
              </Field>
              <Field label="Time zone">
                <Input
                  data-field="timeZone"
                  value={f.timeZone}
                  onChange={(e) => setF({ ...f, timeZone: e.target.value })}
                />
              </Field>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
