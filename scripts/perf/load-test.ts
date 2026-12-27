// Load test: many workers use the system at the same moment.
// Each worker: save an item, look at the list, search, open an item, check-scan it, open Home.
// Each worker has its own address 10.77.x.x (not 10.9.x.x: the login-lock tests use those and may block them).
// Use only on a TEST copy:  TEST_BASE_URL=http://localhost:3200 USERS=50 SECONDS=60 npx tsx scripts/perf/load-test.ts
import { call, login, PHONES, branch, category, tag, payType, randomPhone } from "../../tests/api/helpers";
import type { Role } from "../../tests/api/types";

const USERS = Number(process.env.USERS ?? 50);
const SECONDS = Number(process.env.SECONDS ?? 60);
/** Seconds between two clicks of one worker. 0 = no pause at all: the hardest test. 3 = like a very busy counter. */
const THINK = Number(process.env.THINK ?? 0);
const BRANCHES = ["Bole", "Piassa", "Merkato", "Dire Dawa Center", "Mekelle Center", "Bahir Dar Center"];

type Sample = { action: string; ms: number; status: number };
const samples: Sample[] = [];
async function timed<R extends { status: number }>(action: string, fn: () => Promise<R>): Promise<R> {
  const t0 = performance.now();
  const r = await fn();
  samples.push({ action, ms: performance.now() - t0, status: r.status });
  if (THINK) await new Promise((ok) => setTimeout(ok, THINK * 1000 * (0.5 + Math.random())));
  return r;
}
const pct = (a: number[], p: number) =>
  a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))] : 0;

(async () => {
  const sa = await login(PHONES.superAdmin);
  const roles = (await call(sa, "GET", "/roles")).data.roles;
  const counter = roles.find((r: Role) => r.key === "counter_worker");
  const small = await category("Small box");
  const inside = await tag("Clothes");
  const cash = await payType("Cash");
  const branches = await Promise.all(BRANCHES.map((b) => branch(b)));
  // Make the workers (each with its own address, like real phones).
  const workers: { token: string; home: (typeof branches)[number]; dest: (typeof branches)[number] }[] = [];
  for (let i = 0; i < USERS; i++) {
    const home = branches[i % branches.length];
    const dest = branches.find((b) => b.cityId !== home.cityId)!;
    const phone = randomPhone();
    const u = await call(sa, "POST", "/users", {
      name: `Load Worker ${i}`,
      phone,
      password: "demo1234",
      roleId: counter.id,
      branchId: home.id,
    });
    if (u.status !== 200) throw new Error(`make worker: ${JSON.stringify(u.data)}`);
    const r = await call(
      null,
      "POST",
      "/auth/login",
      { phone: u.data.user.phone, password: "demo1234" },
      { "x-forwarded-for": `10.77.${Math.floor(i / 250)}.${i % 250}` },
    );
    if (!r.data?.token) throw new Error(`log in worker ${i}: ${r.status} ${JSON.stringify(r.data)}`);
    workers.push({ token: r.data.token, home, dest });
  }
  console.log(`${USERS} workers ready. Running for ${SECONDS} seconds...`);
  const end = Date.now() + SECONDS * 1000;
  let saved = 0;
  await Promise.all(
    workers.map(async (w, i) => {
      const ip = { "x-forwarded-for": `10.77.${Math.floor(i / 250)}.${i % 250}` };
      while (Date.now() < end) {
        const s = await timed("Save an item", () =>
          call(
            w.token,
            "POST",
            "/shipments",
            {
              destBranchId: w.dest.id,
              sender: { phone: randomPhone(), name: "Load Sender" },
              receiver: { phone: randomPhone(), name: "Load Receiver" },
              boxes: [{ categoryId: small.id, tagIds: [inside.id], declaredValue: 100 }],
              payer: "SENDER",
              currency: "ETB",
              discount: 0,
              note: "",
              payment: { paymentTypeId: cash.id },
            },
            ip,
          ),
        );
        if (s.status === 200) saved++;
        await timed("Shipments list", () => call(w.token, "GET", "/shipments?take=25", undefined, ip));
        // Workers mostly type a code (or scan it). "Load" matches every test person, so it is the hard case for names.
        await timed("Quick search", () =>
          call(w.token, "GET", `/search?q=${s.status === 200 ? s.data.shipment.code : "ADD-1"}`, undefined, ip),
        );
        if (Math.random() < 0.2)
          await timed("Quick search by name", () => call(w.token, "GET", "/search?q=Load", undefined, ip));
        if (s.status === 200) {
          await timed("Open an item", () => call(w.token, "GET", `/shipments/${s.data.shipment.id}`, undefined, ip));
          await timed("Check scan", () =>
            call(w.token, "POST", "/scan", { text: `${s.data.shipment.code}-1`, step: "CHECK" }, ip),
          );
        }
        await timed("Home", () => call(w.token, "GET", "/dashboard", undefined, ip));
      }
    }),
  );
  const actions = [...new Set(samples.map((s) => s.action))];
  const rows = actions.map((a) => {
    const xs = samples.filter((s) => s.action === a);
    const ms = xs.map((s) => s.ms);
    return {
      action: a,
      requests: xs.length,
      errors: xs.filter((s) => s.status >= 400).length,
      p50_ms: Math.round(pct(ms, 50)),
      p95_ms: Math.round(pct(ms, 95)),
      max_ms: Math.round(Math.max(...ms)),
    };
  });
  const errs = samples.filter((s) => s.status >= 400);
  const summary = {
    users: USERS,
    seconds: SECONDS,
    requests: samples.length,
    per_second: Math.round(samples.length / SECONDS),
    items_saved: saved,
    errors: errs.length,
    error_codes: [...new Set(errs.map((e) => e.status))],
  };
  console.table(rows);
  console.log(summary);
  console.log("JSON" + JSON.stringify({ summary, rows }));
})();
