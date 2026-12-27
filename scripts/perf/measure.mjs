// Measures the most-used actions: 1 warm-up, then 3 runs, and shows the middle value (median) in ms.
// Use:  node scripts/perf/measure.mjs http://localhost:3200
const BASE = process.argv[2] ?? "http://localhost:3200";
const RUNS = Number(process.env.RUNS ?? 3);

async function call(token, method, path, body) {
  const t0 = performance.now();
  const r = await fetch(BASE + "/api/v1" + path, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  const ms = performance.now() - t0;
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(data)}`);
  return { ms, data };
}
async function login(phone) {
  const r = await fetch(BASE + "/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ phone, password: "demo1234" }),
  });
  return (await r.json()).token;
}
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

const owner = await login("+251911000001");
const counter = await login("+251911000011");
const dire = await login("+251911000021");
const manager = await login("+251911000010");
const form = (await call(owner, "GET", "/shipments/form-data")).data;
const dd = form.branches.find((b) => b.name === "Dire Dawa Center");
const small = form.categories.find((c) => c.name === "Small box");
const inside = form.tags.find((k) => k.name === "Clothes");
const cash = form.paymentTypes.find((p) => p.name === "Cash");
const someCode = (await call(counter, "GET", "/shipments?take=1")).data.shipments[0].code;
let n = 0;
const save = () =>
  call(counter, "POST", "/shipments", {
    destBranchId: dd.id,
    sender: { phone: "0912" + String(100000 + (Date.now() % 800000) + n++).slice(-6), name: "Perf Sender" },
    receiver: { phone: "0913000111", name: "Perf Receiver" },
    boxes: [{ categoryId: small.id, tagIds: [inside.id], declaredValue: 0 }],
    payer: "SENDER",
    currency: "ETB",
    discount: 0,
    note: "",
    payment: { paymentTypeId: cash.id },
  });

const actions = [
  ["Home page numbers (owner)", () => call(owner, "GET", "/dashboard")],
  ["Home page numbers (counter)", () => call(counter, "GET", "/dashboard")],
  ["Shipments list (owner, all branches)", () => call(owner, "GET", "/shipments")],
  ["Quick search by phone (counter)", () => call(counter, "GET", "/search?q=0911")],
  ["Open one shipment (counter)", () => call(counter, "GET", `/shipments/${someCode}`)],
  ["Save a new shipment (counter)", save],
  ["Pickup list (Dire Dawa counter)", () => call(dire, "GET", "/pickup")],
  ["Customers list (counter)", () => call(counter, "GET", "/customers")],
  ["Report: items per branch, 30 days (owner)", () => call(owner, "GET", "/reports/items")],
  ["Report: money per branch, 30 days (owner)", () => call(owner, "GET", "/reports/money")],
  ["Batches list (Bole manager)", () => call(manager, "GET", "/batches")],
];

const out = [];
for (const [name, fn] of actions) {
  await fn(); // warm-up
  const ms = [];
  for (let i = 0; i < RUNS; i++) ms.push((await fn()).ms);
  out.push({ action: name, runs: ms.map((x) => Math.round(x)).join(" / "), median_ms: Math.round(median(ms)) });
}
console.table(out);
console.log(JSON.stringify(out));
