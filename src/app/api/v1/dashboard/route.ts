import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { dayKey, startOfLocalDay } from "@/lib/dates";
import { toNum, round2 } from "@/lib/money";

// Home page numbers. Different for each role.
export const GET = route({}, async ({ user }) => {
  const tz = user.timeZone;
  const today = dayKey(new Date(), tz);
  const all = user.allBranches;
  const b = user.branchId ?? "__none__";
  const isWorker = !all && !can(user, "moneycheck.do") && !can(user, "batches.manage");
  const since = new Date(Date.now() - 13 * 864e5);
  const days: string[] = [];
  for (let i = 13; i >= 0; i--) days.push(dayKey(new Date(Date.now() - i * 864e5), tz));

  const originWhere = all ? {} : { originBranchId: b };
  const destWhere = all ? {} : { destBranchId: b };
  const [savedToday, onTheWay, ready, notPicked, late, waitingBatch, payToday, perDayItems, perDayMoney] = await Promise.all([
    db.shipment.count({ where: { ...originWhere, createdAt: { gte: startOfLocalDay(tz) }, status: { not: "CANCELLED" } } }),
    db.shipment.count({ where: { ...destWhere, status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } } }),
    db.shipment.count({ where: { ...destWhere, status: "READY" } }),
    db.shipment.count({ where: { ...destWhere, status: "READY", notPickedUpAt: { not: null } } }),
    db.shipment.count({ where: { ...(all ? {} : { OR: [{ originBranchId: b }, { destBranchId: b }] }), lateAlertAt: { not: null }, status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] } } }),
    db.shipment.count({ where: { ...originWhere, status: "SAVED" } }),
    db.payment.groupBy({ by: ["currency"], where: { ...(all ? {} : { branchId: b }), ...(isWorker ? { userId: user.id } : {}), dayKey: today }, _sum: { amount: true }, _count: true }),
    db.$queryRaw<{ day: string; n: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, count(*) AS n FROM "Shipment"
      WHERE "createdAt" >= ${since} AND status <> 'CANCELLED' AND (${all} OR "originBranchId" = ${b}) AND (${!isWorker} OR "createdById" = ${user.id})
      GROUP BY 1`,
    db.payment.groupBy({ by: ["dayKey", "currency"], where: { ...(all ? {} : { branchId: b }), ...(isWorker ? { userId: user.id } : {}), dayKey: { in: days } }, _sum: { amount: true } }),
  ]);
  const itemsMap = Object.fromEntries(perDayItems.map((r) => [r.day, Number(r.n)]));
  const currencies = [...new Set(perDayMoney.map((r) => r.currency))];
  const money = currencies.map((c) => ({ currency: c, values: days.map((d) => round2(toNum(perDayMoney.find((r) => r.dayKey === d && r.currency === c)?._sum.amount))) }));
  const mine = isWorker ? await db.shipment.count({ where: { createdById: user.id, createdAt: { gte: startOfLocalDay(tz) } } }) : null;

  // Map: branches and items on the way between cities (owner only)
  let map = null;
  if (all && (await isOn("dashboard"))) {
    const [branches, routes] = await Promise.all([
      db.branch.findMany({ where: { lat: { not: null }, lng: { not: null } }, select: { id: true, name: true, lat: true, lng: true, active: true, cityId: true, city: { select: { name: true } } } }),
      db.shipment.groupBy({ by: ["fromCityId", "toCityId"], where: { status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } }, _count: true }),
    ]);
    const cityPos: Record<string, { lat: number; lng: number; name: string }> = {};
    for (const br of branches) {
      const c = (cityPos[br.cityId] ??= { lat: 0, lng: 0, name: br.city.name, n: 0 } as never) as any;
      c.lat = (c.lat * c.n + br.lat!) / (c.n + 1);
      c.lng = (c.lng * c.n + br.lng!) / (c.n + 1);
      c.n++;
    }
    map = {
      branches,
      routes: routes.filter((r) => cityPos[r.fromCityId] && cityPos[r.toCityId]).map((r) => ({ from: cityPos[r.fromCityId], to: cityPos[r.toCityId], count: r._count })),
    };
  }

  return {
    role: all ? "owner" : isWorker ? "worker" : "manager",
    today,
    cards: { savedToday, onTheWay, ready, notPicked, late, waitingBatch, mine },
    moneyToday: payToday.map((p) => ({ currency: p.currency, amount: round2(toNum(p._sum.amount)), count: p._count })),
    chart: { days, items: days.map((d) => itemsMap[d] ?? 0), money },
    map,
  };
});
