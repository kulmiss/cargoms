import { z } from "zod";
import { BatchStatus, type Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { pageArgs } from "@/lib/paging";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { can, canSeeBranch } from "@/lib/auth";
import { toNum } from "@/lib/money";
import { newBatchCode } from "@/modules/batches/service";
import { checkDriver, onlyDriver, driverNames, tellDriver } from "@/modules/drivers/service";
import { isOn } from "@/lib/features";
import { batchShipmentCounts } from "@/modules/shipments/counts";
import { many } from "@/lib/plural";

export const GET = route({ perm: ["batches.view", "batches.manage"], feature: "batches" }, async ({ req, user }) => {
  const q = query(req);
  const where: Prisma.BatchWhereInput = {};
  if (!user.allBranches) where.branchId = user.branchId ?? "__none__";
  else if (q.get("branchId")) where.branchId = q.get("branchId")!;
  const st = q.get("status");
  if (st === "OPEN") where.status = { not: "DONE" };
  else if (st && (Object.values(BatchStatus) as string[]).includes(st)) where.status = st as BatchStatus;
  else if (st) fail(400, "Unknown step.");
  // Pages: the flight batches screen asks for one page at a time. Other screens get the 200 newest, as before.
  const pg = pageArgs<Prisma.BatchOrderByWithRelationInput>(q, {
    code: (d) => ({ code: d }),
    route: (d) => ({ branch: { name: d } }),
    flight: (d) => ({ flightNumber: d }),
    items: (d) => ({ shipments: { _count: d } }),
    date: (d) => ({ createdAt: d }),
    status: (d) => ({ status: d }),
  });
  const step = q.get("step");
  if (step) {
    if (!(Object.values(BatchStatus) as string[]).includes(step)) fail(400, "Unknown step.");
    where.AND = [{ status: step as BatchStatus }];
  }
  const s = q.get("q")?.trim();
  if (s) {
    const cityIds = (
      await db.city.findMany({ where: { name: { contains: s, mode: "insensitive" } }, select: { id: true } })
    ).map((c) => c.id);
    where.OR = [
      { code: { contains: s.toUpperCase() } },
      { flightNumber: { contains: s, mode: "insensitive" } },
      { awbNumber: { contains: s, mode: "insensitive" } },
      { branch: { name: { contains: s, mode: "insensitive" } } },
      ...(cityIds.length ? [{ toCityId: { in: cityIds } }] : []),
    ];
  }
  const [rows, total] = await Promise.all([
    db.batch.findMany({
      where,
      orderBy: pg.sort ? [pg.sort, { createdAt: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: pg.paged ? pg.skip : 0,
      take: pg.paged ? pg.take : 200,
      include: { branch: { select: { name: true, city: { select: { code: true } } } } },
    }),
    pg.paged ? db.batch.count({ where }) : Promise.resolve(0),
  ]);
  const cities = Object.fromEntries(
    (await db.city.findMany({ select: { id: true, name: true, code: true } })).map((c) => [c.id, c]),
  );
  const [names, counts] = await Promise.all([
    driverNames(rows.flatMap((b) => [b.driverOutId, b.driverInId])),
    batchShipmentCounts(rows.map((b) => b.id)),
  ]);
  // The airline cost only for managers of the sending branch and the owner (reports).
  const seeCost = (branchId: string) =>
    (canSeeBranch(user, branchId) && can(user, "batches.manage")) || can(user, "reports.view");
  return {
    batches: rows.map((b) => ({
      ...b,
      _count: { shipments: counts[b.id] ?? 0 },
      driverOutName: b.driverOutId ? (names[b.driverOutId] ?? null) : null,
      airlineCost: b.airlineCost == null || !seeCost(b.branchId) ? null : toNum(b.airlineCost),
      costCurrency: seeCost(b.branchId) ? b.costCurrency : null,
      toCity: cities[b.toCityId],
    })),
    ...(pg.paged ? { total, page: pg.page } : {}),
  };
});

const Schema = z.object({
  branchId: z.string().optional(),
  toCityId: z.string().min(1, "Please pick the city."),
  flightNumber: z.string().trim().max(20, "The flight number is too long.").default(""),
  awbNumber: z.string().trim().max(40, "The waybill number is too long.").default(""),
  shipmentIds: z.array(z.string()).default([]),
  // Add every item that waits for this city (one click, no list to tick).
  allWaiting: z.boolean().default(false),
  driverOutId: z.string().nullable().optional(),
});

// The branch manager makes a batch: one branch, one flight, one city.
export const POST = route({ perm: "batches.manage", feature: "batches", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branchId = user.allBranches && d.branchId ? d.branchId : user.branchId;
  if (!branchId) fail(400, "Please pick the branch.");
  const branch = await db.branch.findUniqueOrThrow({ where: { id: branchId! }, include: { city: true } });
  if (d.toCityId === branch.cityId) fail(400, "The city must be different from your city.");
  if (!(await db.city.findUnique({ where: { id: d.toCityId }, select: { id: true } })))
    fail(400, "This city does not exist. Please pick the city again.");
  const ok = await db.shipment.findMany({
    where: {
      ...(d.allWaiting ? {} : { id: { in: d.shipmentIds } }),
      originBranchId: branch.id,
      toCityId: d.toCityId,
      status: "SAVED",
      batchId: null,
    },
    select: { id: true },
  });
  const drivers = await isOn("drivers");
  const driverOutId = drivers
    ? d.driverOutId
      ? await checkDriver(d.driverOutId, branch.cityId)
      : await onlyDriver(branch.cityId)
    : null;
  const driverInId = drivers ? await onlyDriver(d.toCityId) : null;
  // Two batches made at the same moment can get the same code: then try the next code.
  let made: { b: Awaited<ReturnType<typeof db.batch.create>>; added: number } | null = null;
  for (let i = 0; i < 5 && !made; i++) {
    const code = await newBatchCode(branch.city.code);
    try {
      made = await db.$transaction(async (tx) => {
        const b = await tx.batch.create({
          data: {
            code,
            branchId: branch.id,
            toCityId: d.toCityId,
            flightNumber: d.flightNumber.toUpperCase(),
            awbNumber: d.awbNumber,
            createdById: user.id,
            driverOutId,
            driverInId,
          },
        });
        // Check again here: another batch (or a cancel) may have taken the item a moment ago.
        const r = ok.length
          ? await tx.shipment.updateMany({
              where: { id: { in: ok.map((s) => s.id) }, status: "SAVED", batchId: null },
              data: { batchId: b.id, status: "IN_BATCH" },
            })
          : { count: 0 };
        return { b, added: r.count };
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  if (!made) fail(409, "Please try again.");
  const { b, added } = made!;
  await logActivity({
    user,
    action: "batch.create",
    entity: "batch",
    entityId: b.id,
    summary: `Made batch ${b.code} with ${many(added, "item")}${b.flightNumber ? `, flight ${b.flightNumber}` : ""}`,
    after: { ...b, items: added },
    branchId: branch.id,
  });
  await tellDriver(b.driverOutId, "NEW", b.code, `Take it from ${branch.name} to the airport.`, user);
  return { batch: b, added };
});
