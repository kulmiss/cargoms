"use client";
import { BAD_NUMBER, typedNumber, formatMoney } from "@/lib/money";
import { insideText } from "@/lib/item-tag";
import { use, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft, Printer, PackageCheck, Plus, X, Check } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { BATCH_STATUS } from "@/lib/status";
import {
  Alert,
  Badge,
  Button,
  LinkButton,
  Checkbox,
  Confirm,
  Field,
  Input,
  Modal,
  PageHeader,
  SMALL_LINK,
  Select,
  Skeleton,
  clsx,
  useToast,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import { PickDriver } from "@/modules/drivers/pick";
import { isLost } from "@/lib/lost";
import type { ApiData } from "@/lib/api-types";
import type { GET as BatchesOneGet } from "@/app/api/v1/batches/[id]/route";
import type { POST as BatchesOneItemsPost } from "@/app/api/v1/batches/[id]/items/route";
import { many } from "@/lib/plural";

type Batch = ApiData<typeof BatchesOneGet>;

const STEPS = ["AT_BRANCH", "AT_AIRPORT", "ARRIVED", "DONE"];

export default function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, mutate } = useSWR<ApiData<typeof BatchesOneGet>>(`/batches/${id}`, fetcher);
  const { date, on } = useApp();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [move, setMove] = useState<null | "AT_AIRPORT">(null);
  const [flight, setFlight] = useState(""); // typed in the "Given to the airline?" window
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editCost, setEditCost] = useState(false);
  const [pick, setPick] = useState<null | "OUT" | "IN">(null);
  if (!data) return <Skeleton rows={8} />;
  const { batch: b, shipments, canManage, canSeeCost } = data;
  const stepIdx = STEPS.indexOf(b.status);
  const boxes = shipments.flatMap((s) => s.boxes);
  const takenN = boxes.filter((x) => x.takenAt).length;
  const givenN = boxes.filter((x) => x.givenAt).length;
  const outN = boxes.filter((x) => x.airportOutAt).length;
  // A lost box is not at the branch (a trip back of an item with a lost box), so nobody gives it to the airline.
  const notScanned = boxes.filter((x) => !x.airportOutAt && !isLost(x)).length;
  const inN = boxes.filter((x) => x.branchInAt).length;
  const missing =
    b.status === "ARRIVED" || b.status === "DONE"
      ? shipments.flatMap((s) =>
          s.boxes
            .filter((x) => !x.branchInAt && !isLost(x))
            .map((x) => ({ code: s.code, n: x.number, d: insideText(x), branch: s.destBranch.name })),
        )
      : [];

  const doMove = async () => {
    if (!b.flightNumber && !flight.trim()) return toast.error("Please type the flight number first.");
    setBusy(true);
    try {
      await api(`/batches/${id}/status`, { body: { to: move, ...(b.flightNumber ? {} : { flightNumber: flight }) } });
      toast.ok("Batch step changed.");
      setMove(null);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
      void mutate(); // a coworker may have changed the batch: show how it is now
    } finally {
      setBusy(false);
    }
  };
  // Say at once what is missing, not only after the question.
  const given = () => {
    if (!shipments.length) return toast.error("This batch has no items yet. Add items first.");
    setFlight("");
    setMove("AT_AIRPORT");
  };
  const remove = async (sid: string) => {
    try {
      const r = await api<{ message?: string }>(`/batches/${id}/items`, { body: { remove: [sid] } });
      if (r.message) toast.error(r.message);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  type Item = (typeof shipments)[number];
  /** Three dots for each box: given to the airline, collected at the airport, at the branch. */
  const scans = (s: Item) => (
    <div className="flex flex-wrap gap-1">
      {s.boxes.map((x) => (
        <span
          key={x.number}
          title={
            isLost(x)
              ? `Box ${s.code}-${x.number}: lost`
              : `Box ${s.code}-${x.number}: given to airline, collected at airport, at branch (green = done)`
          }
          className="flex gap-0.5 rounded border border-slate-200 px-1 py-0.5 dark:border-slate-700"
        >
          {[x.airportOutAt, x.airportInAt, x.branchInAt].map((t, i) => (
            <span
              key={i}
              className={clsx("h-2 w-2 rounded-full", t ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600")}
            />
          ))}
          {isLost(x) && (
            <span className="text-[11px] font-medium leading-none text-red-600 dark:text-red-400">lost</span>
          )}
        </span>
      ))}
    </div>
  );
  const takeOut = (s: Item) =>
    canManage &&
    b.status === "AT_BRANCH" && (
      <Button
        size="sm"
        variant="ghost"
        onClick={(e) => {
          e.stopPropagation();
          remove(s.id);
        }}
        icon={<X className="h-3.5 w-3.5" />}
      >
        Take out
      </Button>
    );

  return (
    <div>
      <Link href="/batches" className="tap mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand">
        <ArrowLeft className="h-4 w-4" /> Flight batches
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            <span className="font-mono">{b.code}</span>
            <Badge color={BATCH_STATUS[b.status].color}>{BATCH_STATUS[b.status].label}</Badge>
          </span>
        }
        subOnPhone
        sub={`${b.branch.name} → ${b.toCity.name} · made by ${b.createdByName} · ${date(b.createdAt, true)}`}
        actions={
          <>
            <LinkButton
              file
              href={`/print/batch/${b.id}`}
              target="_blank"
              rel="noreferrer"
              variant="secondary"
              icon={<Printer className="h-4 w-4" />}
            >
              Print item list
            </LinkButton>
            {canManage && b.status === "AT_BRANCH" && (
              <Button icon={<PackageCheck className="h-4 w-4" />} onClick={given}>
                Given to airline
              </Button>
            )}
          </>
        }
      />

      {/* Steps */}
      <div className="card mb-4 p-4">
        <div className="flex items-start">
          {STEPS.map((s, i) => (
            <div key={s} className="flex flex-1 items-start last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span
                  className={clsx(
                    "grid h-8 w-8 place-items-center rounded-full text-xs font-bold",
                    i <= stepIdx ? "bg-brand text-white" : "bg-slate-200 text-slate-500 dark:bg-slate-700",
                  )}
                >
                  {i < stepIdx || b.status === "DONE" ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span
                  className={clsx(
                    "text-center text-[11px] max-sm:max-w-14 sm:whitespace-nowrap",
                    i <= stepIdx ? "font-medium" : "text-slate-500",
                  )}
                >
                  {BATCH_STATUS[s].label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={clsx(
                    "mx-1 mt-[15px] h-0.5 flex-1",
                    i < stepIdx ? "bg-brand" : "bg-slate-200 dark:bg-slate-700",
                  )}
                />
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-slate-500">Flight</div>
            <div className="font-medium">
              {b.flightNumber || "—"}{" "}
              {canManage && (
                <button onClick={() => setEditCost(true)} aria-label="Change the flight details" className={SMALL_LINK}>
                  change
                </button>
              )}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Air waybill</div>
            <div className="font-medium">{b.awbNumber || "—"}</div>
          </div>
          {canSeeCost && (
            <div>
              <div className="text-xs text-slate-500">Airline cost</div>
              <div className="font-medium">
                {b.airlineCost != null ? formatMoney(b.airlineCost, b.costCurrency ?? "") : "—"}{" "}
                {canManage && (
                  <button onClick={() => setEditCost(true)} aria-label="Change the airline cost" className={SMALL_LINK}>
                    change
                  </button>
                )}
              </div>
            </div>
          )}
          <div>
            <div className="text-xs text-slate-500">Boxes</div>
            <div className="font-medium">
              {boxes.length} · out {outN} · in {inN}
            </div>
          </div>
        </div>
        {on("drivers") && (
          <div className="mt-3 grid grid-cols-2 gap-3 *:min-w-0 border-t border-slate-100 pt-3 text-sm sm:grid-cols-4 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500">Driver to the airport</div>
              <div className="font-medium [overflow-wrap:anywhere]">
                {b.driverOutName ?? "—"}{" "}
                {canManage && b.status === "AT_BRANCH" && (
                  <button onClick={() => setPick("OUT")} className={SMALL_LINK}>
                    change
                  </button>
                )}
              </div>
              {takenN > 0 && (
                <div className="text-xs text-slate-500">
                  Took {takenN} of {many(boxes.length, "box", "boxes")}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500">Driver from the airport</div>
              <div className="font-medium [overflow-wrap:anywhere]">
                {b.driverInName ?? "—"}{" "}
                {data.canPickInDriver && b.status !== "DONE" && (
                  <button onClick={() => setPick("IN")} className={SMALL_LINK}>
                    change
                  </button>
                )}
              </div>
              {givenN > 0 && (
                <div className="text-xs text-slate-500">
                  Gave {givenN} of {many(boxes.length, "box", "boxes")} to the branch
                </div>
              )}
            </div>
            {b.awbPhotoUrl && (
              <div>
                <div className="text-xs text-slate-500">Waybill photo</div>
                <a
                  href={b.awbPhotoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="tap font-medium text-brand hover:underline"
                >
                  Open photo
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {data.reports.length > 0 && (
        <Alert kind="warn" className="mb-4">
          <div className="font-medium">The driver told us:</div>
          <ul className="mt-1 space-y-2">
            {data.reports.map((r) => (
              <li key={r.id}>
                <div>
                  <b>{r.kind === "LOST" ? `Cannot find box ${r.boxCode}` : "The trip is late"}</b>: {r.note}
                </div>
                <div className="text-xs">
                  {r.userName} · {date(r.at, true)}
                  {r.photos.map((u, i) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer" className="tap ml-2 font-medium underline">
                      Photo {i + 1}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {missing.length > 0 && (
        <Alert kind="warn" className="mb-4">
          <div className="font-medium">
            {many(missing.length, "box", "boxes")} not scanned in at the pickup branch yet:
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {missing.slice(0, 30).map((m) => (
              <Badge key={m.code + m.n} color="amber">
                <span className="font-mono">
                  {m.code}-{m.n}
                </span>
              </Badge>
            ))}
            {missing.length > 30 && <span className="self-center">and {missing.length - 30} more</span>}
          </div>
        </Alert>
      )}

      <DataTable
        id="batch-items"
        rows={shipments}
        search={{ placeholder: "Search items" }}
        top={
          <div className="border-b border-slate-200 px-3 pt-3 font-semibold dark:border-slate-800">
            Items ({shipments.length})<div className="h-3" />
          </div>
        }
        actions={
          canManage &&
          b.status === "AT_BRANCH" && (
            <Button
              icon={<Plus className="h-4 w-4" />}
              aria-label={`Add items (${data.available.length} waiting)`}
              onClick={() => setAdding(true)}
            >
              <span>
                Add<span className="max-sm:hidden"> items</span> ({data.available.length}
                <span className="max-sm:hidden"> waiting</span>)
              </span>
            </Button>
          )
        }
        onRowClick={(s) => setOpenId(s.id)}
        empty={<div className="p-8 text-center text-sm text-slate-500">No items yet. Press &quot;Add items&quot;.</div>}
        short={(s) => ({
          right: many(s.boxes.length, "box", "boxes"),
          line: s.destBranch.name,
          note: takeOut(s),
          below: <div className="mt-1.5">{scans(s)}</div>,
        })}
        columns={[
          {
            key: "code",
            label: "Code",
            mobile: "title",
            canHide: false,
            sort: (s) => s.code,
            text: (s) => `${s.code} ${s.destBranch.name}`,
            render: (s) => <span className="whitespace-nowrap font-mono font-semibold text-brand">{s.code}</span>,
          },
          { key: "dest", label: "Pickup branch", sort: (s) => s.destBranch.name, render: (s) => s.destBranch.name },
          { key: "boxes", label: "Boxes", sort: (s) => s.boxes.length, render: (s) => s.boxes.length },
          {
            key: "scans",
            label: "Scans (out / airport / branch)",
            wide: true,
            render: scans,
          },
          {
            key: "status",
            label: "Status",
            mobile: "sub",
            sort: (s) => s.status,
            render: (s) => <StatusBadge status={s.status} />,
          },
          {
            key: "act",
            label: "",
            className: "text-right",
            render: takeOut,
          },
        ]}
      />
      {pick && (
        <PickDriver
          batchId={b.id}
          side={pick}
          cityId={pick === "OUT" ? b.branch.cityId : b.toCityId}
          current={pick === "OUT" ? b.driverOutId : b.driverInId}
          onClose={() => setPick(null)}
          onSaved={() => {
            setPick(null);
            mutate();
          }}
        />
      )}
      {adding && (
        <AddItems
          batchId={id}
          available={data.available}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            mutate();
          }}
        />
      )}
      <Confirm
        open={!!move}
        title="Are the boxes really with the airline?"
        yes="Yes, the airline has them"
        danger
        loading={busy}
        onNo={() => setMove(null)}
        onYes={doMove}
      >
        <Alert kind="warn">
          <b>You can&apos;t undo this.</b> Press Yes only when the airline has the boxes. Not when they are still at the
          branch or on the way.
        </Alert>
        {on("drivers") && b.driverOutName && !!notScanned && (
          <p className="mt-3 text-sm">
            <b>You don&apos;t need this button now.</b> {b.driverOutName} has this trip. After the scan of the last box
            at the airport, the batch moves by itself.
          </p>
        )}
        <p className="mt-3 text-sm">After Yes:</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>Customers see that {many(shipments.length, "item")} went to the airline.</li>
          <li>You can&apos;t add or take out items any more.</li>
          {!!notScanned && (
            <li>
              Only {outN} of {outN + notScanned} boxes were scanned. The rest will be marked as given too.
            </li>
          )}
        </ul>
        {!b.flightNumber && (
          <Field label="Flight number" className="mt-3">
            <Input
              data-field="flightNumber"
              autoFocus
              value={flight}
              onChange={(e) => setFlight(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && !busy && void doMove()}
              placeholder="ET 108"
            />
          </Field>
        )}
      </Confirm>
      {editCost && (
        <CostModal
          b={b}
          onClose={() => setEditCost(false)}
          onSaved={() => {
            setEditCost(false);
            mutate();
          }}
        />
      )}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} onChanged={() => mutate()} />}
    </div>
  );
}

function AddItems({
  batchId,
  available,
  onClose,
  onDone,
}: {
  batchId: string;
  available: Batch["available"];
  onClose: () => void;
  onDone: () => void;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set(available.map((a) => a.id)));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { date } = useApp();
  return (
    <Modal
      open
      onClose={onClose}
      title="Add items to the batch"
      wide
      cancel
      footer={
        <Button
          loading={busy}
          disabled={!sel.size}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api<ApiData<typeof BatchesOneItemsPost>>(`/batches/${batchId}/items`, {
                body: { add: [...sel] },
              });
              toast.ok(`${many(r.added, "item")} added.`);
              onDone();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Add {many(sel.size, "item")}
        </Button>
      }
    >
      {available.length === 0 ? (
        <p className="text-sm text-slate-500">No saved items are waiting for this city.</p>
      ) : (
        <div className="space-y-1">
          <Checkbox
            label={<b>All ({available.length})</b>}
            checked={sel.size === available.length}
            onChange={(v) => setSel(new Set(v ? available.map((a) => a.id) : []))}
          />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {available.map((a) => (
              <div key={a.id} className="py-2">
                <Checkbox
                  checked={sel.has(a.id)}
                  onChange={(v) => {
                    const s = new Set(sel);
                    if (v) s.add(a.id);
                    else s.delete(a.id);
                    setSel(s);
                  }}
                  label={
                    <span className="flex gap-3">
                      <span className="font-mono font-semibold">{a.code}</span>
                      <span>{a.destBranch.name}</span>
                      <span className="text-slate-500">
                        {many(a._count.boxes, "box", "boxes")} · {date(a.createdAt, true)}
                      </span>
                    </span>
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

function CostModal({ b, onClose, onSaved }: { b: Batch["batch"]; onClose: () => void; onSaved: () => void }) {
  const [start] = useState({
    flightNumber: b.flightNumber,
    awbNumber: b.awbNumber,
    airlineCost: b.airlineCost,
    costCurrency: b.costCurrency ?? b.branch.city.country.currencies[0],
  });
  const [f, setF] = useState({ ...start, airlineCost: String(start.airlineCost ?? "") });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title="Flight details and airline cost"
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            const airlineCost = typedNumber(f.airlineCost);
            if (Number.isNaN(airlineCost)) return toast.error(BAD_NUMBER);
            // Only what was changed here. The driver may have typed the waybill number while this window was open.
            const cost = airlineCost !== start.airlineCost || f.costCurrency !== start.costCurrency;
            setBusy(true);
            try {
              await api(`/batches/${b.id}`, {
                method: "PATCH",
                body: {
                  ...(f.flightNumber !== start.flightNumber ? { flightNumber: f.flightNumber } : {}),
                  ...(f.awbNumber !== start.awbNumber ? { awbNumber: f.awbNumber } : {}),
                  ...(cost ? { airlineCost, costCurrency: f.costCurrency } : {}),
                },
              });
              toast.ok("Saved.");
              onSaved();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Flight number">
          <Input
            data-field="flightNumber"
            value={f.flightNumber}
            onChange={(e) => setF({ ...f, flightNumber: e.target.value.toUpperCase() })}
          />
        </Field>
        <Field label="Air waybill number">
          <Input
            data-field="awbNumber"
            value={f.awbNumber}
            onChange={(e) => setF({ ...f, awbNumber: e.target.value })}
          />
        </Field>
        <Field label="What the airline charged" hint="Used to see profit per route.">
          <Input
            data-field="airlineCost"
            inputMode="decimal"
            value={f.airlineCost}
            onChange={(e) => setF({ ...f, airlineCost: e.target.value })}
          />
        </Field>
        <Field label="Money type">
          <Select
            data-field="costCurrency"
            value={f.costCurrency}
            onChange={(e) => setF({ ...f, costCurrency: e.target.value })}
          >
            {b.branch.city.country.currencies.map((c: string) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
