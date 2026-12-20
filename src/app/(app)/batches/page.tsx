"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Plus, Plane } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useDrivers } from "@/modules/drivers/pick";
import { useApp } from "@/components/app-context";
import { BATCH_STATUS } from "@/lib/status";
import {
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  useToast,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as BatchesGet } from "@/app/api/v1/batches/route";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as CitiesGet } from "@/app/api/v1/cities/route";
import type { POST as BatchesPost } from "@/app/api/v1/batches/route";

export default function BatchesPage() {
  const { can, date, user } = useApp();
  const [tab, setTab] = useState<"OPEN" | "">("OPEN");
  const [step, setStep] = useState("");
  const list = useServerTable<ApiData<typeof BatchesGet>>("batches", "/batches", { status: tab, step });
  const data = list.data;
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <div>
      <PageHeader
        title="Flight batches"
        sub="Items for one flight to one city. The branch manager makes the batch."
        actions={
          can("batches.manage") &&
          (user.branchId || user.allBranches) && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
              New batch
            </Button>
          )
        }
      />
      <Tabs
        tabs={[
          { key: "OPEN" as const, label: "Not finished" },
          { key: "" as const, label: "All" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <DataTable
        id="batches"
        rows={data?.batches}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Batch, flight, air waybill or city" }}
        filters={
          <Select value={step} onChange={(e) => setStep(e.target.value)} aria-label="Step">
            <option value="">All steps</option>
            {Object.entries(BATCH_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        activeFilters={step ? 1 : 0}
        onClearFilters={() => setStep("")}
        onRowClick={(b) => router.push(`/batches/${b.id}`)}
        empty={
          <Empty
            icon={<Plane className="h-8 w-8" />}
            title="No batches"
            text="Make a batch to send items on a flight."
          />
        }
        columns={[
          {
            key: "code",
            label: "Batch",
            mobile: "title",
            canHide: false,
            sort: true,
            text: (b) => `${b.code} ${b.flightNumber} ${b.awbNumber} ${b.branch.name} ${b.toCity?.name ?? ""}`,
            render: (b) => <span className="whitespace-nowrap font-mono font-semibold text-brand">{b.code}</span>,
          },
          { key: "route", label: "Route", sort: true, render: (b) => `${b.branch.name} → ${b.toCity?.name}` },
          { key: "flight", label: "Flight", sort: true, render: (b) => b.flightNumber || "—" },
          { key: "awb", label: "Air waybill", render: (b) => b.awbNumber || "—" },
          { key: "items", label: "Items", sort: true, render: (b) => b._count.shipments },
          { key: "date", label: "Made", sort: true, render: (b) => date(b.createdAt, true) },
          {
            key: "status",
            label: "Step",
            mobile: "sub",
            sort: true,
            render: (b) => (
              <Badge color={BATCH_STATUS[b.status].color} dot>
                {BATCH_STATUS[b.status].label}
              </Badge>
            ),
          },
        ]}
        defaultSort={null}
      />
      {open && <NewBatch onClose={() => setOpen(false)} onMade={(id) => router.push(`/batches/${id}`)} />}
    </div>
  );
}

function NewBatch({ onClose, onMade }: { onClose: () => void; onMade: (id: string) => void }) {
  const { user, on } = useApp();
  const { data: c } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  const [branchId, setBranchId] = useState(user.branchId ?? "");
  const [toCityId, setTo] = useState("");
  const [flightNumber, setFlight] = useState("");
  const [awbNumber, setAwb] = useState("");
  const [driverOutId, setDriver] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const myCity = user.allBranches ? br?.branches?.find((b) => b.id === branchId)?.cityId : user.cityId;
  const { data: dr } = useDrivers(myCity, on("drivers"));
  return (
    <Modal
      open
      onClose={onClose}
      title="New flight batch"
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api<ApiData<typeof BatchesPost>>("/batches", {
                body: { branchId, toCityId, flightNumber, awbNumber, driverOutId: driverOutId || null },
              });
              toast.ok(`Batch ${r.batch.code} made.`);
              onMade(r.batch.id);
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Make batch
        </Button>
      }
    >
      <div className="space-y-3">
        {user.allBranches && (
          <Field label="Sending branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">— Pick —</option>
              {br?.branches?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.city.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="To city" hint="One batch goes to one city only.">
          <Select value={toCityId} onChange={(e) => setTo(e.target.value)}>
            <option value="">— Pick city —</option>
            {c?.cities
              ?.filter((x) => x.id !== myCity)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({x.code})
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Flight number" hint="You can add it later. Needed before going to the airport.">
          <Input value={flightNumber} onChange={(e) => setFlight(e.target.value.toUpperCase())} placeholder="ET 108" />
        </Field>
        <Field
          label="Air waybill number (airline paper number)"
          hint="You can add it later. The driver can also type it at the airport."
        >
          <Input value={awbNumber} onChange={(e) => setAwb(e.target.value)} placeholder="071-12345675" />
        </Field>
        {on("drivers") && myCity && (
          <Field
            label="Driver to the airport"
            hint={
              dr?.drivers?.length === 1
                ? `If you leave this empty, ${dr.drivers[0].name} is picked (the only driver in your city).`
                : "You can pick the driver later."
            }
          >
            <Select value={driverOutId} onChange={(e) => setDriver(e.target.value)}>
              <option value="">— Later —</option>
              {dr?.drivers?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>
    </Modal>
  );
}
