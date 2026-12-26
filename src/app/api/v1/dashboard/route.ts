import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { dayKey, startOfLocalDay } from "@/lib/dates";
import { toNum, round2 } from "@/lib/money";
import { todoList } from "@/modules/dashboard/todo";

/** What a new company has so far (for the "First steps" on Home). */
async function setupCounts() {
  const open = { active: true, city: { active: true, country: { active: true } } };
  const [countries, cities, branches, categories, prices, workers] = await Promise.all([
    db.country.count({ where: { active: true } }),
    db.city.count({ where: { active: true, country: { active: true } } }),
    db.branch.findMany({ where: open, select: { cityId: true }, distinct: ["cityId"] }),
    db.category.count({ where: { active: true } }),
    db.routePrice.count(),
    db.user.count({ where: { active: true, role: { allBranches: false } } }),
  ]);
  return { countries, cities, branchCities: branches.length, categories, prices, workers };
}

// Home page numbers. Different for each role.
export const GET = route({ perm: "shipments.view" }, async ({ user }) => {
  const tz = user.timeZone;
  const today = dayKey(new Date(), tz);
  const all = user.allBranches;
  const b = user.branchId ?? "__none__";
  const isWorker = !all && !can(user, "moneycheck.do") && !can(user, "batches.manage");
  // Money: the branch money only for people who check money or see reports. Others see only the money they took
  // themselves, and only if they may take money. A role that only makes batches sees no money.
  const branchMoney = all || ["moneycheck.do", "moneycheck.view", "reports.view"].some((p) => can(user, p));
  const moneyView = branchMoney ? "branch" : can(user, "payments.take") ? "mine" : "none";
  const moneyWhere =
    moneyView === "none"
      ? { id: "__none__" }
      : { ...(all ? {} : { branchId: b }), ...(moneyView === "mine" ? { userId: user.id } : {}) };
  // From the START of the first day. Before, the first day counted only from this hour on, so its bar was too low.
  const since = startOfLocalDay(tz, new Date(Date.now() - 13 * 864e5));
  const days: string[] = [];
  for (let i = 13; i >= 0; i--) days.push(dayKey(new Date(Date.now() - i * 864e5), tz));

  const originWhere = all ? {} : { originBranchId: b };
  const destWhere = all ? {} : { destBranchId: b };
  const [savedToday, onTheWay, ready, notPicked, late, waitingBatch, payToday, perDayItems, perDayMoney] =
    await Promise.all([
      db.shipment.count({
        where: {
          ...originWhere,
          createdAt: { gte: startOfLocalDay(tz) },
          status: { not: "CANCELLED" },
          returnOfId: null,
        },
      }),
      db.shipment.count({ where: { ...destWhere, status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } } }),
      db.shipment.count({ where: { ...destWhere, status: "READY" } }),
      db.shipment.count({ where: { ...destWhere, status: "READY", notPickedUpAt: { not: null } } }),
      db.shipment.count({
        where: {
          ...(all ? {} : { OR: [{ originBranchId: b }, { destBranchId: b }] }),
          lateAlertAt: { not: null },
          status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] },
        },
      }),
      db.shipment.count({ where: { ...originWhere, status: "SAVED" } }),
      db.payment.groupBy({
        by: ["currency"],
        where: { ...moneyWhere, dayKey: today },
        _sum: { amount: true },
        _count: true,
      }),
      db.$queryRaw<{ day: string; n: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day, count(*) AS n FROM "Shipment"
      WHERE "createdAt" >= ${since} AND status <> 'CANCELLED' AND "returnOfId" IS NULL AND (${all} OR "originBranchId" = ${b}) AND (${!isWorker} OR "createdById" = ${user.id})
      GROUP BY 1`,
      db.payment.groupBy({
        by: ["dayKey", "currency"],
        where: { ...moneyWhere, dayKey: { in: days } },
        _sum: { amount: true },
      }),
    ]);
  const itemsMap = Object.fromEntries(perDayItems.map((r) => [r.day, Number(r.n)]));
  const currencies = [...new Set(perDayMoney.map((r) => r.currency))];
  const money = currencies.map((c) => ({
    currency: c,
    values: days.map((d) => round2(toNum(perDayMoney.find((r) => r.dayKey === d && r.currency === c)?._sum.amount))),
  }));
  const mine = isWorker
    ? await db.shipment.count({
        where: {
          createdById: user.id,
          createdAt: { gte: startOfLocalDay(tz) },
          status: { not: "CANCELLED" },
          returnOfId: null,
        },
      })
    : null;

  // Map: branches and items on the way between cities (owner only)
  let map = null;
  if (all && (await isOn("dashboard"))) {
    const [branches, routes] = await Promise.all([
      db.branch.findMany({
        where: { lat: { not: null }, lng: { not: null } },
        select: {
          id: true,
          name: true,
          lat: true,
          lng: true,
          active: true,
          cityId: true,
          city: { select: { name: true } },
        },
      }),
      db.shipment.groupBy({
        by: ["fromCityId", "toCityId"],
        where: { status: { in: ["AT_AIRPORT", "FLYING", "ARRIVED"] } },
        _count: true,
      }),
    ]);
    // n = how many branches of the city are counted in the middle point so far.
    const cityPos: Record<string, { lat: number; lng: number; name: string; n: number }> = {};
    for (const br of branches) {
      const c = (cityPos[br.cityId] ??= { lat: 0, lng: 0, name: br.city.name, n: 0 });
      c.lat = (c.lat * c.n + br.lat!) / (c.n + 1);
      c.lng = (c.lng * c.n + br.lng!) / (c.n + 1);
      c.n++;
    }
    // Items on the way that can't be drawn, because their city has no branch with a map place.
    const noPlace: Record<string, number> = {};
    for (const r of routes) {
      if (cityPos[r.fromCityId] && cityPos[r.toCityId]) continue;
      for (const id of new Set([r.fromCityId, r.toCityId]))
        if (!cityPos[id]) noPlace[id] = (noPlace[id] ?? 0) + r._count;
    }
    const noPlaceCities = Object.keys(noPlace).length
      ? await db.city.findMany({ where: { id: { in: Object.keys(noPlace) } }, select: { id: true, name: true } })
      : [];
    map = {
      branches,
      routes: routes
        .filter((r) => cityPos[r.fromCityId] && cityPos[r.toCityId])
        .map((r) => ({ from: cityPos[r.fromCityId], to: cityPos[r.toCityId], count: r._count })),
      notDrawn: noPlaceCities
        .map((c) => ({ city: c.name, count: noPlace[c.id] }))
        .sort((a, b) => a.city.localeCompare(b.city)),
    };
  }

  // A new company: what must be added before the first shipment can be saved.
  const first = all && !(await db.shipment.findFirst({ select: { id: true } }));
  const setup = first ? await setupCounts() : null;

  return {
    setup,
    todo: await todoList(user, { notPicked, late }),
    role: all ? "owner" : isWorker ? "worker" : "manager",
    money: moneyView,
    today,
    cards: { savedToday, onTheWay, ready, notPicked, late, waitingBatch, mine },
    moneyToday: payToday.map((p) => ({ currency: p.currency, amount: round2(toNum(p._sum.amount)), count: p._count })),
    chart: { days, items: days.map((d) => itemsMap[d] ?? 0), money },
    map,
  };
});
