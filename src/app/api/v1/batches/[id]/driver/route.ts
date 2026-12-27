import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { loadBatch } from "@/modules/batches/service";
import { checkDriver, driverNames, tellDriver } from "@/modules/drivers/service";

const Schema = z.object({ side: z.enum(["OUT", "IN"]), driverId: z.string().nullable() });

// Pick the driver of a batch.
// OUT = the sending branch picks who takes it to the airport.
// IN = a branch in the arrival city picks who collects it at the airport.
export const POST = route(
  { perm: "batches.manage", feature: ["batches", "drivers"] },
  async ({ req, user, params }) => {
    const d = await body(req, Schema);
    const { batch, isOrigin } = await loadBatch(params.id, user);
    if (d.side === "OUT") {
      if (!isOrigin) fail(403, "Only the sending branch can pick this driver.");
      if (batch.status !== "AT_BRANCH") fail(400, "The batch already left the branch.");
      await checkDriver(d.driverId, batch.branch.cityId);
    } else {
      if (!(user.allBranches || user.cityId === batch.toCityId))
        fail(403, "Only a branch in the arrival city can pick this driver.");
      if (batch.status === "DONE") fail(400, "This batch is finished.");
      await checkDriver(d.driverId, batch.toCityId);
    }
    const field = d.side === "OUT" ? "driverOutId" : "driverInId";
    await db.batch.update({ where: { id: batch.id }, data: { [field]: d.driverId } });
    // The driver before is told too. A trip from the airport shows only after the batch left the branch.
    if (batch[field] !== d.driverId && (d.side === "OUT" || batch.status !== "AT_BRANCH")) {
      await tellDriver(batch[field], "CANCELLED", batch.code, "Another driver has this trip now.", user);
      const todo =
        d.side === "OUT" ? `Take it from ${batch.branch.name} to the airport.` : "Bring it from the airport.";
      await tellDriver(d.driverId, "NEW", batch.code, todo, user);
    }
    const names = await driverNames([d.driverId]);
    await logActivity({
      user,
      action: "batch.driver",
      entity: "batch",
      entityId: batch.id,
      summary: `${batch.code}: ${d.driverId ? names[d.driverId] : "no driver"} ${d.side === "OUT" ? "takes it to the airport" : "collects it at the airport"}`,
      before: { [field]: batch[field] },
      after: { [field]: d.driverId },
      branchId: d.side === "OUT" ? batch.branchId : (user.branchId ?? batch.branchId),
    });
    return { ok: true };
  },
);
