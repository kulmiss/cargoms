// Demo shipments, flight batches, payments, money checks, messages and alerts.
// All names and phones here are made up.
import type { PrismaClient } from "@prisma/client";
import { companyName } from "../src/lib/company";
import type { Line as MoneyLine } from "../src/modules/money-check/service";

const FIRST = [
  "Abebe",
  "Almaz",
  "Bekele",
  "Chaltu",
  "Dawit",
  "Eden",
  "Fikru",
  "Genet",
  "Hirut",
  "Israel",
  "Kebede",
  "Lemlem",
  "Mekdes",
  "Nahom",
  "Rahel",
  "Selam",
  "Tsion",
  "Yared",
  "Zewdu",
  "Hamza",
  "Hodan",
  "Faisal",
  "Asha",
  "Mohamed",
  "Halima",
  "Kamau",
  "Wanjiku",
  "Otieno",
  "Amina",
  "Yusuf",
  "Liya",
  "Robel",
  "Saba",
  "Tewodros",
  "Meseret",
  "Biruk",
];
const LAST = [
  "Tadesse",
  "Haile",
  "Girma",
  "Alemu",
  "Bekele",
  "Tesfaye",
  "Mekonnen",
  "Wolde",
  "Abdi",
  "Hassan",
  "Farah",
  "Ali",
  "Omondi",
  "Mwangi",
  "Desta",
  "Assefa",
  "Negash",
  "Kassa",
];
const ITEMS = [
  "Clothes",
  "Shoes",
  "Documents",
  "Coffee beans",
  "Spices (berbere)",
  "Phone",
  "Laptop",
  "Books",
  "Medicine (prescription)",
  "Gift box",
  "Traditional dress",
  "Kitchen items",
  "Car parts",
  "Cosmetics",
  "Children toys",
  "Passport",
  "Watch",
  "Honey",
  "Electronics",
  "Bag",
];

/** The item tags (made by the database setup) of each demo thing. */
const TAG_OF: Record<string, string[]> = {
  Clothes: ["Clothes"],
  "Traditional dress": ["Clothes"],
  Shoes: ["Shoes"],
  Documents: ["Documents"],
  Passport: ["Documents"],
  Phone: ["Phones and electronics"],
  Laptop: ["Phones and electronics"],
  Electronics: ["Phones and electronics"],
  "Coffee beans": ["Food"],
  "Spices (berbere)": ["Food"],
  Honey: ["Food"],
  "Medicine (prescription)": ["Medicine"],
  "Kitchen items": ["House things"],
  "Car parts": ["Spare parts"],
  Cosmetics: ["Cosmetics"],
  "Gift box": ["Clothes", "Cosmetics"],
  Bag: ["Clothes", "Shoes"],
};

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => Math.floor(rnd() * (b - a + 1)) + a;

const CATEGORIES = [
  { name: "Small box", mode: "ITEM" as const, base: 350 },
  { name: "Medium box", mode: "ITEM" as const, base: 650 },
  { name: "Large or heavy (per kg)", mode: "KG" as const, base: 120 },
  { name: "Documents", mode: "FIXED" as const, base: 250 },
  { name: "Passport", mode: "FIXED" as const, base: 400 },
  { name: "Laptop", mode: "FIXED" as const, base: 900 },
  { name: "Phone", mode: "FIXED" as const, base: 500 },
];
// How many of each money type equals 1 ETB of price (only to make demo prices look normal).
const RATE: Record<string, number> = { ETB: 1, USD: 1 / 120, SOS: (1 / 120) * 570, KES: 1.1 };

export async function seedDemoData(
  db: PrismaClient,
  ctx: { branches: Record<string, string>; cities: Record<string, string> },
) {
  // The company name from Settings > Branding (or the fallback), so demo texts never say a fixed name.
  const brandRow = await db.setting.findUnique({ where: { key: "branding" } });
  const company = companyName((brandRow?.value as { name?: string } | null)?.name);
  if ((await db.shipment.count()) > 0) {
    console.log("Demo shipments already exist. Skipping.");
    return;
  }
  const tags = await db.itemTag.findMany();
  // Categories and prices for every route
  const cats = [];
  for (const [i, c] of CATEGORIES.entries())
    cats.push({
      ...c,
      row: await db.category.upsert({
        where: { name: c.name },
        create: { name: c.name, mode: c.mode, sort: i },
        update: {},
      }),
    });
  const cities = await db.city.findMany({ include: { country: true } });
  const priceRows = [];
  for (const f of cities)
    for (const t of cities) {
      if (f.id === t.id) continue;
      const far = f.countryId !== t.countryId ? 2.2 : 1 + rnd() * 0.4;
      for (const cur of new Set([...f.country.currencies, ...t.country.currencies])) {
        for (const c of cats) {
          const v = c.base * far * RATE[cur];
          priceRows.push({
            fromCityId: f.id,
            toCityId: t.id,
            categoryId: c.row.id,
            currency: cur,
            amount: cur === "USD" ? Math.round(v * 2) / 2 : Math.round(v / 5) * 5,
          });
        }
      }
    }
  await db.routePrice.createMany({ data: priceRows, skipDuplicates: true });

  const branches = await db.branch.findMany({ include: { city: { include: { country: true } }, users: true } });
  const payTypes = await db.paymentType.findMany();
  const cash = payTypes.find((p) => p.kind === "CASH")!;
  const owner = await db.user.findFirst({ where: { role: { key: "owner" } } });

  // Customers
  const customers: { id: string; phone: string; name: string; country: string }[] = [];
  for (let i = 0; i < 160; i++) {
    const country = pick(["ET", "ET", "ET", "ET", "SO", "KE"]);
    const phone =
      country === "ET"
        ? `+2519${int(10000000, 99999999)}`
        : country === "SO"
          ? `+25261${int(1000000, 9999999)}`
          : `+2547${int(10000000, 99999999)}`;
    const c = await db.customer.upsert({
      where: { phone },
      create: { phone, name: `${pick(FIRST)} ${pick(LAST)}` },
      update: {},
    });
    customers.push({ id: c.id, phone: c.phone, name: c.name, country });
  }

  const now = Date.now();
  const DAY = 864e5;
  let made = 0;
  const batchKey = new Map<string, string>();
  let batchNo = 1;
  for (let d = 40; d >= 0; d--) {
    for (const o of branches) {
      const workers = o.users.filter((u) => u.active);
      if (!workers.length) continue;
      const n = o.city.code === "ADD" ? int(2, 7) : int(0, 4);
      for (let k = 0; k < n; k++) {
        const dest = pick(branches.filter((b) => b.cityId !== o.cityId));
        const w = pick(workers);
        // Work hours in East Africa (UTC+3): 08:00 to 18:59 local time
        const localDay = new Date(now + 3 * 36e5 - d * DAY);
        let created = new Date(
          Date.UTC(
            localDay.getUTCFullYear(),
            localDay.getUTCMonth(),
            localDay.getUTCDate(),
            int(8, 18) - 3,
            int(0, 59),
          ),
        );
        if (created.getTime() > now) created = new Date(now - int(1, 90) * 6e4);
        const payer = rnd() < 0.8 ? "SENDER" : "RECEIVER";
        const currency = payer === "SENDER" ? o.city.country.currencies[0] : dest.city.country.currencies[0];
        const boxN = rnd() < 0.7 ? 1 : int(2, 3);
        const boxes = [];
        let subtotal = 0;
        for (let b = 1; b <= boxN; b++) {
          const c = pick(cats);
          const price = (await db.routePrice.findFirst({
            where: { fromCityId: o.cityId, toCityId: dest.cityId, categoryId: c.row.id, currency },
          }))!;
          const weight = c.mode === "KG" ? int(8, 45) : rnd() < 0.2 ? int(2, 15) : null;
          const p = c.mode === "KG" ? Number(price.amount) * weight! : Number(price.amount);
          subtotal += p;
          const inside = c.name === "Passport" ? "Passport" : c.name === "Laptop" ? "Laptop" : pick(ITEMS);
          const mine = tags.filter((t) => (TAG_OF[inside] ?? ["Other"]).includes(t.name));
          boxes.push({
            number: b,
            categoryId: c.row.id,
            tagIds: mine.map((t) => t.id),
            tagNames: mine.map((t) => t.name),
            description: inside === mine[0]?.name ? "" : inside,
            declaredValue: int(5, 200) * 100,
            weightKg: weight,
            price: p,
          });
        }
        const discount = rnd() < 0.05 ? Math.round(subtotal * 0.1) : 0;
        const total = subtotal - discount;
        // Status by age
        let status: string;
        const r = rnd();
        if (d >= 6) status = r < 0.86 ? "PICKED_UP" : r < 0.96 ? "READY" : "CANCELLED";
        else if (d >= 3) status = r < 0.5 ? "PICKED_UP" : r < 0.85 ? "READY" : "ARRIVED";
        else if (d >= 1) status = r < 0.2 ? "READY" : r < 0.8 ? "AT_AIRPORT" : "IN_BATCH";
        else status = r < 0.7 ? "SAVED" : "IN_BATCH";
        const sender = pick(customers.filter((c) => c.country === o.city.country.code));
        const receiver = pick(customers.filter((c) => c.country === dest.city.country.code && c.id !== sender?.id));
        if (!sender || !receiver) continue;
        const code = `${o.city.code}-${int(10000, 99999)}`;
        if (await db.shipment.findUnique({ where: { code } })) continue;

        // Times for each step
        const tOut = new Date(created.getTime() + int(4, 20) * 36e5);
        const tFly = new Date(tOut.getTime() + int(2, 5) * 36e5);
        const tArr = new Date(tFly.getTime() + int(1, 3) * 36e5);
        const tIn = new Date(tArr.getTime() + int(1, 6) * 36e5);
        const tPick = new Date(tIn.getTime() + int(2, 72) * 36e5);
        // Never put a step in the future.
        const past = new Date(now - 10 * 60_000);
        if (status === "PICKED_UP" && tPick > past) status = "READY";
        if (status === "READY" && tIn > past) status = "ARRIVED";
        if (status === "ARRIVED" && tArr > past) status = "AT_AIRPORT";
        if (status === "AT_AIRPORT" && tOut > past) status = "IN_BATCH";
        const after = (s: string[]) => s.includes(status);
        const moved = after(["AT_AIRPORT", "ARRIVED", "READY", "PICKED_UP"]);
        let batchId: string | null = null;
        if (moved || status === "IN_BATCH") {
          const key = `${o.id}|${dest.cityId}|${d}|${status === "IN_BATCH" ? "open" : "x"}`;
          batchId = batchKey.get(key) ?? null;
          if (!batchId) {
            const bStatus =
              status === "IN_BATCH"
                ? "AT_BRANCH"
                : status === "AT_AIRPORT"
                  ? "AT_AIRPORT"
                  : status === "ARRIVED"
                    ? "ARRIVED"
                    : "DONE";
            const bt = await db.batch.create({
              data: {
                code: `B-${o.city.code}-${String(batchNo++).padStart(4, "0")}`,
                branchId: o.id,
                toCityId: dest.cityId,
                flightNumber: `ET ${int(100, 999)}`,
                awbNumber: `071-${int(10000000, 99999999)}`,
                airlineCost: moved ? int(8, 40) * 100 * RATE[o.city.country.currencies[0]] : null,
                costCurrency: o.city.country.currencies[0],
                status: bStatus as never,
                createdById: o.users.find((u) => u.roleId)?.id ?? w.id,
                createdAt: created,
                atAirportAt: moved ? tOut : null,
                flyingAt: null,
                arrivedAt: after(["ARRIVED", "READY", "PICKED_UP"]) ? tArr : null,
                doneAt: after(["READY", "PICKED_UP"]) ? tIn : null,
              },
            });
            batchId = bt.id;
            batchKey.set(key, batchId);
          }
        }
        const notPicked = status === "READY" && d >= 15;
        const s = await db.shipment.create({
          data: {
            code,
            status: status as never,
            originBranchId: o.id,
            destBranchId: dest.id,
            fromCityId: o.cityId,
            toCityId: dest.cityId,
            senderId: sender.id,
            receiverId: receiver.id,
            senderName: sender.name,
            receiverName: receiver.name,
            payer,
            currency,
            subtotal,
            discount,
            discountReason: discount ? "Loyal customer" : null,
            total,
            paid: payer === "SENDER" || status === "PICKED_UP",
            warnings: boxes.some((b) => b.description.startsWith("Medicine"))
              ? ["Box 1 may be a forbidden item: Drugs."]
              : [],
            batchId: status === "CANCELLED" ? null : batchId,
            createdById: w.id,
            createdAt: created,
            cancelReason: status === "CANCELLED" ? "Customer changed mind" : null,
            readyAt: after(["READY", "PICKED_UP"]) ? tIn : null,
            pickedUpAt: status === "PICKED_UP" ? tPick : null,
            pickedUpBy:
              status === "PICKED_UP"
                ? rnd() < 0.9
                  ? "receiver"
                  : `${pick(FIRST)} ${pick(LAST)} (approved by receiver)`
                : null,
            notPickedUpAt: notPicked ? new Date(tIn.getTime() + 14 * DAY) : null,
            boxes: {
              create: boxes.map((b) => ({
                ...b,
                airportOutAt: moved ? tOut : null,
                airportInAt: after(["ARRIVED", "READY", "PICKED_UP"]) ? tArr : null,
                branchInAt: after(["READY", "PICKED_UP"]) ? tIn : null,
              })),
            },
          },
        });
        // Scans
        const scans = [];
        const destWorker = dest.users[0];
        if (moved) scans.push({ step: "AIRPORT_OUT", at: tOut, branchId: o.id, userName: w.name });
        if (after(["ARRIVED", "READY", "PICKED_UP"]))
          scans.push({ step: "AIRPORT_IN", at: tArr, branchId: dest.id, userName: destWorker?.name ?? "" });
        if (after(["READY", "PICKED_UP"]))
          scans.push({ step: "BRANCH_IN", at: tIn, branchId: dest.id, userName: destWorker?.name ?? "" });
        if (status === "PICKED_UP")
          scans.push({ step: "PICKED_UP", at: tPick, branchId: dest.id, userName: destWorker?.name ?? "" });
        if (scans.length) await db.scan.createMany({ data: scans.map((x) => ({ ...x, shipmentId: s.id })) });
        // Payments
        const tz = o.city.country.timeZone;
        const pay = async (branch: typeof o, at: Date, user: { id: string; name: string }) => {
          const types = payTypes.filter((p) => p.active && (!p.countryId || p.countryId === branch.city.countryId));
          const t = rnd() < 0.6 ? cash : pick(types);
          await db.payment.create({
            data: {
              shipmentId: s.id,
              branchId: branch.id,
              userId: user.id,
              userName: user.name,
              amount: total,
              currency,
              paymentTypeId: t.id,
              proofUrl: t.needsPhoto ? "/demo-proof.svg" : null,
              at,
              dayKey: new Intl.DateTimeFormat("en-CA", { timeZone: branch.city.country.timeZone }).format(at),
            },
          });
        };
        if (payer === "SENDER" && total > 0) await pay(o, created, w);
        if (payer === "RECEIVER" && status === "PICKED_UP" && destWorker) await pay(dest, tPick, destWorker);
        void tz;
        // Messages (demo: shown as sent)
        const msgs = [
          { kind: "SAVED_SENDER", to: sender.phone, at: created },
          { kind: "SAVED_RECEIVER", to: receiver.phone, at: created },
          ...(after(["READY", "PICKED_UP"]) ? [{ kind: "READY", to: receiver.phone, at: tIn }] : []),
          ...(status === "PICKED_UP" ? [{ kind: "PICKED_UP", to: sender.phone, at: tPick }] : []),
        ];
        await db.messageLog.createMany({
          data: msgs.map((m) => {
            const failed = rnd() < 0.03;
            const sms = !failed && rnd() < 0.15;
            return {
              shipmentId: s.id,
              branchId: o.id,
              kind: m.kind,
              to: m.to,
              body: `${company}: item ${code}`,
              channel: failed ? null : sms ? "SMS" : "WHATSAPP",
              status: failed ? "FAILED" : "SENT",
              tries: failed ? 3 : 1,
              cost: failed ? null : sms ? 0.05 : 0.01,
              costCurrency: "USD",
              createdAt: m.at,
              sentAt: failed ? null : m.at,
              error: failed ? "WHATSAPP: not on WhatsApp | SMS: unreachable" : sms ? "WHATSAPP: not on WhatsApp" : null,
            };
          }),
        });
        if (notPicked) {
          await db.ownerRequest.create({
            data: {
              type: "NOT_PICKED_UP",
              shipmentId: s.id,
              branchId: dest.id,
              reason: "Not picked up for more than 14 days. We called the receiver 2 times.",
              askedById: destWorker?.id ?? w.id,
              askedByName: destWorker?.name ?? w.name,
              createdAt: new Date(tIn.getTime() + 15 * DAY),
            },
          });
        }
        made++;
      }
    }
  }

  // Money checks for past days (Bole has one difference)
  const bole = branches.find((b) => b.name === "Bole");
  if (bole) {
    for (let d = 7; d >= 1; d--) {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: bole.city.country.timeZone }).format(
        new Date(now - d * DAY),
      );
      const pays = await db.payment.findMany({
        where: { branchId: bole.id, dayKey: day },
        include: { paymentType: true },
      });
      if (!pays.length) continue;
      const m = new Map<string, MoneyLine>();
      for (const p of pays) {
        const k = `${p.userId}|${p.paymentTypeId}|${p.currency}`;
        const l = m.get(k) ?? {
          userId: p.userId,
          userName: p.userName,
          paymentTypeId: p.paymentTypeId,
          typeName: p.paymentType.name,
          kind: p.paymentType.kind,
          currency: p.currency,
          expected: 0,
          count: 0,
          counted: 0,
          proofs: [],
        };
        l.expected += Number(p.amount);
        l.count++;
        m.set(k, l);
      }
      const lines = [...m.values()].map((l) => ({ ...l, counted: l.expected }));
      if (d === 3 && lines[0]) lines[0].counted = lines[0].expected - 200;
      const totals = new Map<
        string,
        { typeName: string; kind: string; currency: string; expected: number; counted: number; diff: number }
      >();
      for (const l of lines) {
        const k = `${l.paymentTypeId}|${l.currency}`;
        const x = totals.get(k) ?? {
          typeName: l.typeName,
          kind: l.kind,
          currency: l.currency,
          expected: 0,
          counted: 0,
          diff: 0,
        };
        x.expected += l.expected;
        x.counted += l.counted;
        x.diff = x.counted - x.expected;
        totals.set(k, x);
      }
      const hasDiff = [...totals.values()].some((t) => t.diff !== 0);
      await db.moneyCheck.create({
        data: {
          branchId: bole.id,
          dayKey: day,
          status: "CONFIRMED",
          lines,
          totals: [...totals.values()],
          hasDiff,
          note: hasDiff ? "Sara says 200 birr was given as change by mistake." : "",
          confirmedBy: "Abebe Kebede",
          confirmedAt: new Date(now - (d - 1) * DAY + 18 * 36e5),
        },
      });
      if (hasDiff)
        await db.alert.create({
          data: {
            type: "money_diff",
            level: "danger",
            title: "Money difference at Bole",
            body: `${day}: Cash ETB: -200. Sara says 200 birr was given as change by mistake.`,
            link: `/money-check?branchId=${bole.id}&day=${day}`,
            permission: "watchdog.view",
            createdAt: new Date(now - (d - 1) * DAY),
          },
        });
    }
  }

  // A refund request
  const cancelled = await db.shipment.findFirst({ where: { status: "CANCELLED", payer: "SENDER" } });
  if (cancelled) {
    await db.ownerRequest.create({
      data: {
        type: "REFUND",
        shipmentId: cancelled.id,
        branchId: cancelled.originBranchId,
        reason: "Cancelled: Customer changed mind",
        amount: cancelled.total,
        askedById: cancelled.createdById,
        askedByName: "Abebe Kebede",
      },
    });
  }
  await db.alert.createMany({
    data: [
      {
        type: "info",
        level: "info",
        title: `Welcome to the ${company} demo`,
        body: "Everything here is dummy data. Try saving a shipment, making a flight batch, scanning and picking up.",
        createdAt: new Date(),
      },
    ],
  });
  if (owner)
    await db.activityLog.create({
      data: {
        userId: owner.id,
        userName: owner.name,
        action: "settings.update",
        entity: "setting",
        entityId: "maxWeightKg",
        summary: "Changed setting: maxWeightKg",
        before: 40,
        after: 50,
      },
    });
  console.log(`Demo: made ${made} shipments.`);
}
