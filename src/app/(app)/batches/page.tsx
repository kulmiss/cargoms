"use client";
import { AddFirst } from "@/components/add-first";
import { useFormKey } from "@/lib/use-form-key";
import { useAddress } from "@/lib/address";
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
  Checkbox,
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
import type { GET as WaitingGet } from "@/app/api/v1/batches/waiting/route";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as CitiesGet } from "@/app/api/v1/cities/route";
import type { POST as BatchesPost } from "@/app/api/v1/batches/route";
import { many } from "@/lib/plural";

export default function BatchesPage() {
  const { can, date, when, user } = useApp();
  const [tab, setTab] = useAddress<"OPEN" | "ALL">("tab", "OPEN", ["OPEN", "ALL"]);
  const [step, setStep] = useAddress("step", "");
  const list = useServerTable<ApiData<typeof BatchesGet>>("batches", "/batches", {
    status: tab === "ALL" ? "" : tab,
    step,
  });
  const data = list.data;
  const manage = can("batches.manage") && !!(user.branchId || user.allBranches);
  const { data: w, error: wError } = useSWR<ApiData<typeof WaitingGet>>(manage ? "/batches/waiting" : null, fetcher, {
    refreshInterval: 60_000,
  });
  // The "New batch" form. With "to", the city (and branch) are already picked.
  const [open, setOpen] = useState<null | { branchId?: string; toCityId?: string }>(null);
  const router = useRouter();
  return (
    <div>
      <PageHeader
        title="Flight batches"
        sub="Items for one flight to one city. The branch manager makes the batch."
        actions={
          manage && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen({})}>
              New batch
            </Button>
          )
        }
      />
      {!!w?.waiting.length && (
        <section className="card mb-4 p-4" aria-label="Waiting for a flight">
          <h2 className="text-sm font-semibold">Waiting for a flight</h2>
          <p className="mb-3 text-xs text-slate-500">Saved items that are not in a batch yet.</p>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {w.waiting.map((x) => (
              <div
                key={`${x.branchId}>${x.toCityId}`}
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
              >
                <div className="min-w-[min(100%,10rem)] flex-1">
                  <div className="font-semibold [overflow-wrap:anywhere]">
                    {user.allBranches ? `${x.branchName} → ${x.cityName}` : `To ${x.cityName}`}
                  </div>
                  <div className="text-xs text-slate-500">
                    {x.count} {x.count === 1 ? "item" : "items"} · oldest: {when(x.oldest, false)}
                  </div>
                </div>
                <Button
                  size="sm"
                  icon={<Plane className="h-3.5 w-3.5" />}
                  aria-label={`Make batch: ${user.allBranches ? `${x.branchName} to ` : "to "}${x.cityName}`}
                  onClick={() => setOpen({ branchId: x.branchId, toCityId: x.toCityId })}
                >
                  Make batch
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}
      {/* Wait for the box above (it is asked at the same moment). Else the list shows first and then jumps down. */}
      {manage && !w && !wError ? (
        <div className="card">
          <Skeleton rows={8} />
        </div>
      ) : (
        <>
          <Tabs
            tabs={[
              { key: "OPEN" as const, label: "Not finished" },
              { key: "ALL" as const, label: "All" },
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
            short={(b) => ({
              right: many(b._count.shipments, "item"),
              line: `${b.branch.name} → ${b.toCity?.name}`,
              note: b.flightNumber || when(b.createdAt),
            })}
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
              {
                key: "date",
                label: "Made",
                sort: true,
                render: (b) => <span title={date(b.createdAt, true)}>{when(b.createdAt)}</span>,
              },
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
        </>
      )}
      {open && (
        <NewBatch
          start={open}
          waiting={w?.waiting ?? []}
          onClose={() => setOpen(null)}
          onMade={(id) => router.push(`/batches/${id}`)}
        />
      )}
    </div>
  );
}

function NewBatch({
  start,
  waiting,
  onClose,
  onMade,
}: {
  start: { branchId?: string; toCityId?: string };
  waiting: ApiData<typeof WaitingGet>["waiting"];
  onClose: () => void;
  onMade: (id: string) => void;
}) {
  const { user, on } = useApp();
  const { data: c } = useSWR<ApiData<typeof CitiesGet>>("/cities", fetcher);
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  const [branchId, setBranchId] = useState(start.branchId ?? user.branchId ?? "");
  const [toCityId, setTo] = useState(start.toCityId ?? "");
  const [allWaiting, setAll] = useState(true);
  const count = waiting.find((x) => x.branchId === branchId && x.toCityId === toCityId)?.count ?? 0;
  const [flightNumber, setFlight] = useState("");
  const [awbNumber, setAwb] = useState("");
  const [driverOutId, setDriver] = useState("");
  const once = useFormKey();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const myCity = user.allBranches ? br?.branches?.find((b) => b.id === branchId)?.cityId : user.cityId;
  const { data: dr } = useDrivers(myCity, on("drivers"));
  return (
    <Modal
      open
      onClose={onClose}
      title="New flight batch"
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api<ApiData<typeof BatchesPost>>("/batches", {
                once,
                body: {
                  branchId,
                  toCityId,
                  flightNumber,
                  awbNumber,
                  driverOutId: driverOutId || null,
                  allWaiting: allWaiting && count > 0,
                },
              });
              toast.ok(`Batch ${r.batch.code} made${r.added ? ` with ${many(r.added, "item")}` : ""}.`);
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
        {br && !br.branches.length ? (
          <AddFirst text="There is no branch yet. Add a branch first." link="Open Branches" href="/places" />
        ) : (
          c &&
          c.cities.length < 2 && (
            <AddFirst
              text="A batch goes to another city. Add a second city first."
              link="Open Cities"
              href="/places?tab=cities"
            />
          )
        )}
        {user.allBranches && (
          <Field label="Sending branch">
            <Select
              data-field="branchId"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                // Another branch has other drivers, and maybe is in the city that was picked.
                setDriver("");
                if (br?.branches?.find((b) => b.id === e.target.value)?.cityId === toCityId) setTo("");
              }}
            >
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
          <Select data-field="toCityId" value={toCityId} onChange={(e) => setTo(e.target.value)}>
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
        {count > 0 && (
          <Checkbox
            checked={allWaiting}
            onChange={setAll}
            label={<b>{count === 1 ? "Add the 1 item that is waiting" : `Add all ${count} items that are waiting`}</b>}
          />
        )}
        <Field label="Flight number" hint="You can add it later. Needed before going to the airport.">
          <Input
            data-field="flightNumber"
            value={flightNumber}
            onChange={(e) => setFlight(e.target.value.toUpperCase())}
            placeholder="ET 108"
          />
        </Field>
        <Field
          label="Air waybill number (airline paper number)"
          hint="You can add it later. The driver can also type it at the airport."
        >
          <Input
            data-field="awbNumber"
            value={awbNumber}
            onChange={(e) => setAwb(e.target.value)}
            placeholder="071-12345675"
          />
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
            <Select data-field="driverOutId" value={driverOutId} onChange={(e) => setDriver(e.target.value)}>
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
