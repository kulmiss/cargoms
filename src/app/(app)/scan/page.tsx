"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Camera, CameraOff, ScanLine, CheckCircle2, XCircle, Info, AlertTriangle, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { api, errorStatus, errorText, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { beep, shake } from "@/lib/sound";
import { Alert, Button, PageHeader, clsx, useToast } from "@/components/ui";
import { useEsc, useStillPage } from "@/components/layers";
import { parseScan } from "@/modules/scan/parse";
import { CameraScanner } from "@/modules/scan/camera";
import { ReportDamageByCode } from "@/modules/damage/ui";
import { many } from "@/lib/plural";
import type { ApiData } from "@/lib/api-types";
import type { GET as TripsGet } from "@/app/api/v1/trips/route";
import type { POST as ScanPost } from "@/app/api/v1/scan/route";
import type { PUT as ScanPut } from "@/app/api/v1/scan/route";

/** The answer of a real scan (not "Just check"). */
type Scanned = Extract<ApiData<typeof ScanPost>, { progress: unknown }>;

type Step = "AIRPORT_OUT" | "AIRPORT_IN" | "BRANCH_IN" | "CHECK";
const STEPS: { key: Step; label: string; help: string }[] = [
  {
    key: "AIRPORT_OUT",
    label: "Give to airline",
    help: "At the airport: scan every box when you give it to the airline.",
  },
  {
    key: "AIRPORT_IN",
    label: "Collect at airport",
    help: "At the airport: scan every box when you take it from the airline.",
  },
  {
    key: "BRANCH_IN",
    label: "In at branch",
    help: "At your branch: scan every box when it comes in. When all boxes of an item are in, the receiver gets a message.",
  },
  { key: "CHECK", label: "Just check", help: "Only look: see where an item is now. Nothing is saved." },
];

type Result = {
  id: number;
  ok: boolean;
  text: string;
  /** The code that did not work, so the worker knows which box it was. */
  typed?: string;
  /** No internet: this scan can be sent again. */
  again?: { text: string; step: Step };
  code?: string;
  box?: string;
  progress?: Scanned["progress"];
  ready?: boolean;
  already?: boolean;
  goesBack?: boolean; // do not give it out: it must go back to the sender
};

export default function ScanPage() {
  const { can, on } = useApp();
  const worker = can("scan.do");
  // Drivers and workers with the right can report a damaged box from here.
  const canDamage = on("damage") && (can("damage.report") || (can("trips.drive") && on("drivers")));
  const [damage, setDamage] = useState<string | null>(null);
  const sp = useSearchParams();
  const steps = worker ? STEPS : STEPS.filter((x) => x.key === "AIRPORT_OUT" || x.key === "AIRPORT_IN");
  const asked = sp.get("step") as Step | null;
  const [step, setStep] = useState<Step>(
    asked && steps.some((x) => x.key === asked) ? asked : worker ? "BRANCH_IN" : "AIRPORT_OUT",
  );
  const [results, setResults] = useState<Result[]>([]);
  const [text, setText] = useState("");
  // ?camera=1 (from "My trips"): the camera opens by itself.
  const [camera, setCamera] = useState(sp.get("camera") === "1");
  // Phones and tablets: when the camera works, it fills the screen. When it is blocked, the page stays, to type the code.
  const [full, setFull] = useState(false);
  const openCamera = (on: boolean) => {
    setCamera(on);
    setFull(false);
  };
  useEsc(full, () => openCamera(false), true);
  useStillPage(full);
  // From "My trips": how many boxes of this trip are scanned, before the first scan.
  const tripId = sp.get("trip");
  const { data: trips } = useSWR<ApiData<typeof TripsGet>>(
    tripId && can("trips.drive") && on("drivers") ? "/trips" : null,
    fetcher,
  );
  const trip = trips?.trips.find(
    (t) => t.batchId === tripId && step === (t.kind === "OUT" ? "AIRPORT_OUT" : "AIRPORT_IN"),
  );
  const [last, setLast] = useState<Scanned["progress"]>(null);
  const [lastBatch, setLastBatch] = useState<{ id: string; code: string | undefined } | null>(null);
  const [missing, setMissing] = useState<ApiData<typeof ScanPut>["missing"] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const nextId = useRef(1);
  const [waiting, setWaiting] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const recent = useRef(new Map<string, number>());

  useEffect(() => {
    // With the camera open, the number keys of the phone would cover it.
    if (!camera) inputRef.current?.focus();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  /** One code after the other. A USB scanner can be faster than the internet: no code may get lost. */
  const add = (raw: string, camera = false) => {
    const t = raw.trim();
    if (!t) return;
    if (camera) {
      // The camera sees the same code many times; ignore repeats for 3 seconds.
      const last = recent.current.get(t);
      if (last && Date.now() - last < 3000) return;
      recent.current.set(t, Date.now());
    }
    setWaiting((n) => n + 1);
    queue.current = queue.current.then(() => send(t, step)).finally(() => setWaiting((n) => n - 1));
  };
  const put = (r: Omit<Result, "id">) => setResults((x) => [{ ...r, id: nextId.current++ }, ...x].slice(0, 50));
  const send = async (t: string, step: Step) => {
    try {
      const r = await api<ApiData<typeof ScanPost>>("/scan", { body: { text: t, step } });
      beep(r.already || r.goesBack ? "alert" : "ok");
      shake(r.already || r.goesBack ? "alert" : "ok");
      if (r.progress) {
        setLast(r.progress);
        setLastBatch({ id: r.progress.batchId, code: r.progress.batch });
        setMissing(null); // the list of missing boxes is old now
      }
      put({
        ok: true,
        text: r.message,
        code: r.info?.code,
        box: r.box?.code ?? r.info?.code,
        progress: r.progress,
        ready: r.ready,
        already: r.already,
        goesBack: !!r.goesBack,
      });
    } catch (e) {
      beep("error");
      shake("error");
      const p = parseScan(t);
      put({
        ok: false,
        text: errorText(e),
        typed: p ? p.code + (p.box ? `-${p.box}` : "") : t.slice(0, 40),
        again: errorStatus(e) === 0 ? { text: t, step } : undefined,
      });
    }
  };

  const finish = async () => {
    if (!lastBatch) return;
    setFinishing(true);
    try {
      await queue.current; // the last scans must be saved first
      const r = await api<ApiData<typeof ScanPut>>("/scan", { method: "PUT", body: { batchId: lastBatch.id } });
      setMissing(r.missing);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setFinishing(false);
    }
  };

  const s = STEPS.find((x) => x.key === step)!;
  // One answer. Called as a function, not as a component: then it is not made new each time the page changes.
  const line = (r: Result, big = false) => (
    <div
      className={clsx(
        "flex items-start gap-3 rounded-lg border p-3 animate-pop-in",
        r.ok
          ? r.ready
            ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
            : r.already || r.goesBack
              ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40"
              : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
          : "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
      )}
    >
      {r.ok ? (
        r.already || r.goesBack ? (
          <Info className="h-5 w-5 shrink-0 text-amber-600" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        )
      ) : (
        <XCircle className="h-5 w-5 shrink-0 text-red-600" />
      )}
      <div className="min-w-0 flex-1 text-sm">
        {r.code &&
          (can("shipments.view") ? (
            <Link href={`/shipments?open=${r.code}`} className="font-mono font-semibold hover:underline">
              {r.box ?? r.code}
            </Link>
          ) : (
            <span className="font-mono font-semibold">{r.box ?? r.code}</span>
          ))}
        {r.typed && <span className="break-all font-mono font-semibold">{r.typed}</span>}
        <div>{r.text}</div>
        {r.again && (
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => {
              const again = r.again!;
              setResults((x) => x.filter((y) => y.id !== r.id));
              setWaiting((n) => n + 1);
              queue.current = queue.current
                .then(() => send(again.text, again.step))
                .finally(() => setWaiting((n) => n - 1));
            }}
          >
            Try again
          </Button>
        )}
        {canDamage && r.ok && r.box && step !== "CHECK" && (
          <button
            onClick={() => setDamage(r.box!)}
            className="mt-1 inline-flex items-center gap-1 text-left text-xs font-medium text-red-600 hover:underline dark:text-red-400"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Report damage on this box
          </button>
        )}
      </div>
      {r.progress && !big && (
        <div className="whitespace-nowrap text-right text-xs text-slate-500">
          <div>Flight batch {r.progress.batch}</div>
          <div>
            <b className="text-slate-700 dark:text-slate-200">
              {r.progress.done} of {r.progress.total}
            </b>{" "}
            boxes scanned
          </div>
        </div>
      )}
    </div>
  );
  const closeCamera = (
    <Button variant="secondary" className="ml-auto" icon={<X className="h-4 w-4" />} onClick={() => openCamera(false)}>
      Close
    </Button>
  );
  const count = last ?? (trip && step !== "CHECK" ? { done: trip.scanned, total: trip.boxes, batch: trip.code } : null);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Scan"
        sub="Scan the QR sticker on each box with the phone camera or a USB scanner. Or type the box code."
      />
      <div className={clsx("mb-3 grid grid-cols-2 gap-2", worker && "sm:grid-cols-4")}>
        {steps.map((x) => (
          <button
            key={x.key}
            onClick={() => {
              setStep(x.key);
              setMissing(null);
              setLast(null);
            }}
            aria-pressed={step === x.key}
            className={clsx(
              "rounded-lg border-2 px-3 py-2 text-sm font-medium transition",
              step === x.key
                ? "border-brand bg-brand text-white"
                : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900",
            )}
          >
            {x.label}
          </button>
        ))}
      </div>
      <Alert className="mb-3">{s.help}</Alert>
      <div className="card p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(text);
            setText("");
            inputRef.current?.focus();
          }}
          className="flex flex-wrap gap-2"
        >
          <div className="relative min-w-36 flex-1">
            <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              className="input h-12 pl-10 pr-1 font-mono text-base"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Code"
              placeholder="Box code"
              autoComplete="off"
            />
          </div>
          <Button type="submit" size="lg">
            OK
          </Button>
          <Button
            type="button"
            size="lg"
            variant={camera ? "danger" : "secondary"}
            onClick={() => openCamera(!camera)}
            icon={camera ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            aria-label={camera ? "Stop the camera" : "Scan with the camera"}
            // Phone: the camera is what people use, so it is big and first. Typing a code is the second way.
            className={clsx(
              "max-sm:order-first max-sm:h-16 max-sm:w-full max-sm:text-lg",
              !camera && "max-sm:border-transparent! max-sm:bg-brand! max-sm:text-white!",
            )}
          >
            <span className="sm:hidden">{camera ? "Stop the camera" : "Scan with the camera"}</span>
            <span className="hidden sm:inline">{camera ? "Stop" : "Camera"}</span>
          </Button>
        </form>
        <p role="status" className={clsx("text-sm text-slate-500", waiting > 1 && "mt-2")}>
          {waiting > 1 ? `Saving. ${waiting} scans are waiting.` : ""}
        </p>
        {camera && (
          <div
            className={clsx(
              full && "fixed inset-0 z-50 flex flex-col gap-3 bg-slate-950 p-3 text-white short:flex-row",
            )}
            {...(full && { role: "dialog", "aria-label": s.label, "data-testid": "big-camera" })}
          >
            {full && (
              <div className="flex shrink-0 items-center gap-2 short:hidden">
                <span className="font-semibold">{s.label}</span>
                {closeCamera}
              </div>
            )}
            <div className={clsx(full && "min-h-0 min-w-0 flex-1")}>
              <CameraScanner
                full={full}
                onCode={(t) => add(t, true)}
                onLive={() => setFull(window.matchMedia("(max-width: 1023px)").matches)}
              />
            </div>
            {full && (
              <div className="shrink-0 space-y-3 overflow-y-auto short:w-1/2">
                <div className="hidden items-center short:flex">
                  <span className="font-semibold">{s.label}</span>
                  {closeCamera}
                </div>
                <div className="text-slate-900 dark:text-slate-100" aria-live="polite">
                  {results[0] ? (
                    line(results[0], true)
                  ) : (
                    <p className="py-3 text-center text-sm text-slate-300">Hold the QR sticker inside the white box.</p>
                  )}
                </div>
                {waiting > 1 && <p className="text-sm text-slate-300">Saving. {waiting} scans are waiting.</p>}
                {count && (
                  <div>
                    <div className="flex justify-between gap-3 text-lg font-bold">
                      <span>
                        {count.done} of {many(count.total, "box", "boxes")}
                      </span>
                      <span>{count.done >= count.total ? "All done" : `${count.total - count.done} left`}</span>
                    </div>
                    <div className="mt-1.5 h-2.5 rounded-full bg-slate-700">
                      <div
                        className="h-2.5 rounded-full bg-emerald-500"
                        style={{ width: `${count.total ? (count.done / count.total) * 100 : 0}%` }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-300">Flight batch {count.batch}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {worker && lastBatch && step !== "CHECK" && step !== "AIRPORT_OUT" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500">Flight batch {lastBatch.code}</span>
          <Button size="sm" variant="secondary" loading={finishing} onClick={finish}>
            I scanned all I have. Show me the missing boxes
          </Button>
        </div>
      )}
      {missing && (
        <Alert kind={missing.length ? "warn" : "ok"} className="mt-3">
          {missing.length === 0 ? (
            "Good. All boxes for your branch are scanned. Nothing is missing."
          ) : (
            <div>
              <div className="font-medium">
                {missing.length === 1 ? "1 box is missing." : `${missing.length} boxes are missing.`} We told your
                branch.
              </div>
              <ul className="mt-1 list-inside list-disc">
                {missing.map((m) => (
                  <li key={m.code + m.box}>
                    <span className="font-mono">
                      {m.code}-{m.box}
                    </span>{" "}
                    — {m.description}
                  </li>
                ))}
              </ul>
              <p className="mt-1">
                Does the airline say that a box is lost? The manager opens the item and presses &quot;Lost&quot; next to
                the box. Then the other boxes can be picked up.
              </p>
            </div>
          )}
        </Alert>
      )}

      <div className="mt-4 space-y-2">
        {results.map((r) => (
          <Fragment key={r.id}>{line(r)}</Fragment>
        ))}
      </div>
      {damage && <ReportDamageByCode code={damage} onClose={() => setDamage(null)} />}
    </div>
  );
}
