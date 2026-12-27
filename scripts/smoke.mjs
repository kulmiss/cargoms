// Full test of a normal day, on the DEMO website (never on the real one).
// It saves an item, puts it in a flight batch, scans it, and gives it to the receiver.
// Use: node scripts/smoke.mjs http://localhost:3001
const base = (process.argv[2] || "http://localhost:3001").replace(/\/$/, "");
let failed = 0;
const ok = (name, cond, extra = "") => {
  console.log(`${cond ? "OK  " : "FAIL"} ${name}${extra ? " - " + extra : ""}`);
  if (!cond) failed++;
};

async function login(phone) {
  const r = await fetch(base + "/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ phone, password: "demo1234" }),
  });
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  ok(`log in ${phone}`, r.ok && !!cookie);
  return async (path, opts = {}) => {
    const res = await fetch(base + path, {
      method: opts.method || (opts.body ? "POST" : "GET"),
      headers: { cookie, "content-type": "application/json" },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const ct = res.headers.get("content-type") || "";
    return { status: res.status, data: ct.includes("json") ? await res.json() : await res.text() };
  };
}

const health = await fetch(base + "/api/health")
  .then((r) => r.json())
  .catch(() => null);
ok("system is up", health?.ok === true);
if (!health?.ok) process.exit(1);

// 1. Counter worker at Bole saves an item to Dire Dawa
const worker = await login("0911000011");
const form = (await worker("/api/v1/shipments/form-data")).data;
const dest = form.branches.find((b) => b.city.code === "DIR");
const cat = form.categories[0];
const tagIds = form.tags.slice(0, 2).map((t) => t.id); // what is inside
const cash = form.paymentTypes.find((p) => p.kind === "CASH");
const saved = await worker("/api/v1/shipments", {
  body: {
    destBranchId: dest.id,
    payer: "SENDER",
    currency: "ETB",
    sender: { phone: "0911555001", name: "Test Sender" },
    receiver: { phone: "0911555002", name: "Test Receiver" },
    boxes: [
      { categoryId: cat.id, tagIds, description: "Clothes and shoes", weightKg: 5 },
      { categoryId: cat.id, tagIds, description: "Coffee", weightKg: 3 },
    ],
    payment: { paymentTypeId: cash.id },
  },
});
ok("save item with 2 boxes", saved.status === 200, saved.data.error || saved.data.shipment?.code);
const sh = saved.data.shipment;
ok(
  "counter worker cannot switch features",
  (await worker("/api/v1/features", { body: { key: "reports", enabled: false } })).status === 403,
);

// 2. Bole branch manager makes a flight batch and gives it to the Addis driver
const manager = await login("0911000010");
const drvOut = await login("0911000060");
const drvIn = await login("0911000061");
const meOut = (await drvOut("/api/v1/auth/me")).data.user;
const batch = await manager("/api/v1/batches", {
  body: { toCityId: dest.cityId, flightNumber: "ET-TEST", shipmentIds: [sh.id], driverOutId: meOut.id },
});
ok(
  "make flight batch with a driver",
  batch.status === 200 && batch.data.added === 1,
  batch.data.error || batch.data.batch?.code,
);
const b = batch.data.batch;
ok("driver cannot see shipments", (await drvOut("/api/v1/shipments")).status === 403);
const trips = (await drvOut("/api/v1/trips")).data.trips || [];
ok(
  "driver sees the trip",
  trips.some((t) => t.batchId === b.id && t.kind === "OUT"),
);

// 3. The driver gives the boxes to the airline. The batch goes "At airport" by itself.
let lastOut;
for (const n of [1, 2]) {
  lastOut = await drvOut("/api/v1/scan", { body: { text: `${sh.code}-${n}`, step: "AIRPORT_OUT" } });
  ok(
    `driver scans box ${n} at the airport (out)`,
    lastOut.data.ok === true,
    lastOut.data.error || lastOut.data.message,
  );
}
ok("batch is at the airport by itself", lastOut.data.batchAtAirport === true);
ok(
  "driver saves the waybill",
  (await drvOut(`/api/v1/trips/${b.id}/waybill`, { body: { awbNumber: "071-99887766" } })).status === 200,
);
ok(
  "other driver cannot scan it out",
  (await drvIn("/api/v1/scan", { body: { text: `${sh.code}-1`, step: "AIRPORT_OUT" } })).status === 403,
);

// 4. Dire Dawa driver collects at the airport, Dire Dawa manager scans in at the branch
const dd = await login("0911000020");
const inTrip = ((await drvIn("/api/v1/trips")).data.trips || []).find((t) => t.batchId === b.id && t.kind === "IN");
ok("arrival driver sees the trip with the waybill", inTrip?.awbNumber === "071-99887766");
for (const n of [1, 2]) {
  const r = await drvIn("/api/v1/scan", { body: { text: `${base}/t/${sh.code}?b=${n}`, step: "AIRPORT_IN" } });
  ok(`driver collects box ${n} at the airport`, r.data.ok === true, r.data.error || r.data.message);
}
ok(
  "driver cannot scan in at the branch",
  (await drvIn("/api/v1/scan", { body: { text: `${sh.code}-1`, step: "BRANCH_IN" } })).status === 403,
);
let last;
for (const n of [1, 2]) {
  last = await dd("/api/v1/scan", { body: { text: `${sh.code}-${n}`, step: "BRANCH_IN" } });
  ok(`scan box ${n} in at the branch`, last.data.ok === true, last.data.error || last.data.message);
}
ok("item is ready after last scan", last.data.ready === true);
ok(
  "wrong branch cannot scan it",
  (await manager("/api/v1/scan", { body: { text: `${sh.code}-1`, step: "BRANCH_IN" } })).data.ok !== true,
);

// 5. Pick up
const pick = await dd(`/api/v1/shipments/${sh.id}/pickup`, { body: { idChecked: true, who: "receiver" } });
ok("receiver picks up", pick.status === 200, pick.data.error);
ok(
  "cannot pick up two times",
  (await dd(`/api/v1/shipments/${sh.id}/pickup`, { body: { idChecked: true, who: "receiver" } })).status >= 400,
);

// 6. Public tracking
const page = await fetch(`${base}/t/${sh.code}`).then((r) => r.text());
ok("tracking page shows picked up", /Picked up/i.test(page));
ok("tracking page hides names", !page.includes("Test Receiver"));

// 7. Main pages and reports open
const owner = await login("0911000001");
for (const p of [
  "/api/v1/dashboard",
  "/api/v1/reports/money",
  "/api/v1/reports/smart",
  "/api/v1/watchdog",
  "/api/v1/activity",
  "/api/v1/money-check/history",
]) {
  const r = await owner(p);
  ok(`open ${p}`, r.status === 200, r.data?.error);
}
const t0 = Date.now();
await owner("/api/v1/shipments?q=ADD");
const ms = Date.now() - t0;
ok("search is fast", ms < 1500, `${ms} ms`);

console.log(failed ? `\n${failed} test(s) failed.` : "\nAll good.");
process.exit(failed ? 1 : 0);
