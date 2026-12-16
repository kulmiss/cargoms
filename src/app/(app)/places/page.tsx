"use client";
import { useState } from "react";
import useSWR from "swr";
import { Plus, Building2, Pencil, Power } from "lucide-react";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Badge, Button, Empty, Field, Input, Modal, PageHeader, Select, Tabs, useToast, Textarea, Alert } from "@/components/ui";
import { DataTable } from "@/components/data-table";

type Tab = "branches" | "cities" | "countries";

export default function PlacesPage() {
  const { can } = useApp();
  const [tab, setTab] = useState<Tab>("branches");
  const tabs = [{ key: "branches" as Tab, label: "Branches" }, ...(can("countries.manage") ? [{ key: "cities" as Tab, label: "Cities" }, { key: "countries" as Tab, label: "Countries" }] : [])];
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
  const { data, mutate } = useSWR("/branches", fetcher);
  const { data: cities } = useSWR("/cities", fetcher);
  const { can } = useApp();
  const [edit, setEdit] = useState<any | null>(null);
  const [off, setOff] = useState<any | null>(null);
  const [status, setStatus] = useState("");
  const toast = useToast();
  const list = data?.branches.filter((b: any) => !status || (status === "on") === b.active);

  const turnOn = async (b: any) => {
    try {
      await api(`/branches/${b.id}`, { method: "PATCH", body: { active: true } });
      toast.ok(`${b.name} is ON again.`);
      mutate();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <>
        <DataTable
          id="branches"
          rows={list}
          search={{ placeholder: "Search branches" }}
          filters={<Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">ON and OFF</option><option value="on">ON only</option><option value="off">OFF only</option></Select>}
          activeFilters={status ? 1 : 0}
          onClearFilters={() => setStatus("")}
          actions={can("branches.manage") && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({})} disabled={!cities?.cities?.length}>Add branch</Button>}
          empty={<Empty icon={<Building2 className="h-8 w-8" />} title="No branches yet" text={cities?.cities?.length ? "Add the first branch." : "First add a country and a city."} />}
          columns={[
            { key: "name", label: "Branch", mobile: "title", canHide: false, sort: (b: any) => b.name, text: (b: any) => `${b.name} ${b.city.name} ${b.city.code} ${b.address} ${b.phone ?? ""}`, render: (b: any) => <span className="font-medium">{b.name}</span> },
            { key: "city", label: "City", sort: (b: any) => b.city.name, render: (b: any) => `${b.city.name} (${b.city.code}), ${b.city.country.name}` },
            { key: "address", label: "Address", render: (b: any) => b.address || "—" },
            { key: "phone", label: "Phone", render: (b: any) => b.phone || "—" },
            { key: "workers", label: "Workers", sort: (b: any) => b._count.users, render: (b: any) => b._count.users },
            { key: "status", label: "Status", mobile: "sub", sort: (b: any) => (b.active ? 0 : 1), render: (b: any) => (b.active ? <Badge color="green" dot>ON</Badge> : <Badge color="red" dot>OFF</Badge>) },
            ...(can("branches.manage")
              ? [{ key: "act", label: "", className: "text-right", render: (b: any) => (
                  <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEdit(b)}>Change</Button>
                    {b.active ? <Button size="sm" variant="ghost" icon={<Power className="h-3.5 w-3.5" />} onClick={() => setOff(b)}>Turn off</Button> : <Button size="sm" variant="ghost" onClick={() => turnOn(b)}>Turn on</Button>}
                  </div>
                ) }]
              : []),
          ]}
        />
      {edit && <BranchForm branch={edit} cities={cities?.cities ?? []} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); mutate(); }} />}
      {off && <TurnOff branch={off} onClose={() => setOff(null)} onDone={() => { setOff(null); mutate(); }} />}
    </>
  );
}

function BranchForm({ branch, cities, onClose, onSaved }: { branch: any; cities: any[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: branch.name ?? "", cityId: branch.cityId ?? cities[0]?.id ?? "", address: branch.address ?? "", phone: branch.phone ?? "", lat: branch.lat ?? "", lng: branch.lng ?? "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, lat: f.lat === "" ? null : Number(f.lat), lng: f.lng === "" ? null : Number(f.lng) };
      if (branch.id) await api(`/branches/${branch.id}`, { method: "PATCH", body: { ...body, cityId: undefined } });
      else await api("/branches", { body });
      toast.ok("Branch saved.");
      onSaved();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={branch.id ? "Change branch" : "Add branch"} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Branch name" className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus placeholder="Bole" /></Field>
        <Field label="City" className="sm:col-span-2">
          <Select value={f.cityId} onChange={(e) => setF({ ...f, cityId: e.target.value })} disabled={!!branch.id}>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code}) — {c.country.name}</option>)}
          </Select>
        </Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="Near the big hotel, Bole road" /></Field>
        <Field label="Branch phone" className="sm:col-span-2" hint="Shown to customers on the tracking page."><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+251 11 123 4567" /></Field>
        <Field label="Map: latitude" hint="For the map. You can leave it empty."><Input value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} placeholder="9.0108" /></Field>
        <Field label="Map: longitude"><Input value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} placeholder="38.7613" /></Field>
      </div>
    </Modal>
  );
}

function TurnOff({ branch, onClose, onDone }: { branch: any; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const go = async () => {
    setBusy(true);
    try {
      await api(`/branches/${branch.id}`, { method: "PATCH", body: { active: false, offReason: reason } });
      toast.ok(`${branch.name} is OFF now.`);
      onDone();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Turn off ${branch.name}?`} footer={<><Button variant="secondary" onClick={onClose}>No, go back</Button><Button variant="danger" loading={busy} onClick={go}>Yes, turn off</Button></>}>
      <Alert kind="warn">While OFF, this branch cannot save new items, and it cannot be picked as a pickup branch. Items already on the way still arrive.</Alert>
      <Field label="Reason (optional)" className="mt-3"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Building repair" /></Field>
    </Modal>
  );
}

function Cities() {
  const { data, mutate } = useSWR("/cities", fetcher);
  const { data: c } = useSWR("/countries", fetcher);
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
    } catch (e: any) {
      toast.error(e.message);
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
          actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)} disabled={!c?.countries?.length}>Add city</Button>}
          empty={<Empty title="No cities yet" text={c?.countries?.length ? "Add the first city." : "First add a country."} />}
          columns={[
            { key: "code", label: "Code", sort: (x: any) => x.code, text: (x: any) => `${x.code} ${x.name} ${x.country.name}`, render: (x: any) => <Badge color="blue">{x.code}</Badge> },
            { key: "name", label: "City", mobile: "title", canHide: false, sort: (x: any) => x.name, render: (x: any) => x.name },
            { key: "country", label: "Country", sort: (x: any) => x.country.name, render: (x: any) => x.country.name },
          ]}
        />
      <Modal open={open} onClose={() => setOpen(false)} title="Add city" footer={<Button loading={busy} onClick={save}>Save</Button>}>
        <div className="space-y-3">
          <Field label="City name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Addis Ababa" autoFocus /></Field>
          <Field label="City code (3 letters)" hint="Used at the start of each tracking code, like ADD-48213. Cannot be changed later."><Input value={f.code} maxLength={3} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="ADD" /></Field>
          <Field label="Country">
            <Select value={f.countryId} onChange={(e) => setF({ ...f, countryId: e.target.value })}>
              {c?.countries?.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>
    </>
  );
}

function Countries() {
  const { data, mutate } = useSWR("/countries", fetcher);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const added = new Set((data?.countries ?? []).map((c: any) => c.code));
  const pick = (code: string) => {
    const k = data.known.find((x: any) => x.code === code);
    setF(k ? { ...k, currencies: k.currencies.join(", ") } : null);
  };
  const save = async () => {
    setBusy(true);
    try {
      await api("/countries", { body: { ...f, phoneLength: Number(f.phoneLength), currencies: String(f.currencies).split(",").map((s: string) => s.trim()).filter(Boolean) } });
      toast.ok("Country added.");
      setOpen(false);
      setF(null);
      mutate();
    } catch (e: any) {
      toast.error(e.message);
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
          actions={<><span className="text-sm text-slate-500">Only the super admin can add countries.</span><Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Add country</Button></>}
          empty={<Empty title="No countries yet" text="Add the first country, for example Ethiopia." />}
          columns={[
            { key: "name", label: "Country", mobile: "title", canHide: false, sort: (x: any) => x.name, text: (x: any) => `${x.name} ${x.phoneCode} ${x.currencies.join(" ")} ${x.timeZone}`, render: (x: any) => x.name },
            { key: "phone", label: "Phone", render: (x: any) => `${x.phoneCode} + ${x.phoneLength} numbers` },
            { key: "money", label: "Money", render: (x: any) => x.currencies.join(", ") },
            { key: "tz", label: "Time zone", sort: (x: any) => x.timeZone, render: (x: any) => x.timeZone },
            { key: "cities", label: "Cities", sort: (x: any) => x.cities.length, render: (x: any) => x.cities.length },
          ]}
        />
      <Modal open={open} onClose={() => setOpen(false)} title="Add country" footer={<Button loading={busy} onClick={save} disabled={!f}>Save</Button>}>
        <div className="space-y-3">
          <Field label="Pick a country">
            <Select value={f?.code ?? ""} onChange={(e) => pick(e.target.value)}>
              <option value="">— Pick —</option>
              {data?.known.filter((k: any) => !added.has(k.code)).map((k: any) => <option key={k.code} value={k.code}>{k.name}</option>)}
            </Select>
          </Field>
          {f && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone code"><Input value={f.phoneCode} onChange={(e) => setF({ ...f, phoneCode: e.target.value })} /></Field>
              <Field label="Numbers after the code"><Input type="number" value={f.phoneLength} onChange={(e) => setF({ ...f, phoneLength: e.target.value })} /></Field>
              <Field label="Money types" hint="Split with commas, like USD, SOS."><Input value={f.currencies} onChange={(e) => setF({ ...f, currencies: e.target.value })} /></Field>
              <Field label="Time zone"><Input value={f.timeZone} onChange={(e) => setF({ ...f, timeZone: e.target.value })} /></Field>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
