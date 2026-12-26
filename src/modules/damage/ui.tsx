"use client";
import { useFormKey } from "@/lib/use-form-key";
import { useEffect, useRef, useState } from "react";
import { Camera, X, AlertTriangle } from "lucide-react";
import { api, upload, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { Alert, Badge, Button, Checkbox, Field, Modal, Select, Textarea, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import type { GET as DamageItemGet } from "@/app/api/v1/damage/item/route";

// Damage reports: the "Report damage" window, and the list of reports on one shipment.

export const MAX_DAMAGE_PHOTOS = 4;
export const DAMAGE_CLOSED = ["PICKED_UP", "CANCELLED", "RETURNED"];

export const DECISION: Record<string, { label: string; color: "amber" | "blue" | "gray" }> = {
  PAY: { label: "Pay the customer", color: "amber" },
  FIX: { label: "Fix it", color: "blue" },
  NOTHING: { label: "No action", color: "gray" },
};

/** The owner's answer, in easy words, like "Pay the customer 500 ETB". */
export function DecisionBadge({
  r,
}: {
  r: { status: string; decision: string | null; amount: number | string | null; currency: string | null };
}) {
  if (r.status === "WAITING")
    return (
      <Badge dot color="amber">
        Waiting for an answer
      </Badge>
    );
  const d = DECISION[r.decision ?? ""] ?? { label: r.decision, color: "gray" as const };
  return (
    <Badge color={d.color}>
      {d.label}
      {r.decision === "PAY" && r.amount != null ? ` ${formatMoney(r.amount, r.currency ?? "")}` : ""}
    </Badge>
  );
}

export const LostBadge = () => (
  <span className="mx-1">
    <Badge color="red">Lost</Badge>
  </span>
);

/** 1 to 4 photos. Each one is uploaded at once. */
export function PhotoList({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // The list as it is NOW: a photo that is taken away while another one uploads must not come back.
  const now = useRef(value);
  useEffect(() => {
    now.current = value;
  }, [value]);
  return (
    <div className="flex flex-wrap gap-3">
      {value.map((u, i) => (
        <div key={u} className="relative">
          <img
            src={u}
            alt={`Damage photo ${i + 1}`}
            loading="lazy"
            decoding="async"
            className="h-20 w-20 rounded-lg object-cover"
          />
          <button
            type="button"
            onClick={() => onChange(value.filter((x) => x !== u))}
            className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full bg-slate-800 text-white shadow"
            aria-label={`Remove photo ${i + 1}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      {value.length < MAX_DAMAGE_PHOTOS && (
        <label className="relative inline-flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand">
          <Camera className="h-5 w-5 text-slate-400" />
          {busy ? "Uploading..." : "Add photo"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={busy}
            aria-label="Add photo"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              try {
                const url = await upload(f, "damage");
                onChange([...now.current, url].slice(0, MAX_DAMAGE_PHOTOS));
              } catch (err) {
                toast.error(errorText(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      )}
    </div>
  );
}

/** s: the item. box: the box that was scanned, if any. */
export function ReportDamage({
  s,
  onClose,
  onDone,
}: {
  s: { id: string; code: string; boxes: { id: string; number: number; description: string }[]; box?: number | null };
  onClose: () => void;
  onDone: () => void;
}) {
  // One box: it is chosen already. Many boxes: the worker ticks the broken ones.
  const [boxes, setBoxes] = useState<number[]>(
    s.boxes.length === 1 ? [s.boxes[0].number] : s.box && s.boxes.some((b) => b.number === s.box) ? [s.box] : [],
  );
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const once = useFormKey();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const photoGoes = usePhotoGoing();
  const send = async () => {
    if (!boxes.length) return toast.error("Please choose the damaged box.");
    if (note.trim().length < 3) return toast.error("Please write what is damaged.");
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    if (!photos.length) return toast.error("Please add at least 1 photo.");
    setBusy(true);
    try {
      await api("/damage", { once, body: { shipmentId: s.id, boxNumbers: boxes, note, photos } });
      toast.ok("Damage reported. It will be checked.");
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
      title={`Report damage: ${s.code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy || photoGoes} onClick={send}>
            Send report
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label="Which box is damaged?">
          <span className="label">Which box is damaged?</span>
          <div className="space-y-1.5">
            {s.boxes.map((b) => (
              <Checkbox
                key={b.id}
                checked={boxes.includes(b.number)}
                onChange={(v) => setBoxes(v ? [...boxes, b.number] : boxes.filter((n) => n !== b.number))}
                label={
                  <span>
                    <span className="font-mono font-semibold">
                      {s.code}-{b.number}
                    </span>
                    {b.description && <span className="text-slate-500"> {b.description}</span>}
                  </span>
                }
              />
            ))}
          </div>
        </div>
        <Field label="What is damaged?" hint="For example: box is wet, glass is broken, box is open.">
          <Textarea data-field="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
        <div role="group" aria-label="Photos">
          <span className="label">Photos (1 to {MAX_DAMAGE_PHOTOS}, needed)</span>
          <PhotoList value={photos} onChange={setPhotos} />
        </div>
        <Alert>Take clear photos, so the damage is easy to see.</Alert>
      </div>
    </Modal>
  );
}

/** Damage reports on one shipment (inside the shipment panel). */
export function DamageOnShipment({
  s,
  onPhoto,
}: {
  s: ApiData<typeof ShipmentsOneGet>["shipment"];
  onPhoto: (url: string) => void;
}) {
  const { date } = useApp();
  if (!s.damages?.length) return null;
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-1.5 font-semibold text-red-600 dark:text-red-400">
        <AlertTriangle className="h-4 w-4" />
        {s.damages.every((r) => r.lost)
          ? "Lost boxes"
          : s.damages.some((r) => r.lost)
            ? "Damage and lost boxes"
            : "Damage"}{" "}
        ({s.damages.length})
      </h3>
      <div className="space-y-2">
        {s.damages.map((r) => (
          <div
            key={r.id}
            className="rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-900/60 dark:bg-red-950/20"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold">
                Box {r.boxNumbers.map((n: number) => `${s.code}-${n}`).join(", ")}
              </span>
              {r.lost && <LostBadge />}
              <DecisionBadge r={r} />
            </div>
            <p className="mt-1 whitespace-pre-wrap">{r.note}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {r.photos.map((u: string, i: number) => (
                <button key={u} onClick={() => onPhoto(u)} aria-label={`See damage photo ${i + 1}`}>
                  <img src={u} alt="" loading="lazy" decoding="async" className="h-14 w-14 rounded object-cover" />
                </button>
              ))}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {date(r.createdAt, true)} · {r.reportedByName}
            </div>
            {r.status === "DONE" && (
              <div className="mt-1 text-xs text-slate-500">
                Answered by {r.answeredBy}
                {r.answerNote && ` — ${r.answerNote}`}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * "Report damage" for one item found by its code (drivers on My trips and Scan: they cannot open shipments).
 * codes: the items to pick from (a batch). code: one item already known (a scanned box).
 */
export function ReportDamageByCode({
  codes,
  code,
  onClose,
  onDone,
}: {
  codes?: string[];
  code?: string;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [pick, setPick] = useState(code ?? (codes?.length === 1 ? codes[0] : ""));
  const [item, setItem] = useState<ApiData<typeof DamageItemGet>["shipment"] | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const load = async (c: string) => {
    setBusy(true);
    try {
      setItem((await api<ApiData<typeof DamageItemGet>>(`/damage/item?code=${encodeURIComponent(c)}`)).shipment);
    } catch (e) {
      toast.error(errorText(e));
      if (code) onClose(); // else the next press on the same box does nothing
    } finally {
      setBusy(false);
    }
  };
  // A known code opens the report at once.
  useEffect(() => {
    if (code) load(code);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (item)
    return (
      <ReportDamage
        s={item}
        onClose={onClose}
        onDone={() => {
          onDone?.();
          onClose();
        }}
      />
    );
  if (code)
    return (
      <Modal open onClose={onClose} title={`Report damage: ${code}`}>
        <p className="py-4 text-center text-sm text-slate-500">Loading...</p>
      </Modal>
    );
  return (
    <Modal
      open
      onClose={onClose}
      title="Report damage"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!pick} onClick={() => load(pick)}>
            Next
          </Button>
        </>
      }
    >
      <Field label="Which item is damaged?" hint="The code is on the sticker of the box.">
        <Select value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">— Pick —</option>
          {(codes ?? []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
    </Modal>
  );
}
