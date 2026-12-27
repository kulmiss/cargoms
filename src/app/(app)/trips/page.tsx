"use client";
import { useState } from "react";
import useSWR from "swr";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Phone,
  PlaneLanding,
  PlaneTakeoff,
  ScanLine,
  Truck,
} from "lucide-react";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import { useApp } from "@/components/app-context";
import { ReportDamageByCode } from "@/modules/damage/ui";
import {
  Badge,
  Button,
  LinkButton,
  Empty,
  Field,
  Input,
  PageHeader,
  SMALL_LINK,
  Skeleton,
  clsx,
  useToast,
} from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as TripsGet } from "@/app/api/v1/trips/route";
import { many } from "@/lib/plural";

type TripRow = ApiData<typeof TripsGet>["trips"][number];

export default function TripsPage() {
  const { data, mutate } = useSWR<ApiData<typeof TripsGet>>("/trips", fetcher, { refreshInterval: 30000 });
  if (!data)
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="My trips" />
        <div className="card">
          <Skeleton rows={6} />
        </div>
      </div>
    );
  const open = data.trips.filter((t) => !t.done);
  const done = data.trips.filter((t) => t.done);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="My trips" sub="Batches you take to the airport or bring from the airport." />
      {!data.trips.length && (
        <div className="card">
          <Empty
            icon={<Truck className="h-6 w-6" />}
            title="No trips now"
            text="When a branch manager gives you a batch, it shows here."
          />
        </div>
      )}
      <div className="space-y-3">
        {open.map((t, i) => (
          <Trip key={t.kind + t.batchId} t={t} first={i === 0} onChange={mutate} />
        ))}
      </div>
      {done.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-sm font-semibold text-slate-500">Finished (last 2 days)</h2>
          <div className="space-y-3">
            {done.map((t) => (
              <Trip key={t.kind + t.batchId} t={t} onChange={mutate} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Phones: a short card. A tap opens it. The first trip is open at the start (first). Bigger screens show everything. */
function Trip({ t, first, onChange }: { t: TripRow; first?: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(!!first);
  const { on } = useApp();
  const [damage, setDamage] = useState(false);
  const out = t.kind === "OUT";
  const needsWaybill = out && t.scanned > 0 && !t.awbNumber;
  const more = clsx(!open && "max-sm:hidden");
  const pct = t.boxes ? Math.round((t.scanned / t.boxes) * 100) : 0;
  return (
    <div className="card relative overflow-hidden">
      {/* The whole top part is the button. */}
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`${open ? "Close" : "Open"} trip ${t.code}`}
        className={clsx("absolute inset-x-0 top-0 z-10 sm:hidden", open ? "h-20" : "h-full")}
      />
      <div
        className={clsx(
          "flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white",
          t.done ? "bg-slate-600" : out ? "bg-brand" : "bg-emerald-700",
        )}
      >
        {out ? <PlaneTakeoff className="h-4 w-4" /> : <PlaneLanding className="h-4 w-4" />}
        {out ? "Take to the airport" : "Bring from the airport"}
        {t.done && (
          <Badge color="green" className="ml-auto">
            Done
          </Badge>
        )}
        <ChevronDown className={clsx("h-4 w-4 transition sm:hidden", !t.done && "ml-auto", open && "rotate-180")} />
      </div>
      <div className={clsx("space-y-3 p-4", !open && "max-sm:space-y-0.5 max-sm:py-2")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-mono text-lg font-bold">{t.code}</span>
          <span className="text-sm text-slate-500">
            {t.from.city} → {t.toCity}
            {t.flightNumber && <span className={more}> · Flight {t.flightNumber}</span>}
          </span>
        </div>

        {out ? (
          <div className={clsx("text-sm", more)}>
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Pick up at <b>{t.from.branch}</b>
                {t.from.address ? `, ${t.from.address}` : ""}
              </span>
            </div>
            {t.from.phone && (
              <a href={`tel:${t.from.phone}`} className="mt-1 flex items-center gap-2 text-brand max-sm:py-2">
                <Phone className="h-4 w-4" />
                {t.from.phone}
              </a>
            )}
          </div>
        ) : (
          <div className={clsx("text-sm", more)}>
            {t.awbNumber && (
              <div className="mb-2 rounded-lg bg-slate-100 p-3 text-center dark:bg-slate-800">
                <div className="text-xs text-slate-500">Air waybill (show at the cargo office)</div>
                <div className="font-mono text-xl font-bold">{t.awbNumber}</div>
              </div>
            )}
            <div className="font-medium">Bring the boxes to:</div>
            <ul className="mt-1 space-y-1">
              {t.stops.map((s) => (
                <li key={s.name} className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    <b>{s.name}</b>
                    {s.address ? `, ${s.address}` : ""} · {many(s.boxes, "box", "boxes")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className={clsx("flex justify-between text-sm", open ? "mb-1" : "sm:mb-1")}>
            <span>{out ? "Given to the airline" : "Collected at the airport"}</span>
            <span className="font-semibold">
              {t.scanned} of {many(t.boxes, "box", "boxes")}
            </span>
          </div>
          <div className={clsx("h-2.5 rounded-full bg-slate-100 dark:bg-slate-800", more)}>
            <div
              className={clsx("h-2.5 rounded-full", t.scanned >= t.boxes ? "bg-emerald-500" : "bg-brand")}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {!t.done && (
          <LinkButton
            href={`/scan?step=${out ? "AIRPORT_OUT" : "AIRPORT_IN"}&camera=1&trip=${t.batchId}`}
            size="lg"
            className={clsx("w-full", more)}
            icon={<ScanLine className="h-5 w-5" />}
          >
            {out ? "Scan boxes at the airport" : "Scan boxes I collect"}
          </LinkButton>
        )}
        {needsWaybill && !open && (
          <p className="text-sm font-medium text-amber-700 sm:hidden dark:text-amber-500">
            The air waybill number is still needed.
          </p>
        )}
        {out && (
          <div className={more}>
            <Waybill t={t} onChange={onChange} />
          </div>
        )}
        {on("damage") && t.codes?.length > 0 && (
          <Button
            variant="secondary"
            className={clsx("w-full", more)}
            icon={<AlertTriangle className="h-4 w-4" />}
            onClick={() => setDamage(true)}
          >
            A box is damaged? Report damage
          </Button>
        )}
      </div>
      {damage && <ReportDamageByCode codes={t.codes} onClose={() => setDamage(false)} />}
    </div>
  );
}

function Waybill({ t, onChange }: { t: TripRow; onChange: () => void }) {
  const photoGoes = usePhotoGoing();
  const [edit, setEdit] = useState(false);
  const [num, setNum] = useState(t.awbNumber ?? "");
  const [photo, setPhoto] = useState<string | null>(t.awbPhotoUrl ?? null);
  const [flight, setFlight] = useState(t.flightNumber);
  // What the form showed when it opened. Only what the driver changed is sent, so a newer number of the branch stays.
  const [start, setStart] = useState({ num: "", photo: null as string | null, flight: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const needed = t.scanned > 0 && !t.awbNumber;
  // Opens with the number that is saved NOW. The branch may have changed it after this page was opened. What was typed
  // before and cancelled does not come back.
  const open = () => {
    const now = { num: t.awbNumber ?? "", photo: t.awbPhotoUrl ?? null, flight: t.flightNumber };
    setStart(now);
    setNum(now.num);
    setPhoto(now.photo);
    setFlight(now.flight);
    setEdit(true);
  };
  if (!edit && t.awbNumber) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
        <span className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          Waybill <b className="font-mono">{t.awbNumber}</b>
          {t.awbPhotoUrl && (
            <a href={t.awbPhotoUrl} target="_blank" rel="noreferrer" className="tap text-brand hover:underline">
              photo
            </a>
          )}
        </span>
        <button onClick={open} className={SMALL_LINK}>
          change
        </button>
      </div>
    );
  }
  if (!edit)
    return (
      <Button variant={needed ? "primary" : "secondary"} className="w-full" onClick={open}>
        Type the air waybill number
      </Button>
    );
  const save = async () => {
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    const changed = {
      ...(num.trim() !== start.num ? { awbNumber: num } : {}),
      ...(photo !== start.photo ? { awbPhotoUrl: photo } : {}),
      ...(flight.trim() !== start.flight ? { flightNumber: flight } : {}),
    };
    if (start.num && !Object.keys(changed).length) return setEdit(false);
    setBusy(true);
    try {
      await api(`/trips/${t.batchId}/waybill`, { body: changed });
      toast.ok("Saved.");
      setEdit(false);
      onChange();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <Field label="Air waybill number" hint="The number on the airline paper.">
        <Input
          value={num}
          onChange={(e) => setNum(e.target.value)}
          placeholder="071-12345675"
          inputMode="numeric"
          className="font-mono"
        />
      </Field>
      <Field label="Flight number" hint="Are the boxes on another flight? Write the right number.">
        <Input
          value={flight}
          onChange={(e) => setFlight(e.target.value.toUpperCase())}
          maxLength={20}
          placeholder="ET 108"
          className="font-mono"
        />
      </Field>
      <PhotoPick label="Photo of the waybill paper" value={photo} onChange={setPhoto} folder="proof" />
      <div className="flex gap-2">
        <Button loading={busy || photoGoes} onClick={save} className="flex-1">
          Save
        </Button>
        <Button variant="secondary" onClick={() => setEdit(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
