"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CameraOff, ScanLine, CheckCircle2, XCircle, Info, AlertTriangle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { api, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { beep } from "@/lib/sound";
import { Alert, Button, PageHeader, clsx } from "@/components/ui";
import { ReportDamageByCode } from "@/modules/damage/ui";
import type { ApiData } from "@/lib/api-types";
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
  code?: string;
  box?: string;
  progress?: Scanned["progress"];
  ready?: boolean;
  already?: boolean;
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
  const [camera, setCamera] = useState(false);
  const [lastBatch, setLastBatch] = useState<{ id: string; code: string | undefined } | null>(null);
  const [missing, setMissing] = useState<ApiData<typeof ScanPut>["missing"] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const recent = useRef(new Map<string, number>());

  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  const send = async (raw: string) => {
    const t = raw.trim();
    if (!t || busy.current) return;
    // The camera sees the same code many times; ignore repeats for 3 seconds.
    const last = recent.current.get(t);
    if (last && Date.now() - last < 3000) return;
    recent.current.set(t, Date.now());
    busy.current = true;
    try {
      const r = await api<ApiData<typeof ScanPost>>("/scan", { body: { text: t, step } });
      beep(r.already ? "alert" : "ok");
      if (r.progress) setLastBatch({ id: r.progress.batchId, code: r.progress.batch });
      setResults((x) =>
        [
          {
            id: Date.now(),
            ok: true,
            text: r.message,
            code: r.info?.code,
            box: r.box?.code ?? r.info?.code,
            progress: r.progress,
            ready: r.ready,
            already: r.already,
          },
          ...x,
        ].slice(0, 50),
      );
    } catch (e) {
      beep("error");
      setResults((x) => [{ id: Date.now(), ok: false, text: errorText(e) }, ...x].slice(0, 50));
    } finally {
      busy.current = false;
      setText("");
      inputRef.current?.focus();
    }
  };

  const finish = async () => {
    if (!lastBatch) return;
    const r = await api<ApiData<typeof ScanPut>>("/scan", { method: "PUT", body: { batchId: lastBatch.id } });
    setMissing(r.missing);
  };

  const s = STEPS.find((x) => x.key === step)!;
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
            }}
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
            send(text);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              className="input h-12 pl-10 font-mono text-base"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Code"
              placeholder="Scan, or type the box code, like ADD-48213-1"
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
            onClick={() => setCamera(!camera)}
            icon={camera ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
          >
            <span className="hidden sm:inline">{camera ? "Stop" : "Camera"}</span>
          </Button>
        </form>
        {camera && <CameraScanner onCode={send} />}
      </div>

      {worker && lastBatch && step !== "CHECK" && step !== "AIRPORT_OUT" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500">Flight batch {lastBatch.code}</span>
          <Button size="sm" variant="secondary" onClick={finish}>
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
            </div>
          )}
        </Alert>
      )}

      <div className="mt-4 space-y-2">
        {results.map((r) => (
          <div
            key={r.id}
            className={clsx(
              "flex items-start gap-3 rounded-lg border p-3 animate-pop-in",
              r.ok
                ? r.ready
                  ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
                  : r.already
                    ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40"
                    : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                : "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
            )}
          >
            {r.ok ? (
              r.already ? (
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
                    {r.code}
                  </Link>
                ) : (
                  <span className="font-mono font-semibold">{r.code}</span>
                ))}
              <div>{r.text}</div>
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
            {r.progress && (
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
        ))}
      </div>
      {damage && <ReportDamageByCode code={damage} onClose={() => setDamage(null)} />}
    </div>
  );
}

function CameraScanner({ onCode }: { onCode: (t: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    (async () => {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video.current!,
          (res) => {
            if (res) cb.current(res.getText());
          },
        );
        if (cancelled) controls.stop();
        stop = () => controls.stop();
      } catch (e) {
        setErr(
          (e as { name?: string } | null)?.name === "NotAllowedError"
            ? "The camera is blocked. Please allow the camera for this website, then try again."
            : "We could not open the camera. Use a USB scanner, or type the box code.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return (
    <div className="mt-3">
      {err ? (
        <Alert kind="danger">{err}</Alert>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-black">
          <video ref={video} className="mx-auto max-h-[50vh] w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="h-48 w-48 rounded-xl border-4 border-white/80" />
          </div>
        </div>
      )}
    </div>
  );
}
