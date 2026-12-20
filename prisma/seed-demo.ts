// DEMO website data. Never run this on the real system.
// It fills an EMPTY database with dummy (not real) data for testing.
// To start again from zero: npm run demo:reset
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { baseSeed } from "./seed";
import { seedDemoData } from "./seed-demo-data";
import { DEFAULT_LOYALTY } from "../src/lib/loyalty";

const db = new PrismaClient();
const PASSWORD = "demo1234";

if (process.env.DEMO_MODE !== "true") {
  console.error("Stop: DEMO_MODE is not 'true'. Demo data is only for the demo website.");
  process.exit(1);
}

const COUNTRIES = [
  {
    code: "ET",
    name: "Ethiopia",
    phoneCode: "+251",
    phoneLength: 9,
    currencies: ["ETB"],
    timeZone: "Africa/Addis_Ababa",
  },
  {
    code: "SO",
    name: "Somalia",
    phoneCode: "+252",
    phoneLength: 9,
    currencies: ["USD", "SOS"],
    timeZone: "Africa/Mogadishu",
  },
  { code: "KE", name: "Kenya", phoneCode: "+254", phoneLength: 9, currencies: ["KES"], timeZone: "Africa/Nairobi" },
];

const CITIES = [
  { code: "ADD", name: "Addis Ababa", country: "ET" },
  { code: "DIR", name: "Dire Dawa", country: "ET" },
  { code: "MQX", name: "Mekelle", country: "ET" },
  { code: "BJR", name: "Bahir Dar", country: "ET" },
  { code: "JIM", name: "Jimma", country: "ET" },
  { code: "MGQ", name: "Mogadishu", country: "SO" },
  { code: "NBO", name: "Nairobi", country: "KE" },
];

const BRANCHES = [
  { name: "Bole", city: "ADD", address: "Bole road, near Edna Mall", phone: "+251116610001", lat: 8.995, lng: 38.79 },
  { name: "Piassa", city: "ADD", address: "Piassa, Churchill road", phone: "+251116610002", lat: 9.035, lng: 38.75 },
  {
    name: "Merkato",
    city: "ADD",
    address: "Merkato, Anwar mosque area",
    phone: "+251116610003",
    lat: 9.03,
    lng: 38.735,
  },
  {
    name: "Dire Dawa Center",
    city: "DIR",
    address: "Kezira, main street",
    phone: "+251251110001",
    lat: 9.6,
    lng: 41.86,
  },
  { name: "Mekelle Center", city: "MQX", address: "Romanat square", phone: "+251344410001", lat: 13.49, lng: 39.47 },
  {
    name: "Bahir Dar Center",
    city: "BJR",
    address: "Near the lake front",
    phone: "+251582210001",
    lat: 11.59,
    lng: 37.39,
  },
  { name: "Jimma Center", city: "JIM", address: "Merkato area, Jimma", phone: "+251471110001", lat: 7.67, lng: 36.83 },
  { name: "Mogadishu KM4", city: "MGQ", address: "KM4 junction", phone: "+252610000001", lat: 2.03, lng: 45.32 },
  {
    name: "Nairobi Eastleigh",
    city: "NBO",
    address: "Eastleigh, 1st Avenue",
    phone: "+254700000001",
    lat: -1.27,
    lng: 36.85,
  },
];

const WORKERS = [
  { name: "Hana Owner", phone: "+251911000001", role: "owner", branch: null },
  { name: "Abebe Kebede", phone: "+251911000010", role: "branch_manager", branch: "Bole" },
  { name: "Sara Tesfaye", phone: "+251911000011", role: "counter_worker", branch: "Bole" },
  { name: "Dawit Alemu", phone: "+251911000012", role: "counter_worker", branch: "Bole" },
  { name: "Meron Girma", phone: "+251911000013", role: "branch_manager", branch: "Piassa" },
  { name: "Yonas Bekele", phone: "+251911000014", role: "counter_worker", branch: "Piassa" },
  { name: "Tigist Haile", phone: "+251911000015", role: "branch_manager", branch: "Merkato" },
  { name: "Ahmed Yusuf", phone: "+251911000020", role: "branch_manager", branch: "Dire Dawa Center" },
  { name: "Fatuma Ali", phone: "+251911000021", role: "counter_worker", branch: "Dire Dawa Center" },
  { name: "Gebre Hailu", phone: "+251911000030", role: "branch_manager", branch: "Mekelle Center" },
  { name: "Mulu Assefa", phone: "+251911000040", role: "branch_manager", branch: "Bahir Dar Center" },
  { name: "Kedir Aba", phone: "+251911000050", role: "branch_manager", branch: "Jimma Center" },
  { name: "Hodan Abdi", phone: "+252610000010", role: "branch_manager", branch: "Mogadishu KM4" },
  { name: "Omar Farah", phone: "+252610000011", role: "counter_worker", branch: "Mogadishu KM4" },
  { name: "Grace Wanjiru", phone: "+254700000010", role: "branch_manager", branch: "Nairobi Eastleigh" },
  { name: "Kebede Tadesse", phone: "+251911000060", role: "driver", branch: "Bole" },
  { name: "Hassan Omar", phone: "+251911000061", role: "driver", branch: "Dire Dawa Center" },
];

export async function seedPlaces() {
  const countries: Record<string, string> = {};
  for (const c of COUNTRIES)
    countries[c.code] = (await db.country.upsert({ where: { code: c.code }, create: c, update: {} })).id;
  const cities: Record<string, string> = {};
  for (const c of CITIES)
    cities[c.code] = (
      await db.city.upsert({
        where: { code: c.code },
        create: { code: c.code, name: c.name, countryId: countries[c.country] },
        update: {},
      })
    ).id;
  const branches: Record<string, string> = {};
  for (const b of BRANCHES) {
    const found = await db.branch.findFirst({ where: { name: b.name } });
    branches[b.name] = (
      found ??
      (await db.branch.create({
        data: { name: b.name, cityId: cities[b.city], address: b.address, phone: b.phone, lat: b.lat, lng: b.lng },
      }))
    ).id;
  }
  // Payment types
  const types = [
    { name: "telebirr", kind: "MOBILE", country: "ET" },
    { name: "CBE Birr", kind: "MOBILE", country: "ET" },
    { name: "Bank transfer (CBE)", kind: "BANK", country: "ET" },
    { name: "EVC Plus", kind: "MOBILE", country: "SO" },
    { name: "M-Pesa", kind: "MOBILE", country: "KE" },
  ];
  for (const t of types) {
    if (!(await db.paymentType.findFirst({ where: { name: t.name } })))
      await db.paymentType.create({
        data: { name: t.name, kind: t.kind, countryId: countries[t.country], needsPhoto: true },
      });
  }
  return { countries, cities, branches };
}

export async function seedWorkers(branches: Record<string, string>) {
  const roles = Object.fromEntries((await db.role.findMany()).map((r) => [r.key, r.id]));
  const hash = await bcrypt.hash(PASSWORD, 10);
  for (const w of WORKERS) {
    await db.user.upsert({
      where: { phone: w.phone },
      create: {
        name: w.name,
        phone: w.phone,
        passwordHash: hash,
        roleId: roles[w.role]!,
        branchId: w.branch ? branches[w.branch] : null,
      },
      update: {},
    });
  }
}

/** Give the demo drivers the open batches of their city (only where no driver is set yet). */
async function assignDemoDrivers() {
  const drivers = await db.user.findMany({
    where: { role: { key: "driver" }, phone: { in: ["+251911000060", "+251911000061"] } },
    select: { id: true, branch: { select: { cityId: true } } },
  });
  for (const d of drivers) {
    const cityId = d.branch?.cityId;
    if (!cityId) continue;
    await db.batch.updateMany({
      where: { driverOutId: null, status: { in: ["AT_BRANCH", "AT_AIRPORT"] }, branch: { cityId } },
      data: { driverOutId: d.id },
    });
    await db.batch.updateMany({
      where: { driverInId: null, status: { in: ["AT_BRANCH", "AT_AIRPORT", "ARRIVED"] }, toCityId: cityId },
      data: { driverInId: d.id },
    });
  }
}

/** A few branch supplies (bags, tape) with counts, so the Branch supplies page is not empty in the demo. */
async function seedSupplies(branches: Record<string, string>) {
  const list = [
    { name: "Big bag", unit: "piece", kind: "SHIPMENT", lowAt: 20 },
    { name: "Small bag", unit: "piece", kind: "SHIPMENT", lowAt: 30 },
    { name: "Packing tape", unit: "roll", kind: "HAND", lowAt: 5 },
    { name: "Sticker paper", unit: "roll", kind: "HAND", lowAt: 3 },
  ];
  const ids = Object.values(branches);
  for (const [n, it] of list.entries()) {
    const item = await db.supplyItem.upsert({ where: { name: it.name }, create: it, update: {} });
    for (const [i, branchId] of ids.entries()) {
      const count = (i + n) % 4 === 0 ? 3 : 40 + i * 5; // some branches are low
      await db.supplyStock.upsert({
        where: { itemId_branchId: { itemId: item.id, branchId } },
        create: { itemId: item.id, branchId, count },
        update: {},
      });
    }
  }
}

// Demo: loyalty is ON, and the demo items count, so the badges and discounts can be seen at once.
// Turned on only while nobody has saved the loyalty settings yet (later runs keep what the owner saved).
// Note: the base setup (prisma/seed.ts) runs first and saves the starting numbers with "off", so we can not
// look for "no setting yet". We look in the Activity Log: a person's save is always written there.
async function seedLoyalty() {
  const ownerSaved = await db.activityLog.findFirst({
    where: { action: "settings.update", entityId: "loyalty" },
    select: { id: true },
  });
  if (!ownerSaved)
    await db.setting.upsert({
      where: { key: "loyalty" },
      create: { key: "loyalty", value: { ...DEFAULT_LOYALTY, on: true } as never },
      update: { value: { ...DEFAULT_LOYALTY, on: true } as never },
    });
  // Number each sender's items (not cancelled) 1, 2, 3... Only items not counted yet, only senders with no count yet.
  await db.$executeRaw`UPDATE "Shipment" s SET "loyaltyNo" = x.rn FROM (
      SELECT sh.id, row_number() OVER (PARTITION BY sh."senderId" ORDER BY sh."createdAt", sh.id) AS rn
      FROM "Shipment" sh JOIN "Customer" c ON c.id = sh."senderId"
      WHERE sh.status <> 'CANCELLED' AND sh."loyaltyNo" IS NULL AND c."loyaltyCount" = 0
        AND NOT EXISTS (SELECT 1 FROM "Shipment" o WHERE o."senderId" = sh."senderId" AND o."loyaltyNo" IS NOT NULL)
    ) x WHERE s.id = x.id`;
  // Rewards earned before today count as used (the old demo prices had no loyalty discount).
  await db.$executeRaw`UPDATE "Customer" c SET "loyaltyCount" = x.n, "loyaltyUsed" = div(x.n, ${DEFAULT_LOYALTY.every}::int) FROM (
      SELECT "senderId", count(*)::int AS n FROM "Shipment" WHERE "loyaltyNo" IS NOT NULL AND status <> 'CANCELLED' GROUP BY 1
    ) x WHERE c.id = x."senderId" AND c."loyaltyCount" = 0`;
}

async function main() {
  process.env.SUPERADMIN_PHONE ||= "+251900000000";
  process.env.SUPERADMIN_PASSWORD ||= PASSWORD;
  process.env.SUPERADMIN_NAME ||= "Demo Super Admin";
  await baseSeed();
  const { branches, cities } = await seedPlaces();
  await seedWorkers(branches);
  await seedDemoData(db, { branches, cities });
  await assignDemoDrivers();
  await seedSupplies(branches);
  await seedLoyalty();
  console.log("Demo data is ready. Password for all demo accounts: " + PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
