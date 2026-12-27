import { z } from "zod";
import { MAX_MONEY } from "@/lib/limits";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { logActivity, diff } from "@/lib/activity";
import { toNum } from "@/lib/money";
import { loadBatch } from "@/modules/batches/service";
import { itemNames } from "@/modules/shipments/service";
import { boxCounts } from "@/modules/shipments/counts";
import { driverNames, tellDriver } from "@/modules/drivers/service";

export const GET = route({ perm: ["batches.view", "batches.manage"], feature: "batches" }, async ({ user, params }) => {
  const { batch, toCity, isOrigin } = await loadBatch(params.id, user);
  const shipments = await db.shipment.findMany({
    where: {
      batchId: batch.id,
      ...(isOrigin ? {} : { destBranchId: user.allBranches ? undefined : (user.branchId ?? "__none__") }),
    },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      status: true,
      destBranch: { select: { id: true, name: true } },
      receiverName: true,
      receiver: { select: { name: true } },
      boxes: {
        select: {
          number: true,
          tagNames: true,
          description: true,
          weightKg: true,
          takenAt: true,
          givenAt: true,
          airportOutAt: true,
          airportInAt: true,
          branchInAt: true,
          lostAt: true,
        },
        orderBy: { number: "asc" },
      },
    },
  });
  const available =
    isOrigin && batch.status === "AT_BRANCH"
      ? await db.shipment.findMany({
          where: { originBranchId: batch.branchId, toCityId: batch.toCityId, status: "SAVED", batchId: null },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            code: true,
            createdAt: true,
            destBranch: { select: { name: true } },
          },
        })
      : [];
  const boxes = await boxCounts(available.map((s) => s.id));
  const by = await db.user.findUnique({ where: { id: batch.createdById }, select: { name: true } });
  const names = await driverNames([batch.driverOutId, batch.driverInId]);
  // What the drivers told us. The arrival city sees only the trip from the airport, and lost boxes of its own branch.
  const reports = await db.driverReport.findMany({
    where: {
      batchId: batch.id,
      ...(isOrigin || user.allBranches
        ? {}
        : { side: "IN", OR: [{ destBranchId: null }, { destBranchId: user.branchId ?? "__none__" }] }),
    },
    orderBy: { at: "desc" },
    select: { id: true, kind: true, boxCode: true, note: true, photos: true, userName: true, at: true },
  });
  // The airline cost is money for managers of the sending branch and the owner (reports), not for counter workers.
  const canSeeCost = (isOrigin && can(user, "batches.manage")) || can(user, "reports.view");
  return {
    batch: {
      ...batch,
      airlineCost: batch.airlineCost == null || !canSeeCost ? null : toNum(batch.airlineCost),
      costCurrency: canSeeCost ? batch.costCurrency : null,
      toCity,
      createdByName: by?.name,
      driverOutName: batch.driverOutId ? (names[batch.driverOutId] ?? null) : null,
      driverInName: batch.driverInId ? (names[batch.driverInId] ?? null) : null,
    },
    shipments: shipments.map((s) => ({
      ...itemNames(s),
      boxes: s.boxes.map((b) => ({ ...b, weightKg: b.weightKg == null ? null : toNum(b.weightKg) })),
    })),
    reports,
    available: available.map((s) => ({ ...s, _count: { boxes: boxes[s.id] ?? 0 } })),
    isOrigin,
    canManage: isOrigin && can(user, "batches.manage"),
    canSeeCost,
    canPickInDriver: can(user, "batches.manage") && (user.allBranches || user.cityId === batch.toCityId),
  };
});

const Schema = z.object({
  flightNumber: z.string().trim().max(20, "The flight number is too long.").optional(),
  awbNumber: z.string().trim().max(40, "The waybill number is too long.").optional(),
  airlineCost: z.number().min(0).max(MAX_MONEY).nullable().optional(),
  costCurrency: z.string().length(3).nullable().optional(),
});

export const PATCH = route({ perm: "batches.manage", feature: "batches" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const { batch, isOrigin } = await loadBatch(params.id, user);
  if (!isOrigin) fail(403, "Only the sending branch can change this batch.");
  if (
    d.flightNumber !== undefined &&
    batch.status !== "AT_BRANCH" &&
    batch.status !== "AT_AIRPORT" &&
    d.flightNumber.toUpperCase() !== batch.flightNumber
  )
    fail(400, "The flight number cannot change after the plane left.");
  // The cost and its money type belong together: money without a type came in the profit report as an empty line.
  const cost = d.airlineCost === undefined ? batch.airlineCost : d.airlineCost;
  const allowed = batch.branch.city.country.currencies;
  const costCurrency = cost == null ? null : (d.costCurrency ?? batch.costCurrency ?? allowed[0]);
  if (d.airlineCost != null || d.costCurrency)
    if (costCurrency && !allowed.includes(costCurrency))
      fail(400, `Please pick the money type of the sending country (${allowed.join(" or ")}).`, "costCurrency");
  const { branch: _branch, ...was } = batch;
  const b = await db.batch.update({
    where: { id: batch.id },
    data: { ...d, flightNumber: d.flightNumber?.toUpperCase(), costCurrency },
  });
  const flight = b.flightNumber !== batch.flightNumber ? `Flight ${b.flightNumber || "not known yet"}. ` : "";
  const waybill = b.awbNumber !== batch.awbNumber ? `Air waybill ${b.awbNumber || "not known yet"}.` : "";
  if (flight || waybill) {
    const news = `${flight}${waybill}`.trim();
    if (b.status === "AT_BRANCH") await tellDriver(b.driverOutId, "CHANGED", b.code, news, user);
    else if (b.status !== "DONE") await tellDriver(b.driverInId, "CHANGED", b.code, news, user);
  }
  const df = diff(was as never, b as never);
  if (df.changed)
    await logActivity({
      user,
      action: "batch.update",
      entity: "batch",
      entityId: b.id,
      summary: `Changed batch ${b.code}: ${Object.keys(df.after).join(", ")}`,
      before: df.before,
      after: df.after,
      branchId: b.branchId,
    });
  return { ok: true };
});
