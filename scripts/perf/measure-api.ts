// Speed check of the most used lists, searches and reports: 1 warm-up, then 5 runs, middle value (median) in ms.
// Use on a big TEST copy (see grow-data.sql and grow-activity.sql):  TEST_BASE_URL=http://localhost:3200 npx tsx scripts/perf/measure-api.ts
import { call, login, PHONES } from "../../tests/api/helpers";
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
  const batch = (await call(m, "GET", "/batches")).data.batches[0];
  const A: [string, string, string][] = [
    ["Home (owner)", o, "/dashboard"],
    ["Home (counter)", c, "/dashboard"],
    ["Shipments list (owner)", o, "/shipments?take=25"],
    ["Shipments page 200 (owner)", o, "/shipments?take=25&page=200"],
    ["Shipments sort by sender (owner)", o, "/shipments?take=25&sort=sender&order=asc"],
    ["Shipments sort by total (owner)", o, "/shipments?take=25&sort=total&order=desc"],
    ["Shipments not paid only (owner)", o, "/shipments?take=25&unpaid=1"],
    ["Shipments date range (owner)", o, "/shipments?take=25&from=2026-01-01&to=2026-06-30"],
    ["Shipments search name (owner)", o, "/shipments?take=25&q=Abebe"],
    ["Shipments list (counter)", c, "/shipments?take=25"],
    ["Board column Ready (owner)", o, "/shipments?status=READY&take=20"],
    ["Board column Saved (counter)", c, "/shipments?status=SAVED&take=20"],
    ["Open one shipment", c, `/shipments/${sh.id}`],
    ["Quick search phone (counter)", c, "/search?q=0911"],
    ["Quick search name (owner)", o, "/search?q=Abebe"],
    ["Pickup list (Dire counter)", d, "/pickup"],
    ["Coming to my branch (Dire)", d, "/incoming"],
    ["Customers list (owner)", o, "/customers"],
    ["Customers search (owner)", o, "/customers?q=Abebe"],
    ["Messages list (owner)", o, "/messages?take=25"],
    ["Messages page 100 (owner)", o, "/messages?take=25&page=100"],
    ["Messages search (owner)", o, "/messages?take=25&q=0911"],
    ["Activity log (owner)", o, "/activity"],
    ["Activity search, no match (owner)", o, "/activity?q=nothinghere"],
    ["Messages search, no match (owner)", o, "/messages?take=25&q=nothinghere"],
    ["Shipments search, no match (owner)", o, "/shipments?take=25&q=nothinghere"],
    ["Shipments search phone 0911 (owner)", o, "/shipments?take=25&q=0911"],
    ["Activity search (owner)", o, "/activity?q=ADD"],
    ["Activity log (manager)", m, "/activity"],
    ["Batches list (manager)", m, "/batches"],
    ["Batch detail (manager)", m, `/batches/${batch.id}`],
    ["Alerts", o, "/alerts"],
    ["Workers", o, "/users"],
    ["Money check today (manager)", m, "/money-check"],
    ["Money check history (owner)", o, "/money-check/history"],
    ["Report items 30 days", o, "/reports/items"],
    ["Report money 30 days", o, "/reports/money"],
    ["Report workers", o, "/reports/workers"],
    ["Report not picked up", o, "/reports/not_picked_up"],
    ["Report profit", o, "/reports/profit"],
    ["Smart report", o, "/reports/smart"],
    ["Report items 1 year", o, "/reports/items?from=2026-01-01&to=2026-12-16"],
    ["Watchdog", o, "/watchdog"],
    ["Message stats", o, "/messages/stats"],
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
