"use client";
import { AddFirst } from "@/components/add-first";
import { useFormKey } from "@/lib/use-form-key";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import {
  Plus,
  Trash2,
  Camera,
  Printer,
  PackagePlus,
  AlertTriangle,
  CheckCircle2,
  User,
  MapPin,
  Wallet,
  Package,
  ShoppingBag,
  Gift,
} from "lucide-react";
import {
  ClientError,
  api,
  fetcher,
  markField,
  upload,
  errorStatus,
  errorText,
  photoGoing,
  PHOTO_WAIT,
} from "@/lib/client";
import { useApp } from "@/components/app-context";
import { BAD_NUMBER, typedNumber, boxPrice, formatMoney, round2 } from "@/lib/money";
import { forbiddenHits } from "@/lib/rules";
import {
  Alert,
  Button,
  LinkButton,
  Checkbox,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  clsx,
  useToast,
} from "@/components/ui";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import { PrintAll } from "./print-all";
import { loyaltyDiscount } from "@/lib/loyalty";
import type { LoyaltyInfo } from "@/modules/loyalty/service";
import type { ApiData } from "@/lib/api-types";
import type { GET as PricesRoutePricesGet } from "@/app/api/v1/prices/route-prices/route";
import type { GET as ShipmentsFormDataGet } from "@/app/api/v1/shipments/form-data/route";
import type { GET as CustomersLookupGet } from "@/app/api/v1/customers/lookup/route";
import type { POST as ShipmentsPost } from "@/app/api/v1/shipments/route";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useLeaveGuard } from "@/components/leave-guard";

type LastReceiver = NonNullable<ApiData<typeof CustomersLookupGet>["receivers"]>[number];

type Category = ApiData<typeof ShipmentsFormDataGet>["categories"][number];

type Box = {
  key: number;
  categoryId: string;
  description: string;
  declaredValue: string;
  weightKg: string;
  photoUrl: string | null;
};
/** With more cities than this, a list is faster to read than buttons. */
const MAX_CITY_BUTTONS = 12;
const TOO_MUCH = "The discount is bigger than the price.";
const emptyBox = (k: number, categoryId = ""): Box => ({
  key: k,
  categoryId,
  description: "",
  declaredValue: "",
  weightKg: "",
  photoUrl: null,
});

export default function NewShipmentForm() {
  const { user, on, can } = useApp();
  // A role without "Take payments" can only save "Receiver pays" items.
  const takesMoney = can("payments.take");
  const { data: fd, mutate: loadForm } = useSWR<ApiData<typeof ShipmentsFormDataGet>>("/shipments/form-data", fetcher, {
    revalidateOnFocus: false,
  });
  const toast = useToast();

  const [originId, setOriginId] = useState<string>(user.branchId ?? "");
  const [cityId, setCityId] = useState("");
  const [destId, setDestId] = useState("");
  const [sender, setSender] = useState({ phone: "", name: "" });
  const [receiver, setReceiver] = useState({ phone: "", name: "" });
  const [boxes, setBoxes] = useState<Box[]>([emptyBox(1)]);
  const [payer, setPayer] = useState<"SENDER" | "RECEIVER">(takesMoney ? "SENDER" : "RECEIVER");
  const [currency, setCurrency] = useState("");
  const [paymentTypeId, setPaymentTypeId] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [discount, setDiscount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [note, setNote] = useState("");
  // Loyalty: the numbers of the sender (for the phone in "phone"), and "set the discount to 0".
  const [loy, setLoy] = useState<(LoyaltyInfo & { phone: string }) | null>(null);
  const [loyRemove, setLoyRemove] = useState(false);
  const [loyReason, setLoyReason] = useState("");
  // Branch supplies used to pack (bags, tape...). The last ones used are filled in, and kept for the next shipment.
  const [packs, setPacks] = useState<{ key: number; itemId: string; qty: string }[] | null>(null);
  const [packsOpen, setPacksOpen] = useState(false); // phones: the lines are open to change
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The box with the problem, and the text under it. The Save button is far away on a phone.
  const [wrong, setWrong] = useState<{ field: string; text: string } | null>(null);
  const wrongAt = (field: string) => (wrong?.field === field ? wrong.text : null);
  const [done, setDone] = useState<null | { id: string; code: string; warnings: string[]; print: boolean }>(null);
  const [printing, setPrinting] = useState(false); // which button was pressed: "Save and print" or "Save shipment"
  // The people this sender sent to before. One tap fills in the receiver, city and branch.
  // Names that came from the phone number, not from the worker. When the phone is changed, they go away again.
  const filled = useRef({ sender: "", receiver: "" });
  const nameFor = (who: "sender" | "receiver", name: string) => (name && name === filled.current[who] ? "" : name);
  const photoGoes = usePhotoGoing();
  const [lastReceivers, setLastReceivers] = useState<{ phone: string; list: LastReceiver[] } | null>(null);
  const keyRef = useRef(2);
  const senderPhoneRef = useRef<HTMLInputElement>(null);

  const branches = fd?.branches ?? [];
  const supplies = fd?.supplies ?? null; // null = the supplies feature is off
  const origin = branches.find((b) => b.id === originId);
  const cities = useMemo(() => {
    const m = new Map<string, (typeof branches)[number]["city"]>();
    for (const b of branches) if (b.cityId !== origin?.cityId) m.set(b.cityId, b.city);
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [branches, origin]);
  const cityButtons = cities.length > 0 && cities.length <= MAX_CITY_BUTTONS;
  const destBranches = branches.filter((b) => b.cityId === cityId);
  const dest = branches.find((b) => b.id === destId);

  // Start: remember last city and branch this worker picked.
  useEffect(() => {
    if (!fd) return;
    if (!originId && fd.branches.length && user.allBranches) setOriginId(fd.myBranchId ?? fd.branches[0].id);
    if (!cityId && fd.prefs.lastDestCityId && fd.branches.some((b) => b.cityId === fd.prefs.lastDestCityId)) {
      setCityId(fd.prefs.lastDestCityId);
      const lastBranch = fd.prefs.lastDestBranchId;
      if (lastBranch && fd.branches.some((b) => b.id === lastBranch)) setDestId(lastBranch);
    }
    const supplies = fd.supplies;
    if (supplies && packs === null) {
      const ok = (fd.lastSupplies ?? []).filter((l) => supplies.some((s) => s.id === l.itemId));
      setPacks(ok.map((l) => ({ key: keyRef.current++, itemId: l.itemId, qty: String(l.qty) })));
    }
    if (fd.categories.length)
      setBoxes((bx) => bx.map((b) => (b.categoryId ? b : { ...b, categoryId: fd.categories[0].id })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fd]);

  // "Copy to a new shipment": ?copy=<id> fills the form with everything from an old item (photos and money are not copied).
  const router = useRouter();
  const params = useSearchParams();
  const copyId = params.get("copy");
  const copied = useRef<string | null>(null);
  useEffect(() => {
    if (!fd || !copyId || copied.current === copyId) return;
    copied.current = copyId;
    api<ApiData<typeof ShipmentsOneGet>>(`/shipments/${encodeURIComponent(copyId)}`)
      .then(({ shipment: s }) => {
        if (user.allBranches && fd.branches.some((b) => b.id === s.originBranchId)) setOriginId(s.originBranchId);
        if (fd.branches.some((b) => b.id === s.destBranchId)) {
          setCityId(s.toCityId);
          setDestId(s.destBranchId);
        }
        setSender({ phone: s.sender.phone, name: s.sender.name });
        setReceiver({ phone: s.receiver.phone, name: s.receiver.name });
        setBoxes(
          s.boxes.map((b) => ({
            ...emptyBox(keyRef.current++, cats[b.categoryId] ? b.categoryId : fd.categories[0]?.id),
            description: b.description,
            declaredValue: b.declaredValue ? String(b.declaredValue) : "",
            weightKg: b.weightKg ? String(b.weightKg) : "",
          })),
        );
        if (s.payer === "RECEIVER" || takesMoney) setPayer(s.payer === "RECEIVER" ? "RECEIVER" : "SENDER");
        setNote(s.note);
        if (loyaltyOn) lookupSender(s.sender.phone).catch(() => {});
        toast.info(`Copied from ${s.code}. Check everything, then save.`);
      })
      .catch((e) => toast.error(errorText(e)));
    // Take "?copy=" out of the address, so a refresh does not fill the form again.
    router.replace("/shipments/new");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fd, copyId]);

  // "New shipment" in the Customers list: ?phone=<phone> fills in the sender (the name and the last receivers too).
  const startPhone = params.get("phone");
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!fd || !startPhone || started.current === startPhone) return;
    started.current = startPhone;
    setSender({ phone: startPhone, name: "" });
    lookupSender(startPhone).catch(() => {});
    router.replace("/shipments/new"); // a refresh does not fill the form again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fd, startPhone]);

  useEffect(() => {
    if (destBranches.length === 1) setDestId(destBranches[0].id);
    else if (!destBranches.some((b) => b.id === destId)) setDestId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityId]);

  // Money type: sender pays -> sending country; receiver pays -> pickup country.
  const currencies: string[] =
    payer === "SENDER" ? (origin?.city.country.currencies ?? []) : (dest?.city.country.currencies ?? []);
  useEffect(() => {
    if (!currencies.includes(currency)) setCurrency(currencies[0] ?? "");
  }, [currencies.join(","), currency]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: rp, mutate: loadPrices } = useSWR<ApiData<typeof PricesRoutePricesGet>>(
    origin && cityId ? `/prices/route-prices?from=${origin.cityId}&to=${cityId}` : null,
    fetcher,
    { revalidateOnFocus: false },
  );

  const payTypes = (fd?.paymentTypes ?? []).filter((t) => !t.countryId || t.countryId === origin?.city.country.id);
  const payType = payTypes.find((t) => t.id === paymentTypeId);
  useEffect(() => {
    // Also when the sending branch is now in another country: the old way to pay is not used there. The box showed
    // the first one of the list, but the old one was sent, and the save stopped.
    if (payType || !payTypes.length) return;
    setPaymentTypeId(payTypes.find((t) => t.kind === "CASH")?.id ?? payTypes[0].id);
    setProofUrl(null);
  }, [payTypes.map((t) => t.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live price
  const cats = Object.fromEntries((fd?.categories ?? []).map((c) => [c.id, c]));
  const lines = boxes.map((b) => {
    const cat = cats[b.categoryId];
    const amount = rp?.prices?.[b.categoryId]?.[currency] ?? null;
    const typed = typedNumber(b.weightKg);
    const w = typed ? round2(typed) : null; // same 2 decimals as the server
    const price = cat ? boxPrice({ categoryId: b.categoryId, mode: cat.mode, amount, weightKg: w }) : null;
    let problem: string | null = null;
    if (Number.isNaN(typed) || Number.isNaN(typedNumber(b.declaredValue))) problem = BAD_NUMBER;
    else if (cat && amount == null && rp) problem = `No price for "${cat.name}" on this route in ${currency}.`;
    else if (cat?.mode === "KG" && !w) problem = "Type the weight (price is per kg).";
    return { price, problem, cat };
  });
  const subtotal = round2(lines.reduce((s, l) => s + (l.price ?? 0), 0));
  // Same rule as the server: the loyalty % comes off the whole price first, then the manager's discount.
  const loyNow = loy && loy.phone === sender.phone ? loy : null;
  const loyOff = loyNow?.ready && !loyRemove ? loyaltyDiscount(subtotal, loyNow.percent) : 0;
  // 2 decimals, like the server: the total on the screen must be the total that is saved.
  const disc = round2(Math.min(typedNumber(discount) || 0, round2(subtotal - loyOff)));
  // Before, a discount that was typed too big became the whole price, and the shipment was free.
  const tooMuch = lines.every((l) => l.price != null) && (typedNumber(discount) || 0) > round2(subtotal - loyOff);
  const total = round2(subtotal - loyOff - disc);
  const warnings: string[] = [];
  boxes.forEach((b, i) => {
    if (fd && (typedNumber(b.weightKg) ?? 0) > fd.maxWeightKg)
      warnings.push(`Box ${i + 1} is over the max weight (${fd.maxWeightKg} kg).`);
    const hits = fd ? forbiddenHits(b.description, fd.forbiddenItems) : [];
    if (hits.length) warnings.push(`Box ${i + 1} may be a forbidden item: ${hits.join(", ")}.`);
  });

  // Typing a phone fills in the name
  const lookup = useCallback(
    async (phone: string, branchId: string | undefined, set: (n: string) => void) => {
      if (!on("customers") || phone.replace(/\D/g, "").length < 7) return;
      try {
        const r = await api<ApiData<typeof CustomersLookupGet>>(
          `/customers/lookup?phone=${encodeURIComponent(phone)}${branchId ? `&branchId=${branchId}` : ""}`,
        );
        if (r.customer) set(r.customer.name);
      } catch {}
    },
    [on],
  );

  // The sender's loyalty numbers. Returns null when loyalty is off or the phone is not complete.
  const loyaltyOn = !!fd?.loyalty?.on;
  const lookupSender = useCallback(
    async (phone: string) => {
      if (phone.replace(/\D/g, "").length < 7) return null;
      const r = await api<ApiData<typeof CustomersLookupGet>>(
        `/customers/lookup?role=sender&phone=${encodeURIComponent(phone)}${originId ? `&branchId=${originId}` : ""}`,
      );
      const { customer } = r;
      if (customer && on("customers"))
        setSender((s) => {
          if (s.phone !== phone || s.name) return s;
          filled.current.sender = customer.name;
          return { ...s, name: customer.name };
        });
      setLastReceivers({ phone, list: r.receivers ?? [] });
      const loyalty = "loyalty" in r ? r.loyalty : undefined;
      const info = loyalty ? { ...loyalty, phone } : null;
      setLoy(info);
      return info;
    },
    [originId, on],
  );

  const fillReceiver = (x: LastReceiver) => {
    filled.current.receiver = x.name;
    setReceiver({ phone: x.phone, name: x.name });
    // The branch may be turned off now, or in this same city: then the worker picks another one.
    const b = branches.find((y) => y.id === x.destBranchId);
    if (b && b.cityId !== origin?.cityId) {
      setCityId(b.cityId);
      setDestId(b.id);
    }
  };

  const addBox = useCallback(() => {
    setBoxes((b) => [...b, emptyBox(keyRef.current++, b[b.length - 1]?.categoryId ?? fd?.categories?.[0]?.id ?? "")]);
  }, [fd]);

  const reset = () => {
    setSender({ phone: "", name: "" });
    setReceiver({ phone: "", name: "" });
    setBoxes([emptyBox(keyRef.current++, fd?.categories?.[0]?.id ?? "")]);
    setPayer(takesMoney ? "SENDER" : "RECEIVER");
    setProofUrl(null);
    setDiscount("");
    setDiscountReason("");
    setLoy(null);
    setLastReceivers(null);
    setLoyRemove(false);
    setLoyReason("");
    setNote("");
    setDone(null);
    setError(null);
    setWrong(null);
    // Put the cursor in the sender phone, but never take it away from a box the worker already clicked
    // (fast typing went into the wrong box before).
    setTimeout(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el.tagName === "BUTTON") senderPhoneRef.current?.focus();
    }, 50);
  };

  // A ref changes at once (state waits for the next screen update). So two fast key presses save only once.
  const saving = useRef(false);
  const once = useFormKey();
  const save = useCallback(
    async (print = false) => {
      if (busy || saving.current) return;
      setPrinting(print);
      // A number we cannot read must never be saved as 0 or empty.
      const bad = boxes.findIndex((b) => [b.weightKg, b.declaredValue].some((v) => Number.isNaN(typedNumber(v))));
      const stop = (text: string, field: string) => {
        setError(text);
        if (markField(field)) setWrong({ field, text });
      };
      if (bad >= 0) {
        const box = Number.isNaN(typedNumber(boxes[bad].weightKg)) ? "weightKg" : "declaredValue";
        return stop(`Box ${bad + 1}, weight or value: ${BAD_NUMBER}`, `boxes.${bad}.${box}`);
      }
      if (Number.isNaN(typedNumber(discount))) return stop(`Discount: ${BAD_NUMBER}`, "discount");
      if (tooMuch) return stop(TOO_MUCH, "discount");
      if (photoGoing()) return setError(PHOTO_WAIT);
      saving.current = true;
      setBusy(true);
      setError(null);
      setWrong(null);
      try {
        // Loyalty: the worker must see the right price before saving. If the sender's numbers are not loaded yet
        // and a discount is ready, stop here and show it.
        let info = loyNow;
        if (loyaltyOn && !info) {
          info = await lookupSender(sender.phone).catch(() => null);
          if (info?.ready) {
            setError(
              `This customer gets a ${info.percent}% loyalty discount. Please check the new price, then press Save again.`,
            );
            return;
          }
        }
        const r = await api<ApiData<typeof ShipmentsPost>>("/shipments", {
          once,
          body: {
            originBranchId: user.allBranches ? originId : undefined,
            destBranchId: destId,
            sender,
            receiver,
            boxes: boxes.map((b) => ({
              categoryId: b.categoryId,
              description: b.description,
              declaredValue: typedNumber(b.declaredValue) ?? 0,
              weightKg: typedNumber(b.weightKg) || null,
              photoUrl: b.photoUrl,
            })),
            payer,
            currency,
            discount: disc,
            // The total on the screen. If a price changed since the form was opened, the server stops the save.
            expectTotal: total,
            discountReason: disc ? discountReason : undefined,
            loyalty: {
              expectPercent: info?.ready ? info.percent : 0,
              remove: !!info?.ready && loyRemove,
              removeReason: info?.ready && loyRemove ? loyReason : undefined,
            },
            note,
            supplies: (packs ?? [])
              .filter((p) => p.itemId && Number(p.qty) > 0)
              .map((p) => ({ itemId: p.itemId, qty: Number(p.qty) })),
            payment: payer === "SENDER" ? { paymentTypeId, proofUrl } : undefined,
          },
        });
        setDone({ id: r.shipment.id, code: r.shipment.code, warnings: r.warnings, print });
        setLoy(null);
        toast.ok(`Saved. Code ${r.shipment.code}`);
      } catch (e) {
        setError(errorText(e));
        if (e instanceof ClientError && e.field) setWrong({ field: e.field, text: e.message });
        // The loyalty discount changed (another branch saved for this customer, or the owner changed it): load it again.
        if (errorStatus(e) === 409 && loyaltyOn) lookupSender(sender.phone).catch(() => {});
        // A price changed (the owner changed the price list while this form was open): load the prices again.
        if (errorStatus(e) === 409) {
          void loadPrices();
          void loadForm(); // a category may be priced another way now (per box or per kg)
        }
      } finally {
        saving.current = false;
        setBusy(false);
      }
    },
    [
      busy,
      user.allBranches,
      originId,
      destId,
      sender,
      receiver,
      boxes,
      payer,
      currency,
      disc,
      total,
      loadPrices,
      loadForm,
      discount,
      tooMuch,
      discountReason,
      note,
      packs,
      paymentTypeId,
      proofUrl,
      toast,
      loyNow,
      loyaltyOn,
      lookupSender,
      loyRemove,
      loyReason,
      once,
    ],
  );

  // Keyboard shortcuts: Ctrl+Enter = save, Alt+A = add box
  useEffect(() => {
    if (!on("shortcuts")) return;
    const h = (e: KeyboardEvent) => {
      if (done) {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          reset();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) void save();
      }
      if (e.altKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        addBox();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const guard = useLeaveGuard("The shipment is not saved.", !!done);

  if (!fd) return <Skeleton rows={8} />;
  if (!user.branchId && !user.allBranches)
    return <Alert kind="warn">You do not have a branch yet. Ask your manager to give you one.</Alert>;
  if (!fd.categories.length)
    return (
      <AddFirst
        text="There are no categories and prices yet. They are needed for a new shipment."
        link="Open Prices"
        href="/prices"
      />
    );
  if (!cities.length)
    return (
      <AddFirst
        text={
          fd.branches.length
            ? "There is only one city with a branch. Items go to another city, so add a branch there first."
            : "There is no branch yet. Add one branch to send from, and one in another city to pick up."
        }
        link="Open Branches"
        href="/places"
      />
    );

  if (done) {
    return (
      <div className="mx-auto max-w-lg py-6 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
        <h1 className="mt-3 text-xl font-semibold">Shipment saved</h1>
        <div className="mt-2 font-mono text-4xl font-bold tracking-wider text-brand">{done.code}</div>
        <p className="mt-1 text-sm text-slate-500">Give the receipt to the sender. Put one sticker on each box.</p>
        {done.warnings.length > 0 && (
          <Alert kind="warn" className="mt-4 text-left">
            {done.warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </Alert>
        )}
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {on("printing") && (
            <>
              <PrintAll id={done.id} auto={done.print} className="w-full sm:col-span-2" />
              <LinkButton
                file
                href={`/print/${done.id}?doc=receipt`}
                target="_blank"
                rel="noreferrer"
                size="lg"
                variant="secondary"
                className="w-full"
                icon={<Printer className="h-5 w-5" />}
              >
                Print receipt
              </LinkButton>
              <LinkButton
                file
                href={`/print/${done.id}?doc=stickers`}
                target="_blank"
                rel="noreferrer"
                size="lg"
                variant="secondary"
                className="w-full"
                icon={<Printer className="h-5 w-5" />}
              >
                Print stickers
              </LinkButton>
            </>
          )}
          <Button
            size="lg"
            variant="secondary"
            className="w-full sm:col-span-2"
            icon={<PackagePlus className="h-5 w-5" />}
            onClick={reset}
          >
            New shipment {on("shortcuts") && <span className="kbd ml-1 hidden lg:inline">Ctrl Enter</span>}
          </Button>
          <Link href={`/shipments?open=${done.id}`} className="text-sm text-brand hover:underline sm:col-span-2">
            Open this shipment
          </Link>
        </div>
      </div>
    );
  }

  // Phones show the bags in one line: "Small bag × 2, Tape × 1".
  const packText = (packs ?? [])
    .map((p) => `${supplies?.find((x) => x.id === p.itemId)?.name ?? ""} × ${p.qty || 0}`)
    .join(", ");

  const Section = ({
    icon,
    title,
    children,
    right,
  }: {
    icon: React.ReactNode;
    title: string;
    children: React.ReactNode;
    right?: React.ReactNode;
  }) => (
    <section className="card p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="text-brand">{icon}</span>
        {title}
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );

  return (
    <div {...guard.watch} onChange={() => wrong && setWrong(null)}>
      {guard.dialog}
      <PageHeader
        title="New shipment"
        subOnPhone
        sub={origin ? `From ${origin.name}, ${origin.city.name}` : undefined}
        actions={
          on("shortcuts") && (
            <span className="hidden text-xs text-slate-500 lg:inline">
              <span className="kbd">Alt A</span> add box · <span className="kbd">Ctrl Enter</span> save
            </span>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {Section({
            icon: <MapPin className="h-4 w-4" />,
            title: "Where to",
            children: (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {user.allBranches && (
                  <Field label="Sending branch" className={cityButtons ? "sm:col-span-2" : ""}>
                    <Select
                      value={originId}
                      onChange={(e) => {
                        setOriginId(e.target.value);
                        setCityId("");
                        setLoy(null);
                      }}
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}, {b.city.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                {cityButtons ? (
                  <div className="col-span-full">
                    <CityButtons cities={cities} value={cityId} onPick={setCityId} />
                  </div>
                ) : (
                  <Field label="Pickup city">
                    <Select value={cityId} onChange={(e) => setCityId(e.target.value)}>
                      <option value="">— Pick city —</option>
                      {cities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label="Pickup branch" className={user.allBranches && !cityButtons ? "" : "sm:col-span-2"}>
                  <Select value={destId} onChange={(e) => setDestId(e.target.value)} disabled={!cityId}>
                    <option value="">— Pick branch —</option>
                    {destBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.address ? ` — ${b.address}` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ),
          })}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Section({
              icon: <User className="h-4 w-4" />,
              title: "Sender",
              children: (
                <div className="space-y-3">
                  <Field
                    label="Phone"
                    error={wrongAt("sender.phone")}
                    hint={
                      origin
                        ? `${origin.city.country.phoneCode} · ${origin.city.country.phoneLength} numbers`
                        : undefined
                    }
                  >
                    <Input
                      ref={senderPhoneRef}
                      data-field="sender.phone"
                      type="tel"
                      inputMode="tel"
                      autoFocus
                      value={sender.phone}
                      onChange={(e) => {
                        setSender({ phone: e.target.value, name: nameFor("sender", sender.name) });
                        setLoyRemove(false);
                      }}
                      onBlur={() => void lookupSender(sender.phone).catch(() => {})}
                      placeholder="0911 223 344"
                    />
                  </Field>
                  <Field label="Full name" error={wrongAt("sender.name")}>
                    <Input
                      data-field="sender.name"
                      value={sender.name}
                      onChange={(e) => setSender({ ...sender, name: e.target.value })}
                    />
                  </Field>
                  {!loyaltyOn && can("settings.manage") && sender.phone.replace(/\D/g, "").length >= 7 && (
                    <p className="text-xs text-slate-500">
                      Loyalty rewards are off. To use them, turn them on in Settings, Loyalty.
                    </p>
                  )}
                  {loyNow && (
                    <LoyaltyBox
                      info={loyNow}
                      canRemove={fd.loyalty.canRemove}
                      remove={loyRemove}
                      setRemove={setLoyRemove}
                      reason={loyReason}
                      setReason={setLoyReason}
                    />
                  )}
                </div>
              ),
            })}
            {Section({
              icon: <User className="h-4 w-4" />,
              title: "Receiver",
              children: (
                <div className="space-y-3">
                  {/* Only for the phone in the box now, and only until the receiver is typed. */}
                  {lastReceivers?.phone === sender.phone && lastReceivers.list.length > 0 && !receiver.phone && (
                    <div data-testid="last-receivers">
                      <div className="mb-1 text-xs text-slate-500">Sent to before. Press to fill in:</div>
                      <div className="flex flex-wrap gap-1.5">
                        {lastReceivers.list.map((x) => (
                          <button
                            key={`${x.phone}|${x.destBranchId}`}
                            type="button"
                            onClick={() => fillReceiver(x)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-left text-xs hover:border-brand dark:border-slate-600 dark:bg-slate-900"
                          >
                            <span className="block font-semibold">{x.name}</span>
                            <span className="block text-slate-500 dark:text-slate-400">
                              {x.phone} · {x.branchName}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <Field
                    label="Phone"
                    error={wrongAt("receiver.phone")}
                    hint={
                      dest ? `${dest.city.country.phoneCode} · ${dest.city.country.phoneLength} numbers` : undefined
                    }
                  >
                    <Input
                      type="tel"
                      inputMode="tel"
                      data-field="receiver.phone"
                      value={receiver.phone}
                      onChange={(e) => setReceiver({ phone: e.target.value, name: nameFor("receiver", receiver.name) })}
                      onBlur={() =>
                        lookup(receiver.phone, destId || undefined, (n) =>
                          setReceiver((s) => {
                            if (s.phone !== receiver.phone || s.name) return s;
                            filled.current.receiver = n;
                            return { ...s, name: n };
                          }),
                        )
                      }
                    />
                  </Field>
                  <Field label="Full name" error={wrongAt("receiver.name")}>
                    <Input
                      data-field="receiver.name"
                      value={receiver.name}
                      onChange={(e) => setReceiver({ ...receiver, name: e.target.value })}
                    />
                  </Field>
                </div>
              ),
            })}
          </div>

          {Section({
            icon: <Package className="h-4 w-4" />,
            title: `Boxes (${boxes.length})`,
            right: (
              <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addBox}>
                Add box
              </Button>
            ),
            children: (
              <div className="space-y-3">
                {boxes.map((b, i) => (
                  <BoxRow
                    key={b.key}
                    n={i + 1}
                    box={b}
                    wrong={wrong?.field.startsWith(`boxes.${i}.`) ? wrong.text : null}
                    categories={fd.categories}
                    line={lines[i]}
                    currency={currency}
                    photos={fd.photos}
                    onChange={(nb) => setBoxes((all) => all.map((x) => (x.key === b.key ? { ...x, ...nb } : x)))}
                    onRemove={
                      boxes.length > 1 ? () => setBoxes((all) => all.filter((x) => x.key !== b.key)) : undefined
                    }
                  />
                ))}
              </div>
            ),
          })}

          {supplies &&
            supplies.length > 0 &&
            Section({
              icon: <ShoppingBag className="h-4 w-4" />,
              title: "Bags and supplies used",
              right: (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setPacksOpen(true);
                    setPacks((p) => [...(p ?? []), { key: keyRef.current++, itemId: supplies[0].id, qty: "1" }]);
                  }}
                >
                  Add
                </Button>
              ),
              children: (
                <Later label="Change" open={packsOpen} before={packText}>
                  <div className="space-y-2">
                    {(packs ?? []).length === 0 && (
                      <p className="text-sm text-slate-500">No bags or supplies used. Press Add if you used some.</p>
                    )}
                    {(packs ?? []).map((p) => (
                      <div
                        key={p.key}
                        className="grid grid-cols-[minmax(0,1fr)_90px_auto] items-end gap-2 max-[400px]:grid-cols-[minmax(0,1fr)_auto] max-[400px]:[&>:first-child]:col-span-2"
                      >
                        <Field label="What">
                          <Select
                            value={p.itemId}
                            onChange={(e) =>
                              setPacks((all) =>
                                all!.map((x) => (x.key === p.key ? { ...x, itemId: e.target.value } : x)),
                              )
                            }
                          >
                            {supplies.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="How many">
                          <Input
                            inputMode="numeric"
                            value={p.qty}
                            onChange={(e) =>
                              setPacks((all) =>
                                all!.map((x) =>
                                  x.key === p.key ? { ...x, qty: e.target.value.replace(/\D/g, "") } : x,
                                ),
                              )
                            }
                          />
                        </Field>
                        <Button
                          variant="ghost"
                          aria-label="Remove"
                          icon={<Trash2 className="h-4 w-4" />}
                          onClick={() => setPacks((all) => all!.filter((x) => x.key !== p.key))}
                        />
                      </div>
                    ))}
                    {(packs ?? []).length > 0 && (
                      <p className="text-xs text-slate-500">
                        These come off your branch count when you save. Next time they are filled in for you.
                      </p>
                    )}
                  </div>
                </Later>
              ),
            })}

          {Section({
            icon: <Wallet className="h-4 w-4" />,
            title: "Payment",
            children: (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {(["SENDER", "RECEIVER"] as const).map((p) => (
                    <button
                      key={p}
                      disabled={p === "SENDER" && !takesMoney}
                      onClick={() => setPayer(p)}
                      aria-pressed={payer === p}
                      className={clsx(
                        "rounded-lg border-2 p-3 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50",
                        payer === p
                          ? "border-brand bg-brand-50 dark:bg-slate-800"
                          : "border-slate-200 dark:border-slate-700",
                      )}
                    >
                      <div className="font-semibold">
                        {p === "SENDER" ? "Sender pays now" : "Receiver pays at pickup"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {p === "SENDER"
                          ? takesMoney
                            ? "Take the money now."
                            : "You cannot take money."
                          : "Money is taken at the pickup branch."}
                      </div>
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Money type">
                    <Select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      disabled={currencies.length < 2}
                    >
                      {currencies.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                  </Field>
                  {payer === "SENDER" && (
                    <Field label="How does the sender pay?">
                      <Select
                        value={paymentTypeId}
                        onChange={(e) => {
                          setPaymentTypeId(e.target.value);
                          setProofUrl(null);
                        }}
                      >
                        {payTypes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
                {payer === "SENDER" && payType?.needsPhoto && (
                  <PhotoPick
                    label="Photo of payment proof (needed)"
                    value={proofUrl}
                    onChange={setProofUrl}
                    folder="proof"
                  />
                )}
                {fd.discounts && (
                  <Later label="Add a discount" open={!!discount || !!wrongAt("discount")}>
                    <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
                      <Field label="Discount" error={wrongAt("discount") ?? (tooMuch ? TOO_MUCH : null)}>
                        <Input
                          data-field="discount"
                          inputMode="decimal"
                          value={discount}
                          onChange={(e) => setDiscount(e.target.value)}
                          placeholder="0"
                        />
                      </Field>
                      <Field label="Reason for discount" error={wrongAt("discountReason")}>
                        <Input
                          data-field="discountReason"
                          value={discountReason}
                          onChange={(e) => setDiscountReason(e.target.value)}
                          disabled={!typedNumber(discount)}
                          placeholder="Why?"
                        />
                      </Field>
                    </div>
                  </Later>
                )}
                <Later label="Add a note" open={!!note}>
                  <Field label="Note (optional)">
                    <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                </Later>
              </div>
            ),
          })}
        </div>

        {/* Live summary */}
        <aside className="lg:sticky lg:top-[calc(var(--head,3.5rem)+1.5rem)] lg:self-start">
          <div className="card p-4">
            <div className="text-sm font-semibold">Price</div>
            <div className="mt-3 space-y-1.5 text-sm">
              {boxes.map((b, i) => (
                <div key={b.key} className="flex justify-between gap-2">
                  <span className="truncate text-slate-500">
                    Box {i + 1} · {lines[i].cat?.name ?? "—"}
                  </span>
                  <span className={clsx(lines[i].price == null && "text-slate-400")}>
                    {lines[i].price == null ? "—" : formatMoney(lines[i].price, currency)}
                  </span>
                </div>
              ))}
              {loyOff > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Loyalty ({loyNow!.percent}% off)</span>
                  <span>− {formatMoney(loyOff, currency)}</span>
                </div>
              )}
              {disc > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount</span>
                  <span>− {formatMoney(disc, currency)}</span>
                </div>
              )}
            </div>
            {warnings.length > 0 && (
              <Alert kind="warn" className="mt-3">
                {warnings.map((w) => (
                  <div key={w}>{w}</div>
                ))}
                <div className="mt-1 text-xs">You can still save.</div>
              </Alert>
            )}
            {/* Phones and tablets: this part stays at the bottom of the screen, so the price and Save are always there. */}
            <div
              data-own-bar
              className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:m-0 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:items-center max-lg:gap-x-3 max-lg:bg-white max-lg:px-3 max-lg:py-2.5 max-lg:shadow-[0_-4px_14px_rgb(0_0_0/0.08)] max-lg:sm:px-5 max-lg:dark:bg-slate-900"
            >
              <div>
                <div className="flex items-end justify-between max-lg:justify-start max-lg:gap-2">
                  <span className="text-sm text-slate-500">Total</span>
                  <span className="text-2xl font-bold tracking-tight max-lg:text-xl">
                    {formatMoney(total, currency)}
                  </span>
                </div>
                <div className="mt-1 text-right text-xs text-slate-500 max-lg:mt-0 max-lg:text-left">
                  {payer === "SENDER" ? "Sender pays now" : "Receiver pays at pickup"}
                </div>
              </div>
              {error && (
                <Alert
                  kind="danger"
                  className="mt-3 max-lg:order-first max-lg:col-span-full max-lg:mb-2 max-lg:mt-0 max-lg:max-h-28 max-lg:overflow-y-auto"
                >
                  {error}
                </Alert>
              )}
              <Button
                size="lg"
                className="mt-4 w-full max-lg:mt-0 max-lg:w-auto"
                loading={(busy && !printing) || photoGoes}
                onClick={() => void save()}
                disabled={!destId || busy}
              >
                Save shipment
              </Button>
              {/* Not on phones and tablets: there the print page is a new tab, and the browser stops it after the wait. */}
              {on("printing") && (
                <Button
                  size="lg"
                  variant="secondary"
                  className="mt-2 w-full max-lg:hidden pointer-coarse:hidden"
                  icon={<Printer className="h-5 w-5" />}
                  loading={busy && printing}
                  onClick={() => void save(true)}
                  disabled={!destId || busy || photoGoes}
                >
                  Save and print
                </Button>
              )}
              {!destId && (
                <p className="mt-2 text-center text-xs text-slate-500 max-lg:col-span-full max-lg:mt-1 max-lg:text-left">
                  Pick the pickup branch first.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * Phones: a part that is not needed each time is closed behind a button, so the form is shorter.
 * Bigger screens always show it. open = something is in it, so it opens by itself (and then it stays open).
 */
function Later({
  label,
  open,
  before,
  children,
}: {
  label: string;
  open: boolean;
  /** What is in it now, in one line. Empty = nothing to change yet: no button. */
  before?: string;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  if (open && !pressed) setPressed(true);
  const shown = open || pressed;
  const summary = before !== undefined;
  return (
    <>
      {!shown && summary && (
        <div className="flex items-center justify-between gap-2 text-sm sm:hidden">
          <span className="min-w-0 text-slate-500">{before || "None. Press Add if you used some."}</span>
          {before && (
            <Button size="sm" variant="ghost" onClick={() => setPressed(true)}>
              {label}
            </Button>
          )}
        </div>
      )}
      {!shown && !summary && (
        <Button
          variant="ghost"
          className="-ml-3 flex! text-brand! sm:hidden!"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setPressed(true)}
        >
          {label}
        </Button>
      )}
      <div className={clsx(!shown && "max-sm:hidden")}>{children}</div>
    </>
  );
}

/** One tap picks the city. Real radio buttons are under the look, so the arrow keys and screen readers work too. */
function CityButtons({
  cities,
  value,
  onPick,
}: {
  cities: { id: string; name: string; code: string }[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="label">Pickup city</legend>
      <div className="flex flex-wrap gap-2">
        {cities.map((c) => (
          <label
            key={c.id}
            className={clsx(
              "relative flex min-h-10 cursor-pointer items-center rounded-lg border px-3 py-1.5 text-sm font-medium transition has-focus-visible:ring-2 has-focus-visible:ring-brand/40",
              value === c.id
                ? "border-brand bg-brand text-white"
                : "border-slate-300 bg-white hover:border-brand dark:border-slate-700 dark:bg-slate-800/70",
            )}
          >
            <input
              type="radio"
              name="pickup-city"
              value={c.id}
              checked={value === c.id}
              onChange={() => onPick(c.id)}
              aria-label={`${c.name} (${c.code})`}
              className="absolute inset-0 cursor-pointer appearance-none opacity-0"
            />
            {c.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// The loyalty message under the sender: how many shipments, and the discount when it is ready.
function LoyaltyBox({
  info,
  canRemove,
  remove,
  setRemove,
  reason,
  setReason,
}: {
  info: LoyaltyInfo;
  canRemove: boolean;
  remove: boolean;
  setRemove: (v: boolean) => void;
  reason: string;
  setReason: (v: string) => void;
}) {
  const sent = `This customer has sent ${info.count} shipment${info.count === 1 ? "" : "s"}. This is number ${info.no}.`;
  if (info.ready) {
    return (
      <div
        className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/40"
        role="status"
      >
        <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
          <Gift className="h-4 w-4" aria-hidden /> Loyalty discount: {info.percent}% off
        </div>
        <p className="mt-1 text-emerald-900 dark:text-emerald-200">
          {sent}{" "}
          {remove ? "The discount is removed. The next shipment gets it." : `This customer gets ${info.percent}% off.`}
        </p>
        {canRemove && (
          <div className="mt-2">
            <Checkbox label="Remove the loyalty discount (set it to 0)" checked={remove} onChange={setRemove} />
          </div>
        )}
        {remove && (
          <Field label="Why do you remove it?" className="mt-2">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Short reason"
              maxLength={200}
            />
          </Field>
        )}
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60" role="status">
      <LoyaltyBadge count={info.count} color={info.level?.color} level={info.level?.name} className="mt-0.5" />
      <div>
        <p>{sent}</p>
        {info.moreAfterThis != null && (
          <p className="text-slate-600 dark:text-slate-300">
            After this one, {info.moreAfterThis} more shipment{info.moreAfterThis === 1 ? "" : "s"} to get{" "}
            {info.morePercent}% off.
          </p>
        )}
      </div>
    </div>
  );
}

function BoxRow({
  n,
  box,
  wrong,
  categories,
  line,
  currency,
  photos,
  onChange,
  onRemove,
}: {
  n: number;
  box: Box;
  /** What the server said about this box. */
  wrong: string | null;
  categories: Category[];
  line: { price: number | null; problem: string | null; cat: Category | undefined };
  currency: string;
  photos: boolean;
  /** Only what changed. A photo is ready later, and must not bring back the old text of the other boxes. */
  onChange: (b: Partial<Box>) => void;
  onRemove?: () => void;
}) {
  return (
    <div role="group" aria-label={`Box ${n}`} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
        BOX {n}
        <span className="ml-auto text-sm font-semibold text-slate-900 dark:text-slate-100">
          {line.price != null ? formatMoney(line.price, currency) : ""}
        </span>
        {onRemove && (
          <button
            onClick={onRemove}
            className="-my-1 rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
            aria-label="Remove box"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)]">
        <Select
          data-field={`boxes.${n - 1}.categoryId`}
          aria-label={`Box ${n}: category`}
          value={box.categoryId}
          onChange={(e) => onChange({ categoryId: e.target.value })}
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.mode === "KG" ? " (per kg)" : ""}
            </option>
          ))}
        </Select>
        <Input
          data-field={`boxes.${n - 1}.description`}
          aria-label={`Box ${n}: what is inside`}
          value={box.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="What is inside? e.g. clothes, shoes"
        />
      </div>
      <div className="mt-2 grid grid-cols-2 items-end gap-2 max-[400px]:grid-cols-1 sm:grid-cols-[1fr_1fr_auto] lg:max-xl:grid-cols-2">
        <Field label="Weight in kg">
          <Input
            inputMode="decimal"
            data-field={`boxes.${n - 1}.weightKg`}
            value={box.weightKg}
            onChange={(e) => onChange({ weightKg: e.target.value })}
            placeholder={line.cat?.mode === "KG" ? "Needed" : "Only if it is big"}
          />
        </Field>
        <Field label="Value (what it is worth)">
          <Input
            inputMode="decimal"
            data-field={`boxes.${n - 1}.declaredValue`}
            value={box.declaredValue}
            onChange={(e) => onChange({ declaredValue: e.target.value })}
          />
        </Field>
        {photos && <PhotoPick small value={box.photoUrl} onChange={(v) => onChange({ photoUrl: v })} folder="items" />}
      </div>
      {wrong && <p className="mt-2 text-xs text-red-600">{wrong}</p>}
      {!wrong && line.problem && (
        <div className="mt-2 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          {line.problem}
        </div>
      )}
    </div>
  );
}

export function PhotoPick({
  label,
  value,
  onChange,
  folder,
  small,
}: {
  label?: string;
  value: string | null;
  onChange: (v: string | null) => void;
  folder: "proof" | "items";
  small?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const what = small ? "photo of the box" : "photo";
  return (
    // Not a <label> around everything: a press on "Remove" would open the camera too.
    <div
      role="group"
      aria-label={label}
      className={clsx(small && "min-[401px]:max-sm:col-span-2 lg:max-xl:col-span-2")}
    >
      {label && <span className="label">{label}</span>}
      <div className="flex items-center gap-1">
        <label
          className={clsx(
            "relative inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 text-sm hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
            small ? "h-10 px-3" : "h-20",
          )}
        >
          {value ? (
            <img src={value} alt="" className={clsx("rounded object-cover", small ? "h-7 w-7" : "h-16 w-16")} />
          ) : (
            <Camera className="h-4 w-4 text-slate-400" />
          )}
          <span className="text-slate-600 dark:text-slate-300">
            {busy ? "Uploading..." : value ? "Change photo" : small ? "Photo" : "Take photo"}
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              // Empty it, so the same photo can be picked again after a problem.
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              try {
                onChange(await upload(f, folder));
              } catch (err) {
                toast.error(errorText(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && !busy && (
          <button
            type="button"
            data-change
            onClick={() => onChange(null)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
            aria-label={`Remove the ${what}`}
            title={`Remove the ${what}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
