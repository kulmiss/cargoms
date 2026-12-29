"use client";
// New shipment: what is typed, the live price, and saving. The parts of the form only show it.
import { useFormKey } from "@/lib/use-form-key";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { ClientError, api, fetcher, markField, errorStatus, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { BAD_NUMBER, typedNumber, boxPrice, round2 } from "@/lib/money";
import { forbiddenHits } from "@/lib/rules";
import { useToast } from "@/components/ui";
import { loyaltyDiscount } from "@/lib/loyalty";
import { addVat } from "@/lib/tax";
import type { LoyaltyInfo } from "@/modules/loyalty/service";
import type { ApiData } from "@/lib/api-types";
import type { GET as PricesRoutePricesGet } from "@/app/api/v1/prices/route-prices/route";
import type { GET as ShipmentsFormDataGet } from "@/app/api/v1/shipments/form-data/route";
import type { GET as CustomersLookupGet } from "@/app/api/v1/customers/lookup/route";
import type { POST as ShipmentsPost } from "@/app/api/v1/shipments/route";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useLeaveGuard } from "@/components/leave-guard";
import type { LastReceiver, Box } from "@/modules/shipments/new/shared";
import { MAX_CITY_BUTTONS, TOO_MUCH, emptyBox } from "@/modules/shipments/new/shared";

/** All the numbers and actions of the form. */
export function useNewShipment() {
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
      // Also when the category of a box was just turned off: the list then shows the first one, so the box must have it.
      setBoxes((bx) =>
        bx.map((b) =>
          fd.categories.some((c) => c.id === b.categoryId) ? b : { ...b, categoryId: fd.categories[0].id },
        ),
      );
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
            tagIds: b.tagIds.filter((id) => fd.tags.some((t) => t.id === id)),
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
  const net = round2(subtotal - loyOff - disc);
  const vatPercent = (origin && fd?.vat[origin.city.country.id]) || 0;
  const { vat, total } = addVat(net, vatPercent);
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
  const savedAt = useRef(0);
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
              tagIds: b.tagIds,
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
        savedAt.current = Date.now();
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
        // The category was just turned off: load the list again, so nobody picks it a second time.
        if (e instanceof ClientError && e.field?.endsWith(".categoryId")) void loadForm();
        // The super admin just turned this item tag off: load the list again.
        if (e instanceof ClientError && e.field?.endsWith(".tagIds")) {
          const now = await loadForm();
          if (now)
            setBoxes((all) =>
              all.map((b) => ({ ...b, tagIds: b.tagIds.filter((id) => now.tags.some((t) => t.id === id)) })),
            );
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
          // The key is still down, or it was pressed again because the internet was slow. Before, the new code went
          // away before anybody saw it, and nothing was printed.
          if (!e.repeat && Date.now() - savedAt.current > 700) reset();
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

  return {
    user,
    on,
    can,
    takesMoney,
    fd,
    originId,
    setOriginId,
    cityId,
    setCityId,
    destId,
    setDestId,
    sender,
    setSender,
    receiver,
    setReceiver,
    boxes,
    setBoxes,
    payer,
    setPayer,
    currency,
    setCurrency,
    paymentTypeId,
    setPaymentTypeId,
    proofUrl,
    setProofUrl,
    discount,
    setDiscount,
    discountReason,
    setDiscountReason,
    note,
    setNote,
    setLoy,
    loyRemove,
    setLoyRemove,
    loyReason,
    setLoyReason,
    packs,
    setPacks,
    packsOpen,
    setPacksOpen,
    busy,
    error,
    wrong,
    setWrong,
    wrongAt,
    done,
    printing,
    filled,
    nameFor,
    photoGoes,
    lastReceivers,
    keyRef,
    senderPhoneRef,
    branches,
    supplies,
    origin,
    cities,
    cityButtons,
    destBranches,
    dest,
    currencies,
    payTypes,
    payType,
    lines,
    loyNow,
    loyOff,
    disc,
    tooMuch,
    net,
    vat,
    vatPercent,
    total,
    warnings,
    lookup,
    loyaltyOn,
    lookupSender,
    fillReceiver,
    addBox,
    reset,
    save,
    guard,
  };
}

export type NewShipment = ReturnType<typeof useNewShipment>;
/** The same, when the branches and prices are loaded. */
export type ReadyForm = NewShipment & { fd: NonNullable<NewShipment["fd"]> };
