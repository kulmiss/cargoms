// Helpers for the API tests. They talk to a REAL running test app (see scripts/test-server.sh).
// Each test makes its own items, so tests do not depend on each other.
import { randomInt } from "crypto";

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

export type Res<T = any> = { status: number; data: T };

export async function call<T = any>(token: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res<T>> {
  const res = await fetch(BASE + (path.startsWith("/api") ? path : `/api/v1${path}`), {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    redirect: "manual",
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data };
}

const tokens = new Map<string, string>();
/** Log in and keep the token. */
export async function login(phone: string, password = PASSWORD): Promise<string> {
  const key = `${phone}:${password}`;
  if (tokens.has(key)) return tokens.get(key)!;
  const r = await call(null, "POST", "/auth/login", { phone, password });
  if (r.status !== 200) throw new Error(`Login failed for ${phone}: ${r.status} ${JSON.stringify(r.data)}`);
  tokens.set(key, r.data.token);
  return r.data.token;
}

type FormData = { branches: any[]; categories: any[]; paymentTypes: any[]; myBranchId: string };
let form: FormData | null = null;
export async function formData(): Promise<FormData> {
  if (form) return form;
  const t = await login(PHONES.owner);
  form = (await call(t, "GET", "/shipments/form-data")).data;
  return form!;
}
export const branch = async (name: string) => (await formData()).branches.find((b) => b.name === name)!;
export const category = async (name: string) => (await formData()).categories.find((c) => c.name === name)!;
export const payType = async (name: string) => (await formData()).paymentTypes.find((p) => p.name === name)!;

export function randomPhone(prefix = "09") {
  return `${prefix}${randomInt(10000000, 99999999)}`;
}

/** Save a new item at the counter. Default: Bole -> Dire Dawa, 1 small box, sender pays cash. */
export async function saveItem(token: string, opts: { to?: string; boxes?: number; payer?: "SENDER" | "RECEIVER"; extra?: Record<string, unknown>; box?: Record<string, unknown> } = {}) {
  const dest = await branch(opts.to ?? "Dire Dawa Center");
  const small = await category("Small box");
  const cash = await payType("Cash");
  const payer = opts.payer ?? "SENDER";
  const body = {
    destBranchId: dest.id,
    sender: { phone: randomPhone(), name: "Test Sender" },
    receiver: { phone: randomPhone(), name: "Test Receiver" },
    boxes: Array.from({ length: opts.boxes ?? 1 }, () => ({ categoryId: small.id, description: "Clothes", declaredValue: 100, ...opts.box })),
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
  return (await call(t, "GET", `/shipments/${id}`)).data.shipment;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
