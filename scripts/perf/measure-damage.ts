// Speed check of damage reports and branch supplies on a big TEST copy (grow-data.sql, then many damage reports).
// 1 warm-up, then 5 runs, middle value in ms:  TEST_BASE_URL=http://localhost:3100 npx tsx scripts/perf/measure-damage.ts
import { call, login, PHONES } from "../../tests/api/helpers";
import type { Branch } from "../../tests/api/types";
const RUNS = 5;
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function timed(t: string, path: string) {
  const t0 = performance.now();
  const r = await call(t, "GET", path);
  const ms = performance.now() - t0;
  if (r.status !== 200) throw new Error(`${path}: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return ms;
}
(async () => {
  const o = await login(PHONES.owner),
    c = await login(PHONES.boleCounter),
    m = await login(PHONES.boleManager),
    d = await login(PHONES.direCounter);
  const sh = (await call(c, "GET", "/shipments?take=1")).data.shipments[0];
  const bole = (await call(o, "GET", "/branches")).data.branches.find((b: Branch) => b.name === "Bole").id;
  const A: [string, string, string][] = [
    ["Damage waiting (owner)", o, "/damage?status=WAITING&page=1&take=25"],
    ["Damage all (owner)", o, "/damage?status=&page=1&take=25"],
    ["Damage all page 200 (owner)", o, "/damage?status=&page=200&take=25"],
    ["Damage sort code (owner)", o, "/damage?status=&page=1&take=25&sort=code&order=asc"],
    ["Damage filter branch+answer (owner)", o, `/damage?status=&branchId=${bole}&decision=PAY&page=1&take=25`],
    ["Damage dates (owner)", o, "/damage?status=&from=2026-01-01&to=2026-06-30&page=1&take=25"],
    ["Damage search code (owner)", o, "/damage?status=&q=ADD-1&page=1&take=25"],
    ["Damage search name (owner)", o, "/damage?status=&q=Abebe&page=1&take=25"],
    ["Damage search phone (owner)", o, "/damage?status=&q=0911&page=1&take=25"],
    ["Damage search one phone (owner)", o, "/damage?status=&q=0987395945&page=1&take=25"],
    ["Damage search no match (owner)", o, "/damage?status=&q=nothinghere&page=1&take=25"],
    ["Damage waiting (Bole counter)", c, "/damage?status=WAITING&page=1&take=25"],
    ["Damage all (Dire counter)", d, "/damage?status=&page=1&take=25"],
    ["Damage search (Dire counter)", d, "/damage?status=&q=wet&page=1&take=25"],
    ["Report damage 30 days", o, "/reports/damage"],
    ["Report damage 1 year", o, "/reports/damage?from=2026-01-01&to=2026-12-18"],
    ["Report damage 3 years", o, "/reports/damage?from=2024-01-01&to=2026-12-18"],
    ["Open one shipment", c, `/shipments/${sh.id}`],
    ["Pickup list (Dire)", d, "/pickup"],
    ["Supplies (manager)", m, "/supplies"],
    ["Supplies all branches (owner)", o, "/supplies"],
    ["Supplies history (owner)", o, "/supplies/moves"],
    ["Home (owner)", o, "/dashboard"],
    ["Shipments list (owner)", o, "/shipments?take=25"],
    ["Alerts (owner)", o, "/alerts"],
  ];
  const out: { action: string; median_ms?: number; max_ms?: number; error?: string }[] = [];
  for (const [name, t, p] of A) {
    try {
      await timed(t, p);
      const ms: number[] = [];
      for (let i = 0; i < RUNS; i++) ms.push(await timed(t, p));
      out.push({ action: name, median_ms: Math.round(median(ms)), max_ms: Math.round(Math.max(...ms)) });
    } catch (e) {
      out.push({ action: name, error: String(e).slice(0, 150) });
    }
  }
  console.table(out);
  console.log("JSON" + JSON.stringify(out));
})();
