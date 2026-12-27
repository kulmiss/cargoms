// Helpers for the API tests. They talk to a REAL running test app (see scripts/test-server.sh).
// Each test makes its own items, so tests do not depend on each other.
import { randomInt } from "crypto";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { totpCode, TOTP_PERIOD_MS } from "../../src/lib/totp";
import { testDb } from "./db";
import type { ApiData } from "@/lib/api-types";
import type { GET as FormDataGet } from "@/app/api/v1/shipments/form-data/route";
import type { GET as ShipmentGet } from "@/app/api/v1/shipments/[id]/route";

export const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3100";
export const PASSWORD = "demo1234";

// Demo accounts (prisma/seed-demo.ts)
export const PHONES = {
  superAdmin: "+251900000000",
  owner: "+251911000001",
  boleManager: "+251911000010",
  boleCounter: "+251911000011",
  piassaManager: "+251911000013",
  piassaCounter: "+251911000014",
  direManager: "+251911000020",
  direCounter: "+251911000021",
  mogadishuCounter: "+252610000011",
  boleDriver: "+251911000060", // Addis Ababa driver
  direDriver: "+251911000061", // Dire Dawa driver
};

/**
 * The answer of one API call. Tests read many different answers, also error answers, so by default
 * `data` is not checked. To have it checked, give the answer type: call<ApiData<typeof GET>>(...).
 */
// any-ok: the one place where test answers are not checked (see above).
export type Res<T = any> = { status: number; data: T };

// any-ok: same as Res above.
export async function call<T = any>(
  token: string | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Res<T>> {
  const res = await fetch(BASE + (path.startsWith("/api") ? path : `/api/v1${path}`), {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    redirect: "manual",
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data: data as T };
}

// Owner and super admin need an authenticator code. scripts/test-server.sh gives them this
// secret in the TEST database, so the tests can make the codes like the phone app does.
export const TEST_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

// A code can be used only once, so the tests remember the last time step used per person
// (in a file, because each test file runs on its own) and wait for a new code when needed.
const STEPS_FILE = join(tmpdir(), "cargoms-test-totp-steps.json");
export async function freshCode(phone: string, secret = TEST_TOTP_SECRET) {
  const used: Record<string, number> = existsSync(STEPS_FILE) ? JSON.parse(readFileSync(STEPS_FILE, "utf8")) : {};
  const key = `${phone}:${secret}`;
  while (Math.floor(Date.now() / TOTP_PERIOD_MS) <= (used[key] ?? 0)) await sleep(500);
  used[key] = Math.floor(Date.now() / TOTP_PERIOD_MS);
  writeFileSync(STEPS_FILE, JSON.stringify(used));
  return totpCode(secret);
}

/**
 * A code at once, for tests that only need to be logged in. It clears the "last code used" of this person in the TEST
 * database. Before, every login of the owner waited up to 30 seconds for a new code: most of the test time.
 * Tests about the code itself use freshCode, which keeps the real rule (a code works one time).
 */
export async function quickCode(phone: string) {
  await testDb.user.updateMany({ where: { phone }, data: { totpLastStep: 0 } });
  const used: Record<string, number> = existsSync(STEPS_FILE) ? JSON.parse(readFileSync(STEPS_FILE, "utf8")) : {};
  // freshCode must know that this code is used.
  used[`${phone}:${TEST_TOTP_SECRET}`] = Math.floor(Date.now() / TOTP_PERIOD_MS);
  writeFileSync(STEPS_FILE, JSON.stringify(used));
  return totpCode(TEST_TOTP_SECRET);
}

/** Password step, then the code step when the server asks for it. Returns the last answer. */
export async function loginWithCode(
  phone: string,
  password = PASSWORD,
  secret = TEST_TOTP_SECRET,
  headers: Record<string, string> = {},
) {
  const r = await call(null, "POST", "/auth/login", { phone, password }, headers);
  if (r.status !== 200 || r.data.step !== "code") return r;
  return call(
    null,
    "POST",
    "/auth/login/code",
    { ticket: r.data.ticket, code: await freshCode(phone, secret) },
    headers,
  );
}

// Tokens are kept in a file too, so owner and super admin log in once per test run.
const TOKENS_FILE = join(tmpdir(), "cargoms-test-tokens.json");
const tokens = new Map<string, string>(
  existsSync(TOKENS_FILE) ? Object.entries(JSON.parse(readFileSync(TOKENS_FILE, "utf8"))) : [],
);
const checked = new Set<string>(); // tokens already checked in this test file
/** Log in and keep the token. */
export async function login(phone: string, password = PASSWORD): Promise<string> {
  const key = `${BASE}|${phone}:${password}`;
  const old = tokens.get(key);
  if (old && checked.has(key)) return old;
  if (old && (await call(old, "GET", "/auth/me")).status === 200) {
    checked.add(key);
    return old;
  }
  const r = await loginWithCode(phone, password);
  if (r.status !== 200 || !r.data.token)
    throw new Error(`Login failed for ${phone}: ${r.status} ${JSON.stringify(r.data)}`);
  tokens.set(key, r.data.token);
  checked.add(key);
  writeFileSync(TOKENS_FILE, JSON.stringify(Object.fromEntries(tokens)));
  return r.data.token;
}

type FormData = ApiData<typeof FormDataGet>;
let form: FormData | null = null;
export async function formData(): Promise<FormData> {
  if (form) return form;
  const t = await login(PHONES.owner);
  form = (await call<FormData>(t, "GET", "/shipments/form-data")).data;
  return form!;
}
export const branch = async (name: string) => (await formData()).branches.find((b) => b.name === name)!;
export const category = async (name: string) => (await formData()).categories.find((c) => c.name === name)!;
export const tag = async (name: string) => (await formData()).tags.find((t) => t.name === name)!;
export const payType = async (name: string) => (await formData()).paymentTypes.find((p) => p.name === name)!;

export function randomPhone(prefix = "09") {
  return `${prefix}${randomInt(10000000, 99999999)}`;
}

/** Save a new item at the counter. Default: Bole -> Dire Dawa, 1 small box, sender pays cash. */
export async function saveItem(
  token: string,
  opts: {
    to?: string;
    boxes?: number;
    payer?: "SENDER" | "RECEIVER";
    extra?: Record<string, unknown>;
    box?: Record<string, unknown>;
  } = {},
) {
  const dest = await branch(opts.to ?? "Dire Dawa Center");
  const small = await category("Small box");
  const inside = await tag("Clothes");
  const cash = await payType("Cash");
  const payer = opts.payer ?? "SENDER";
  const body = {
    destBranchId: dest.id,
    sender: { phone: randomPhone(), name: "Test Sender" },
    receiver: { phone: randomPhone(), name: "Test Receiver" },
    boxes: Array.from({ length: opts.boxes ?? 1 }, () => ({
      categoryId: small.id,
      tagIds: [inside.id],
      description: "Clothes",
      declaredValue: 100,
      ...opts.box,
    })),
    payer,
    currency: "ETB",
    discount: 0,
    note: "",
    ...(payer === "SENDER" ? { payment: { paymentTypeId: cash.id } } : {}),
    ...opts.extra,
  };
  return call(token, "POST", "/shipments", body);
}

export async function mustSave(token: string, opts: Parameters<typeof saveItem>[1] = {}) {
  const r = await saveItem(token, opts);
  if (r.status !== 200) throw new Error(`Save failed: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.shipment as { id: string; code: string };
}

/** Make a batch with these items (Bole manager by default) and give it to the airline. */
export async function sendToAirport(ids: string[], toCity = "Dire Dawa Center", managerPhone = PHONES.boleManager) {
  const m = await login(managerPhone);
  const dest = await branch(toCity);
  const b = await call(m, "POST", "/batches", { toCityId: dest.cityId, flightNumber: "ET100", shipmentIds: ids });
  if (b.status !== 200) throw new Error(`Batch failed: ${JSON.stringify(b.data)}`);
  const st = await call(m, "POST", `/batches/${b.data.batch.id}/status`, { to: "AT_AIRPORT" });
  if (st.status !== 200) throw new Error(`At airport failed: ${JSON.stringify(st.data)}`);
  return b.data.batch as { id: string; code: string };
}

/** Scan every box in at the pickup branch, so the item is READY. */
export async function scanIn(code: string, boxes: number, workerPhone = PHONES.direCounter) {
  const w = await login(workerPhone);
  for (let i = 1; i <= boxes; i++) {
    const r = await call(w, "POST", "/scan", { text: `${code}-${i}`, step: "BRANCH_IN" });
    if (r.status !== 200) throw new Error(`Scan failed: ${JSON.stringify(r.data)}`);
  }
}

/** Full trip: saved at Bole, flown to Dire Dawa, scanned in. Ready to pick up. */
export async function readyItem(opts: Parameters<typeof saveItem>[1] = {}) {
  const c = await login(PHONES.boleCounter);
  const s = await mustSave(c, opts);
  await sendToAirport([s.id], opts.to ?? "Dire Dawa Center");
  await scanIn(s.code, opts.boxes ?? 1);
  return s;
}

export async function shipment(id: string) {
  const t = await login(PHONES.owner);
  return (await call<ApiData<typeof ShipmentGet>>(t, "GET", `/shipments/${id}`)).data.shipment;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
