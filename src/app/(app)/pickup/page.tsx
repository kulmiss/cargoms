"use client";
import { useList } from "@/lib/use-list";
import { useCallback, useEffect, useRef, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { useSearchParams } from "next/navigation";
import {
  HandHelping,
  ScanLine,
  IdCard,
  UserCheck,
  Users,
  Camera,
  CameraOff,
  AlertTriangle,
  Wallet,
} from "lucide-react";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useEsc } from "@/components/layers";
import { SHIPMENT_STATUS } from "@/lib/status";
import { beep, shake } from "@/lib/sound";
import { useApp } from "@/components/app-context";
import { ContactButtons } from "@/components/contact-buttons";
import { formatMoney } from "@/lib/money";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Empty,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  clsx,
  useToast,
  OldRows,
} from "@/components/ui";
import { StatusBadge, ShipmentPanel } from "@/modules/shipments/detail";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import { CameraScanner } from "@/modules/scan/camera";
import { parseScan } from "@/modules/scan/parse";
import { ReportDamage } from "@/modules/damage/ui";
import { isLost } from "@/lib/lost";
import type { ApiData } from "@/lib/api-types";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { GET as PickupGet } from "@/app/api/v1/pickup/route";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import { many } from "@/lib/plural";

/** Phone: "Ready" on every row says nothing new, this list has only ready items. */
const onlyReady = (s: { status: string; notPickedUpAt: unknown }) => s.status === "READY" && !s.notPickedUpAt;
/** Phone: nothing at the right of the name, so the name gets that room too. */
const noBadge = (s: { status: string; notPickedUpAt: unknown; due: number }) => onlyReady(s) && s.due <= 0;

export default function PickupPage() {
  const { date, waited } = useApp();
  const sp = useSearchParams();
  // ?code=ADD-48213 (from the Shipments board) fills the box.
  const [q, setQ] = useState(sp.get("code") ?? "");
  const [deb, setDeb] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  // Enter was pressed, but the search for the typed text has not come back yet: open it when it comes.
  const [enterWaiting, setEnterWaiting] = useState(false);
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState("");
  // The item that was just given out. It shows above the empty box, so the next customer needs no extra click.
  const { mutate: changeLists } = useSWRConfig();
  const [given, setGiven] = useState<{ code: string; text: string } | null>(null);
  useEffect(() => {
    if (pick) setGiven(null);
  }, [pick]);
  const inputRef = useRef<HTMLInputElement>(null);
  // The camera read a sticker or a receipt: put the code in the box. If it is one item, it opens by itself.
  const fromCamera = useCallback((text: string) => {
    const p = parseScan(text);
    if (!p) return setCamError("This is not our QR code. Scan the sticker on the box or the receipt.");
    beep("ok");
    shake("ok");
    setCamError("");
    setCamera(false);
    setQ(p.code);
    setEnterWaiting(true);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDeb(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const { data, mutate, isValidating, loading } = useList<ApiData<typeof PickupGet>>(
    `/pickup?q=${encodeURIComponent(deb)}`,
  );
  // The list on screen is for the text in the box now (not an older search that is still shown while waiting).
  const fresh = !!data && deb === q.trim() && !isValidating;
  useEffect(() => {
    if (!enterWaiting || !fresh) return;
    setEnterWaiting(false);
    if (data!.shipments.length === 1) setPick(data!.shipments[0].id);
  }, [enterWaiting, fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // A scanner types the code and presses Enter: open it at once if it is the only match.
    if (
      data?.shipments?.length === 1 &&
      deb &&
      deb === q.trim() &&
      // The old code of a returned item finds its trip back.
      // (parseScan reads a code, a box code like ADD-48213-2, a code with 6 numbers, and the link on a sticker.)
      [data.shipments[0].code, data.shipments[0].returnOf?.code].includes(parseScan(deb)?.code)
    )
      setPick(data.shipments[0].id);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back to the list. A typed phone or name stays; a full code goes away, so the next scan starts in an empty box.
  const back = () => {
    setPick(null);
    void mutate();
    if (parseScan(q)) setQ("");
  };
  // The Back button of the phone closes the item, not the page.
  useEsc(!!pick, back, true);

  if (pick)
    return (
      <PickupFlow
        id={pick}
        onBack={back}
        onDone={(done) => {
          setPick(null);
          setGiven(done);
          setQ("");
          // Take the item out of every list on this page at once. Else it still shows as "Ready" for a moment.
          void changeLists<ApiData<typeof PickupGet>>(
            (k) => typeof k === "string" && k.startsWith("/pickup?"),
            (old) => old && { ...old, shipments: old.shipments.filter((x) => x.id !== pick) },
          );
          window.scrollTo(0, 0);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
      />
    );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Pick up" sub="The receiver brings the code and an ID card." />
      <div role="status">
        {given && (
          <Alert kind="ok" className="mb-4">
            <span className="font-semibold">Done. Item given out.</span>{" "}
            <span className="font-mono font-semibold">{given.code}</span>
            {given.text}
          </Alert>
        )}
      </div>
      <div className="card p-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-36 flex-1">
            <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              autoFocus
              className="input h-14 pl-11 pr-1 font-mono text-base max-[340px]:pl-9 max-[340px]:placeholder:font-sans sm:text-lg"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setEnterWaiting(false);
              }}
              aria-label="Code or phone of the receiver"
              placeholder="Code or phone"
              onKeyDown={(e) => {
                // Before, Enter used the list on screen, even when it was still the OLD list (the search for the
                // new text had not come back yet). With one item waiting, a wrong code + Enter opened THAT item.
                if (e.key !== "Enter") return;
                if (fresh) {
                  if (data!.shipments.length === 1) setPick(data!.shipments[0].id);
                } else setEnterWaiting(true);
              }}
            />
          </div>
          <Button
            type="button"
            size="lg"
            className="h-14"
            variant={camera ? "danger" : "secondary"}
            onClick={() => {
              setCamError("");
              setCamera(!camera);
            }}
            icon={camera ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
            aria-label={camera ? "Stop the camera" : "Scan with the camera"}
          >
            <span className="hidden sm:inline">{camera ? "Stop" : "Camera"}</span>
          </Button>
        </div>
        {camera && <CameraScanner onCode={fromCamera} />}
        {camera && camError && (
          <Alert kind="warn" className="mt-2">
            {camError}
          </Alert>
        )}
      </div>
      <div className="card mt-4">
        <div className="border-b border-slate-200 px-4 py-2 text-sm font-semibold dark:border-slate-800">
          {deb ? "Found" : "Ready to pick up at your branch"}
        </div>
        {!data ? (
          <Skeleton />
        ) : data.shipments.length === 0 ? (
          <Empty
            icon={<HandHelping className="h-8 w-8" />}
            title={deb ? "No item found for your branch" : "No items waiting"}
            text={deb ? "Check the code. The item must be at your branch." : undefined}
          />
        ) : (
          <OldRows on={loading} className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.shipments.map((s) => (
              <button
                key={s.id}
                onClick={() => setPick(s.id)}
                // Phone: two short lines (a grid), so more items fit. Not with very big letters: they need more lines. Bigger screens: all on one line.
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-slate-50 max-sm:min-[20rem]:grid max-sm:min-[20rem]:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:gap-x-2 max-sm:gap-y-0.5 max-sm:py-2.5 dark:hover:bg-slate-800/50"
              >
                <span className="font-mono text-base font-semibold">{s.code}</span>
                {/* The name is what the worker looks for, so it is never cut. A very small phone gives it its own line. */}
                <span
                  className={clsx(
                    "max-sm:[overflow-wrap:anywhere] max-[22.4rem]:col-span-3 max-[22.4rem]:row-start-2",
                    noBadge(s) && "max-sm:col-span-2",
                  )}
                >
                  {s.receiver.name}
                </span>
                <span className="text-slate-500 max-sm:col-span-2 max-sm:row-start-2 max-sm:truncate max-sm:text-sm max-[22.4rem]:row-start-3 max-[22.4rem]:whitespace-normal sm:contents">
                  <span className="text-sm">{s.receiver.phone}</span>
                  <span className="sm:hidden"> · </span>
                  <span className="whitespace-nowrap sm:text-xs">
                    <span className="max-sm:hidden">from {s.originBranch.city.name} · </span>
                    {many(s._count.boxes, "box", "boxes")}
                  </span>
                </span>
                <span
                  className={clsx(
                    "ml-auto flex flex-wrap justify-end gap-1 max-[22.4rem]:col-start-3 max-[22.4rem]:row-start-1",
                    noBadge(s) && "max-sm:hidden",
                  )}
                >
                  {s.due > 0 && <Badge color="amber">To pay {formatMoney(s.due, s.currency)}</Badge>}
                  <span className={clsx("contents", onlyReady(s) && "max-sm:hidden")}>
                    <StatusBadge status={s.status} notPickedUp={!!s.notPickedUpAt} />
                  </span>
                </span>
                {s.readyAt && (
                  <span
                    className="w-full text-xs text-slate-500 max-sm:col-start-3 max-sm:row-start-2 max-sm:w-auto max-sm:text-right max-[22.4rem]:row-start-3 dark:text-slate-400"
                    title={date(s.readyAt, true)}
                  >
                    {waited(s.readyAt) > 0 ? (
                      <>
                        Waiting {many(waited(s.readyAt), "day")}
                        <span className="max-sm:hidden">, since {date(s.readyAt)}</span>
                      </>
                    ) : (
                      "Ready since today"
                    )}
                  </span>
                )}
              </button>
            ))}
          </OldRows>
        )}
      </div>
    </div>
  );
}

function PickupFlow({
  id,
  onBack,
  onDone,
}: {
  id: string;
  onBack: () => void;
  onDone: (done: { code: string; text: string }) => void;
}) {
  const photoGoes = usePhotoGoing();
  const { data, mutate } = useSWR<ApiData<typeof ShipmentsOneGet>>(`/shipments/${id}`, fetcher, {
    refreshInterval: 20_000, // a coworker may give the item out while this page is open
  });
  const { data: pt } = useSWR<ApiData<typeof PaymentTypesGet>>("/payment-types", fetcher);
  const { can, on, date } = useApp();
  const [damage, setDamage] = useState(false);
  const toast = useToast();
  const [idOk, setIdOk] = useState(false);
  const [who, setWho] = useState<"receiver" | "other">("receiver");
  const [otherName, setOtherName] = useState("");
  const [approvedHow, setApproved] = useState<"" | "SMS" | "CALL">("");
  const [typeId, setTypeId] = useState("");
  const [proof, setProof] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const s = data?.shipment;
  if (!s) return <Skeleton rows={6} />;
  const due = Math.max(0, s.total - s.paidAmount);
  const types = (pt?.types ?? []).filter(
    (t) => t.active && (!t.countryId || t.countryId === s.destBranch.city.countryId),
  );
  // The ID card of one person says nothing about the other one: it must be checked again.
  const pickWho = (v: typeof who) => {
    if (v === who) return;
    setWho(v);
    setIdOk(false);
  };
  const t = types.find((x) => x.id === (typeId || types[0]?.id));
  const blocked =
    s.status !== "READY"
      ? s.status === "PICKED_UP"
        ? `This item was already picked up${s.pickedUpAt ? ` (${date(s.pickedUpAt, true)})` : ""}. Do not give it out again.`
        : s.status === "ARRIVED"
          ? "Not all boxes are scanned in yet. Scan them on the Scan page first."
          : `This item is not ready to pick up. Its step now: ${SHIPMENT_STATUS[s.status]?.label ?? s.status}.`
      : s.decision === "RETURN"
        ? "This item must be sent BACK. Do not give it out."
        : due > 0 && !s.destBranch.city.country.currencies.includes(s.currency)
          ? `This item is not paid yet (${formatMoney(due, s.currency)}). ${s.destBranch.name} cannot take ${s.currency}. Ask ${s.originBranch.name} to take the payment first.`
          : due > 0 && !can("payments.take")
            ? "This item is not paid yet. You are not allowed to take money. Ask a coworker who can take money."
            : null;
  const lost = s.boxes.filter(isLost);
  const damages = s.damages.filter((r) => !r.lost);
  const canFinish =
    !blocked &&
    idOk &&
    (who === "receiver" || (otherName.trim().length >= 3 && approvedHow)) &&
    (due === 0 || (t && (!t.needsPhoto || proof)));

  // The big button is gray until everything is done. Say what is still missing.
  const next =
    who === "other" && otherName.trim().length < 3
      ? "Type the name of the person who picks up (2)."
      : !idOk
        ? "First check the ID card (1)."
        : who === "other" && !approvedHow
          ? "Pick how the receiver agreed (2)."
          : due > 0 && pt && !t
            ? "There is no way to pay for this country yet. Ask your manager."
            : due > 0 && t?.needsPhoto && !proof
              ? "Take a photo of the payment proof (3)."
              : null;

  const finish = async () => {
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    setBusy(true);
    try {
      await api(`/shipments/${s.id}/pickup`, {
        body: {
          idChecked: true,
          who,
          otherName: who === "other" ? otherName : undefined,
          approvedHow: who === "other" ? approvedHow : undefined,
          expectDue: due,
          payment: due > 0 ? { paymentTypeId: t!.id, proofUrl: proof } : undefined,
        },
      });
      beep("ok");
      onDone({
        code: s.code,
        text: s.returnOfId
          ? " is back with the sender."
          : on("messages")
            ? " is given out. The sender gets a message."
            : " is given out.",
      });
    } catch (e) {
      toast.error(errorText(e));
      void mutate(); // it may be given out or paid by a coworker: show how it is now
    } finally {
      setBusy(false);
    }
  };

  const Step = ({
    n,
    title,
    icon,
    ok,
    children,
  }: {
    n: number;
    title: string;
    icon: React.ReactNode;
    ok: boolean;
    children: React.ReactNode;
  }) => (
    <div className="card p-4">
      <div className="mb-3 flex items-center gap-2 font-semibold">
        <span
          className={clsx(
            "grid h-7 w-7 place-items-center rounded-full text-xs",
            ok ? "bg-emerald-500 text-white" : "bg-slate-200 dark:bg-slate-700",
          )}
        >
          {ok ? "✓" : n}
        </span>
        <span className="text-brand">{icon}</span>
        {title}
      </div>
      {children}
    </div>
  );

  return (
    <div className={clsx("mx-auto max-w-2xl space-y-4", !blocked && "max-lg:pb-10")}>
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="-my-2 py-2 text-sm text-slate-500 hover:text-brand">
          ← Back
        </button>
        <button onClick={() => setDetails(true)} className="tap text-sm text-brand hover:underline">
          See all details
        </button>
      </div>
      <div className="card p-4 text-center">
        <div className="font-mono text-3xl font-bold tracking-wider">{s.code}</div>
        <div className="mt-1 text-sm text-slate-500">
          {many(s.boxes.length, "box", "boxes")}
          {lost.length > 0 && ` (${lost.length} lost)`} · from {s.originBranch.name}, {s.originBranch.city.name}
        </div>
      </div>
      {blocked && <Alert kind="danger">{blocked}</Alert>}
      {!blocked && lost.length > 0 && (
        <Alert kind="warn">
          <span className="font-semibold">
            {lost.length === 1 ? "Box" : "Boxes"} {lost.map((b) => `${s.code}-${b.number}`).join(", ")}{" "}
            {lost.length === 1 ? "is" : "are"} lost.
          </span>{" "}
          Give the other {many(s.boxes.length - lost.length, "box", "boxes")}. Tell the receiver first.
        </Alert>
      )}
      {on("damage") && damages.length > 0 && (
        <Alert kind="warn">
          This item has a damage report ({damages.length}). Show the damage to the receiver before you give it.{" "}
          <button onClick={() => setDetails(true)} className="font-semibold underline">
            See the photos
          </button>
        </Alert>
      )}
      {!blocked &&
        Step({
          n: 1,
          title: "Check the ID card",
          icon: <IdCard className="h-4 w-4" />,
          ok: idOk,
          children: (
            <div className="space-y-3">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                <div className="text-xs text-slate-500">
                  {who === "receiver" ? "Receiver name" : "Name of the person"} (must match the ID)
                </div>
                {who === "receiver" || otherName ? (
                  <div className="text-xl font-semibold">{who === "receiver" ? s.receiver.name : otherName}</div>
                ) : (
                  <div className="text-sm font-medium">Type the name in step 2 below.</div>
                )}
                {who === "receiver" && <div className="text-sm text-slate-500">{s.receiver.phone}</div>}
                {/* The buttons always call the receiver. When someone else is here, say so. */}
                {who === "other" && on("contact_buttons") && (
                  <div className="mt-3 border-t border-slate-200 pt-2 text-sm lg:hidden dark:border-slate-700">
                    <b>Call the receiver</b>
                    <div className="text-slate-500">Ask {s.receiver.name} if this person may take the item.</div>
                  </div>
                )}
                <ContactButtons name={s.receiver.name} phone={s.receiver.phone} className="mt-2" />
              </div>
              <Checkbox
                checked={idOk}
                onChange={setIdOk}
                label={<b>I checked the ID card. The name and photo match the person.</b>}
              />
              <p className="text-xs text-slate-500">Nothing about the ID is saved.</p>
            </div>
          ),
        })}
      {!blocked &&
        Step({
          n: 2,
          title: "Who picks up?",
          icon: <Users className="h-4 w-4" />,
          ok: who === "receiver" || (otherName.trim().length >= 3 && !!approvedHow),
          children: (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => pickWho("receiver")}
                  aria-pressed={who === "receiver"}
                  className={clsx(
                    "rounded-lg border-2 p-3 text-left text-sm",
                    who === "receiver"
                      ? "border-brand bg-brand-50 dark:bg-slate-800"
                      : "border-slate-200 dark:border-slate-700",
                  )}
                >
                  <UserCheck className="mb-1 h-4 w-4" />
                  <b>The receiver</b>
                </button>
                <button
                  onClick={() => pickWho("other")}
                  aria-pressed={who === "other"}
                  className={clsx(
                    "rounded-lg border-2 p-3 text-left text-sm",
                    who === "other"
                      ? "border-brand bg-brand-50 dark:bg-slate-800"
                      : "border-slate-200 dark:border-slate-700",
                  )}
                >
                  <Users className="mb-1 h-4 w-4" />
                  <b>Someone else</b>
                  <div className="text-xs text-slate-500">Only if the receiver agrees</div>
                </button>
              </div>
              {who === "other" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name of the person (as on their ID)">
                    <Input value={otherName} onChange={(e) => setOtherName(e.target.value)} />
                  </Field>
                  <Field label="How did the receiver agree?">
                    <Select value={approvedHow} onChange={(e) => setApproved(e.target.value as never)}>
                      <option value="">— Pick —</option>
                      <option value="SMS">Receiver replied by SMS</option>
                      <option value="CALL">I called the receiver</option>
                    </Select>
                  </Field>
                </div>
              )}
            </div>
          ),
        })}
      {!blocked &&
        due > 0 &&
        Step({
          n: 3,
          title: "Take payment",
          icon: <Wallet className="h-4 w-4" />,
          ok: !!(t && (!t.needsPhoto || proof)),
          children: (
            <div className="space-y-3">
              <div className="rounded-lg bg-amber-50 p-3 text-center dark:bg-amber-950/40">
                <div className="text-xs text-amber-800 dark:text-amber-300">Receiver pays</div>
                <div className="text-2xl font-bold">{formatMoney(due, s.currency)}</div>
              </div>
              <Field label="How does the receiver pay?">
                <Select
                  value={t?.id ?? ""}
                  onChange={(e) => {
                    setTypeId(e.target.value);
                    setProof(null);
                  }}
                >
                  {types.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {t?.needsPhoto && (
                <PhotoPick label="Photo of payment proof (needed)" value={proof} onChange={setProof} folder="proof" />
              )}
            </div>
          ),
        })}
      {!blocked && (
        // Phones and tablets: always at the bottom of the screen, so nobody has to look for it.
        <div
          data-own-bar
          className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:m-0 max-lg:border-t max-lg:border-slate-200 max-lg:bg-white max-lg:px-3 max-lg:py-2.5 max-lg:shadow-[0_-4px_14px_rgb(0_0_0/0.08)] max-lg:sm:px-5 max-lg:dark:border-slate-800 max-lg:dark:bg-slate-900"
        >
          <Button
            size="lg"
            variant="success"
            className="h-14 w-full text-lg max-lg:short:h-11"
            disabled={!canFinish}
            loading={busy || photoGoes}
            onClick={finish}
          >
            Done — give the item
          </Button>
          <p role="status" className="mt-2 text-center text-sm text-slate-500 empty:mt-0 max-lg:mt-1.5">
            {next}
          </p>
        </div>
      )}
      {on("damage") && can("damage.report") && (
        <Button
          variant="secondary"
          className="w-full"
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => setDamage(true)}
        >
          The receiver sees damage? Report damage
        </Button>
      )}
      {details && <ShipmentPanel id={s.id} onClose={() => setDetails(false)} onChanged={() => mutate()} />}
      {damage && (
        <ReportDamage
          s={s}
          onClose={() => setDamage(false)}
          onDone={() => {
            setDamage(false);
            mutate();
          }}
        />
      )}
    </div>
  );
}
